'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const School = require('../src/models/School');
const SubscriptionPlan = require('../src/models/SubscriptionPlan');
const SuperAdmin = require('../src/models/SuperAdmin');
const Notice = require('../src/models/Notice');
const {
  setupTestEnvironment,
  teardownTestEnvironment,
  api,
  createTestSchoolAndAdmin,
} = require('./helpers');

describe('Phase 3 — Subscription Orders, Per-Tenant Overrides & Lifecycle Controls', () => {
  let saToken;

  before(async () => {
    await setupTestEnvironment();

    // Configure pro plan with monthly/yearly pricing and monthly bonus SMS
    await SubscriptionPlan.findOneAndUpdate(
      { slug: 'pro' },
      {
        $set: {
          price: 1200,
          pricing: { monthly: 1200, yearly: 12000, currency: 'BDT' },
          monthlyBonusSms: 200,
          isActive: true,
          isPublic: true,
        },
      }
    );

    const sa = await SuperAdmin.create({
      name: 'Phase3 SuperAdmin',
      email: `sa_phase3_${Date.now()}@test.local`,
      passwordHash: 'SuperSecret123!',
    });
    saToken = jwt.sign(
      { superAdminId: sa._id.toString(), role: 'super_admin' },
      process.env.JWT_SUPER_ADMIN_SECRET || process.env.JWT_SECRET,
      { expiresIn: '1h' }
    );
  });

  after(async () => {
    await teardownTestEnvironment();
  });

  it('handles full manual subscription order lifecycle with TrxID dedup, atomic approval, bonus SMS, and audit log', async () => {
    const tenant = await createTestSchoolAndAdmin('SubOrderSchool');
    await School.findByIdAndUpdate(tenant.schoolId, {
      $set: { plan_slug: 'free', sms_balance: 10 },
    });

    // 1. Free plan order rejected
    const freeOrder = await api('POST', '/api/subscription/orders', {
      plan_slug: 'free',
      sender_last4: '1234',
      manual_trxid: 'TRXFREE01',
    }, tenant.token);
    assert.equal(freeOrder.status, 400);

    // 2. Submit valid monthly Pro order (2 months -> server computes 2 * 1200 = 2400)
    const createRes = await api('POST', '/api/subscription/orders', {
      plan_slug: 'pro',
      billing_cycle: 'monthly',
      duration_months: 2,
      payment_method: 'bkash',
      sender_last4: '4567',
      manual_trxid: 'SUBTRX9001',
    }, tenant.token);
    assert.equal(createRes.status, 201);
    assert.equal(createRes.body.data.amount, 2400);
    assert.equal(createRes.body.data.duration_months, 2);
    const order1Id = createRes.body.data._id;

    // 3. Duplicate TrxID while pending is blocked
    const dupRes = await api('POST', '/api/subscription/orders', {
      plan_slug: 'pro',
      billing_cycle: 'monthly',
      duration_months: 1,
      sender_last4: '4567',
      manual_trxid: 'subtrx9001',
    }, tenant.token);
    assert.equal(dupRes.status, 400);

    // 4. Super Admin stats reflects pendingSubscriptionOrders >= 1
    const statsRes = await api('GET', '/api/super-admin/stats', null, saToken);
    assert.equal(statsRes.status, 200);
    assert.ok(statsRes.body.data.pendingSubscriptionOrders >= 1);

    // 5. Super Admin rejects order1 -> TrxID can then be re-submitted
    const rejectRes = await api('PUT', `/api/super-admin/subscription-orders/${order1Id}/reject`, {
      reason: 'Amount mismatch',
    }, saToken);
    assert.equal(rejectRes.status, 200);
    assert.equal(rejectRes.body.data.status, 'rejected');

    // 6. Re-submit yearly order with same TrxID (12 months, server computes 12000)
    const order2Res = await api('POST', '/api/subscription/orders', {
      plan_slug: 'pro',
      billing_cycle: 'yearly',
      duration_months: 12,
      payment_method: 'nagad',
      sender_last4: '4567',
      manual_trxid: 'SUBTRX9001',
    }, tenant.token);
    assert.equal(order2Res.status, 201);
    assert.equal(order2Res.body.data.amount, 12000);
    const order2Id = order2Res.body.data._id;

    // 7. Concurrent double-approval race -> exactly one 200 and one 400
    const [appA, appB] = await Promise.all([
      api('PUT', `/api/super-admin/subscription-orders/${order2Id}/approve`, { admin_note: 'Verified' }, saToken),
      api('PUT', `/api/super-admin/subscription-orders/${order2Id}/approve`, { admin_note: 'Duplicate click' }, saToken),
    ]);
    assert.deepEqual([appA.status, appB.status].sort(), [200, 400]);

    // 8. Verify school updated: plan_slug='pro', active, expiry ~12mo future, bonus SMS = 10 + 12*200 = 2410
    const updatedSchool = await School.findById(tenant.schoolId).lean();
    assert.equal(updatedSchool.plan_slug, 'pro');
    assert.equal(updatedSchool.billing_cycle, 'yearly');
    assert.equal(updatedSchool.subscription_status, 'active');
    assert.ok(new Date(updatedSchool.subscription_expiry) > new Date(Date.now() + 300 * 86400000));
    assert.equal(updatedSchool.sms_balance, 2410);

    // 9. Tenant can view order history & system notice was delivered
    const historyRes = await api('GET', '/api/subscription/orders', null, tenant.token);
    assert.equal(historyRes.status, 200);
    assert.equal(historyRes.body.data.length, 2);

    const noticeCount = await Notice.countDocuments({ target: tenant.schoolId.toString() });
    assert.ok(noticeCount >= 2);

    // 10. Audit logs recorded both rejection and approval
    const logsRes = await api('GET', `/api/super-admin/schools/${tenant.schoolId}/logs`, null, saToken);
    assert.equal(logsRes.status, 200);
    const actions = logsRes.body.data.map((l) => l.action);
    assert.ok(actions.includes('order_approved'));
    assert.ok(actions.includes('order_rejected'));
  });

  it('supports Super Admin per-tenant feature overrides (force ON, force OFF, inherit) and status/trial controls', async () => {
    const tenant = await createTestSchoolAndAdmin('OverrideControls');
    await School.findByIdAndUpdate(tenant.schoolId, { $set: { plan_slug: 'free' } });

    // Free plan has examsAndResults=false -> GET /api/exams returns 403
    assert.equal((await api('GET', '/api/exams', null, tenant.token)).status, 403);

    // Super Admin forces examsAndResults=true for this specific school
    const overrideOn = await api('PUT', `/api/super-admin/schools/${tenant.schoolId}/features`, {
      features: { examsAndResults: true },
    }, saToken);
    assert.equal(overrideOn.status, 200);
    assert.equal(overrideOn.body.data.entitlements.features.examsAndResults, true);
    assert.ok(overrideOn.body.data.entitlements.overriddenFeatures.includes('examsAndResults'));

    // Now GET /api/exams succeeds for this Free-plan school!
    assert.equal((await api('GET', '/api/exams', null, tenant.token)).status, 200);

    // Reset examsAndResults to null (inherit from plan) -> returns to 403
    const overrideReset = await api('PUT', `/api/super-admin/schools/${tenant.schoolId}/features`, {
      features: { examsAndResults: null },
    }, saToken);
    assert.equal(overrideReset.status, 200);
    assert.equal(overrideReset.body.data.entitlements.features.examsAndResults, false);
    assert.equal((await api('GET', '/api/exams', null, tenant.token)).status, 403);

    // Super Admin suspends school -> GET /api/dashboard blocked with TENANT_SUSPENDED
    const suspendRes = await api('PUT', `/api/super-admin/schools/${tenant.schoolId}/status`, {
      subscription_status: 'suspended',
      suspension_reason: 'Overdue invoice',
    }, saToken);
    assert.equal(suspendRes.status, 200);
    assert.equal(suspendRes.body.data.entitlements.isSuspended, true);

    const blockedDash = await api('GET', '/api/dashboard', null, tenant.token);
    assert.equal(blockedDash.status, 403);
    assert.equal(blockedDash.body.code, 'TENANT_SUSPENDED');

    // Super Admin extends trial by 14 days -> reactivates school as trial
    const trialRes = await api('PUT', `/api/super-admin/schools/${tenant.schoolId}/status`, {
      extend_trial_days: 14,
    }, saToken);
    assert.equal(trialRes.status, 200);
    assert.equal(trialRes.body.data.entitlements.status, 'trial');
    assert.ok(trialRes.body.data.entitlements.daysLeft >= 13);

    assert.equal((await api('GET', '/api/dashboard', null, tenant.token)).status, 200);

    // School detail endpoint returns enriched entitlements with usage
    const detailRes = await api('GET', `/api/super-admin/schools/${tenant.schoolId}`, null, saToken);
    assert.equal(detailRes.status, 200);
    assert.ok(detailRes.body.data.entitlements.usage);
    assert.equal(detailRes.body.data.entitlements.status, 'trial');
  });
});
