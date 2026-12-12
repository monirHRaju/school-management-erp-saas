'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const School = require('../src/models/School');
const Student = require('../src/models/Student');
const SuperAdmin = require('../src/models/SuperAdmin');
const SubscriptionPlan = require('../src/models/SubscriptionPlan');
const {
  getTenantEntitlements,
  hasFeature,
  checkQuota,
  resolveLifecycle,
  resolveEffectiveSettings,
} = require('../src/services/entitlements');
const { canSendSMS } = require('../src/services/notifications');
const {
  setupTestEnvironment,
  teardownTestEnvironment,
  api,
  createTestSchoolAndAdmin,
} = require('./helpers');

describe('Phase 1 — Subscription Foundation, Bug Fixes & Entitlement Service', () => {
  before(async () => {
    await setupTestEnvironment();
  });

  after(async () => {
    await teardownTestEnvironment();
  });

  it('forces public school registration to the default free plan (ignores client subscription_plan)', async () => {
    const suffix = `${Date.now()}_reg`;
    const reg = await api('POST', '/api/auth/register', {
      schoolName: `Trial Spoof School ${suffix}`,
      slug: `spoof-${suffix}`,
      name: 'Admin Spoof',
      email: `spoof_${suffix}@test.local`,
      password: 'Password123!',
      subscription_plan: 'pro',
    });

    assert.equal(reg.status, 201);
    assert.equal(reg.body.data.school.plan_slug, 'free');
    assert.equal(reg.body.data.school.subscription_status, 'active');

    const schoolDoc = await School.findById(reg.body.data.school._id).lean();
    assert.equal(schoolDoc.plan_slug, 'free');
    assert.equal(schoolDoc.subscription_status, 'active');

    // /api/auth/me includes resolved entitlements
    const me = await api('GET', '/api/auth/me', null, reg.body.data.token);
    assert.equal(me.status, 200);
    assert.equal(me.body.data.entitlements.plan_slug, 'free');
    assert.equal(me.body.data.entitlements.status, 'active');
    assert.equal(me.body.data.entitlements.features.exportReports, false);
  });

  it('computes accurate planBreakdown using plan_slug in Super Admin /stats', async () => {
    const sa = await SuperAdmin.create({
      email: `sa_phase1_${Date.now()}@test.local`,
      passwordHash: 'SuperSecret123!',
      name: 'Phase1 SA',
    });
    const saToken = jwt.sign(
      { superAdminId: sa._id.toString(), role: 'super_admin' },
      process.env.JWT_SUPER_ADMIN_SECRET || process.env.JWT_SECRET,
      { expiresIn: '1h' }
    );

    const proSchool = await createTestSchoolAndAdmin('StatsPro');
    assert.ok(proSchool.schoolId);

    const statsRes = await api('GET', '/api/super-admin/stats', null, saToken);
    assert.equal(statsRes.status, 200);
    assert.ok(statsRes.body.data.planBreakdown.pro >= 1);
    assert.equal(statsRes.body.data.planBreakdown.null, undefined);
    assert.ok(statsRes.body.data.statusBreakdown.active >= 1);
  });

  it('exposes /api/subscription/entitlements to all authenticated roles and aligns /usage with enforcement', async () => {
    const tenant = await createTestSchoolAndAdmin('UsageAlign');

    // Create 1 active student and 1 inactive student
    await Student.create([
      {
        school_id: tenant.schoolId,
        name: 'Active Kid',
        class: 'Six',
        status: 'active',
      },
      {
        school_id: tenant.schoolId,
        name: 'Inactive Kid',
        class: 'Six',
        status: 'inactive',
      },
    ]);

    // Create a teacher user
    const teacherRes = await api('POST', '/api/users', {
      name: 'Teacher One',
      email: `teacher_${Date.now()}@test.local`,
      password: 'Password123!',
      role: 'teacher',
    }, tenant.token);
    assert.equal(teacherRes.status, 201);

    const teacherLogin = await api('POST', '/api/auth/login', {
      email: teacherRes.body.data.email,
      password: 'Password123!',
    });
    assert.equal(teacherLogin.status, 200);

    // Non-admin role (teacher) can read /api/subscription/entitlements
    const entRes = await api('GET', '/api/subscription/entitlements', null, teacherLogin.body.data.token);
    assert.equal(entRes.status, 200);
    assert.equal(entRes.body.data.plan_slug, 'pro');
    assert.equal(entRes.body.data.features.examsAndResults, true);

    // Admin /api/subscription/usage counts ONLY active students for quota, and separates staff vs teachers
    const usageRes = await api('GET', '/api/subscription/usage', null, tenant.token);
    assert.equal(usageRes.status, 200);
    assert.equal(usageRes.body.data.students.used, 1);
    assert.equal(usageRes.body.data.totalStudents, 2);
    assert.equal(usageRes.body.data.staff.used, 1); // admin only
    assert.equal(usageRes.body.data.teachers.used, 1);
  });

  it('honors per-school custom_limits and custom_features overrides over plan defaults', async () => {
    const tenant = await createTestSchoolAndAdmin('OverrideSchool');

    // Put school on free plan, then override exportReports=true and maxStudents=3
    await School.findByIdAndUpdate(tenant.schoolId, {
      $set: {
        plan_slug: 'free',
        'custom_limits.maxStudents': 3,
        custom_features: { exportReports: true, smsNotifications: true },
      },
    });

    const ent = await getTenantEntitlements(tenant.schoolId);
    assert.equal(ent.limits.maxStudents, 3);
    assert.equal(ent.features.exportReports, true);
    assert.equal(ent.features.smsNotifications, true);
    assert.equal(ent.features.guardianAccess, false); // inherited from free plan
    assert.ok(ent.overriddenFeatures.includes('exportReports'));
    assert.ok(ent.overriddenLimits.includes('maxStudents'));

    const quota = await checkQuota(tenant.schoolId, 'students', 4);
    assert.equal(quota.allowed, false);
    assert.equal(quota.code, 'QUOTA_EXCEEDED');
    assert.equal(quota.max, 3);
  });

  it('resolves subscription lifecycle transitions: active -> grace_period -> expired -> suspended', async () => {
    const now = new Date('2026-06-15T00:00:00Z');
    const plan = { gracePeriodDays: 7 };

    // Active (10 days remaining)
    const active = resolveLifecycle(
      { subscription_status: 'active', subscription_expiry: new Date('2026-06-25T00:00:00Z') },
      plan,
      now
    );
    assert.equal(active.status, 'active');
    assert.equal(active.isExpired, false);
    assert.equal(active.isReadOnly, false);
    assert.equal(active.daysLeft, 10);

    // Grace period (3 days past expiry, within 7-day grace)
    const grace = resolveLifecycle(
      { subscription_status: 'active', subscription_expiry: new Date('2026-06-12T00:00:00Z') },
      plan,
      now
    );
    assert.equal(grace.status, 'grace_period');
    assert.equal(grace.isExpired, true);
    assert.equal(grace.isInGracePeriod, true);
    assert.equal(grace.isReadOnly, false);
    assert.equal(grace.graceDaysLeft, 4);

    // Expired (10 days past expiry, beyond 7-day grace -> read-only)
    const expired = resolveLifecycle(
      { subscription_status: 'active', subscription_expiry: new Date('2026-06-05T00:00:00Z') },
      plan,
      now
    );
    assert.equal(expired.status, 'expired');
    assert.equal(expired.isExpired, true);
    assert.equal(expired.isInGracePeriod, false);
    assert.equal(expired.isReadOnly, true);

    // Suspended
    const suspended = resolveLifecycle(
      { subscription_status: 'suspended', suspension_reason: 'Unpaid invoice' },
      plan,
      now
    );
    assert.equal(suspended.status, 'suspended');
    assert.equal(suspended.isBlocked, true);
    assert.equal(suspended.suspensionReason, 'Unpaid invoice');
  });

  it('dynamically masks subscription-wise settings when features are locked and caps numeric settings', () => {
    const school = {
      settings: {
        autoSmsOnAbsent: true,
        invoiceShowLogo: true,
        attendanceEditWindowDays: 30,
      },
    };
    const freePlan = {
      settingDefaults: {
        attendanceEditWindowDays: 3,
      },
    };
    const freeFeatures = {
      smsNotifications: false,
      autoSmsAlerts: false,
      customBranding: false,
      guardianAccess: false,
      examsAndResults: false,
      homeworkModule: false,
      autoIncomeTracking: false,
    };

    const { effectiveSettings, settingLocks } = resolveEffectiveSettings(school, freePlan, freeFeatures);
    assert.equal(effectiveSettings.autoSmsOnAbsent, false);
    assert.equal(settingLocks.autoSmsOnAbsent.locked, true);
    assert.equal(effectiveSettings.invoiceShowLogo, false);
    assert.equal(settingLocks.invoiceShowLogo.locked, true);
    assert.equal(effectiveSettings.attendanceEditWindowDays, 3); // capped from 30 -> 3
    assert.equal(settingLocks.attendanceEditWindowDays.maxAllowed, 3);
  });

  it('blocks login and SMS sending for suspended or expired schools', async () => {
    const tenant = await createTestSchoolAndAdmin('SmsAndSuspend');

    // Enable SMS via custom_features + give balance
    await School.findByIdAndUpdate(tenant.schoolId, {
      $set: {
        sms_balance: 50,
        custom_features: { smsNotifications: true },
      },
    });
    assert.equal(await canSendSMS(tenant.schoolId), true);
    assert.equal(await hasFeature(tenant.schoolId, 'smsNotifications'), true);

    // Expire school past grace period (30 days ago)
    await School.findByIdAndUpdate(tenant.schoolId, {
      $set: { subscription_expiry: new Date(Date.now() - 30 * 86400000) },
    });
    assert.equal(await canSendSMS(tenant.schoolId), false);
    assert.equal(await hasFeature(tenant.schoolId, 'smsNotifications'), false);

    // Suspend school -> login rejected with 403 TENANT_SUSPENDED
    await School.findByIdAndUpdate(tenant.schoolId, {
      $set: { subscription_status: 'suspended', suspension_reason: 'Policy review' },
    });
    const loginRes = await api('POST', '/api/auth/login', {
      email: tenant.user.email,
      password: 'Password123!',
    });
    assert.equal(loginRes.status, 403);
    assert.equal(loginRes.body.code, 'TENANT_SUSPENDED');
  });

  it('keeps legacy SubscriptionPlan fields synced with nested pricing and limits on save', async () => {
    const plan = await SubscriptionPlan.create({
      name: 'Enterprise Test',
      slug: `ent-${Date.now()}`,
      pricing: { monthly: 2500, yearly: 25000, currency: 'BDT' },
      limits: { maxStudents: 2000, maxStaff: 20, maxTeachers: 100 },
    });

    assert.equal(plan.price, 2500);
    assert.equal(plan.maxStudents, 2000);
    assert.equal(plan.maxAdmins, 20);
  });
});
