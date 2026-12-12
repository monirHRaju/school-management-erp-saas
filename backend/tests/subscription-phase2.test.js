'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const School = require('../src/models/School');
const Student = require('../src/models/Student');
const Fee = require('../src/models/Fee');
const Income = require('../src/models/Income');
const User = require('../src/models/User');
const {
  setupTestEnvironment,
  teardownTestEnvironment,
  api,
  createTestSchoolAndAdmin,
} = require('./helpers');

describe('Phase 2 — Tenant Limitations & Subscription-Wise Settings Enforcement', () => {
  before(async () => {
    await setupTestEnvironment();
  });

  after(async () => {
    await teardownTestEnvironment();
  });

  it('enforces read-only mode on expired schools (past grace period) and full block on suspended schools', async () => {
    const tenant = await createTestSchoolAndAdmin('LifecycleEnforce');

    // Expire school 20 days ago (past 7-day grace period)
    await School.findByIdAndUpdate(tenant.schoolId, {
      $set: { subscription_expiry: new Date(Date.now() - 20 * 86400000) },
    });

    // GET dashboard still works in read-only mode with header
    const dashRes = await api('GET', '/api/dashboard', null, tenant.token);
    assert.equal(dashRes.status, 200);
    assert.equal(dashRes.headers.get('x-subscription-readonly'), 'true');

    // GET /api/subscription/plan still works so admin can renew
    const subRes = await api('GET', '/api/subscription/plan', null, tenant.token);
    assert.equal(subRes.status, 200);
    assert.equal(subRes.body.data.isReadOnly, true);

    // POST /api/students is blocked with SUBSCRIPTION_EXPIRED
    const createRes = await api('POST', '/api/students', {
      name: 'Blocked Student',
      gender: 'Male',
      class: 'Six',
      session: '2026',
      admissionDate: '2026-01-01',
    }, tenant.token);
    assert.equal(createRes.status, 403);
    assert.equal(createRes.body.code, 'SUBSCRIPTION_EXPIRED');

    // Move expiry to 2 days ago (inside 7-day grace period) -> write allowed
    await School.findByIdAndUpdate(tenant.schoolId, {
      $set: { subscription_expiry: new Date(Date.now() - 2 * 86400000) },
    });
    const graceCreate = await api('POST', '/api/academic/classes', { name: 'Grace Class' }, tenant.token);
    assert.equal(graceCreate.status, 201);

    // Suspend school -> even GET /api/dashboard is blocked with TENANT_SUSPENDED
    await School.findByIdAndUpdate(tenant.schoolId, {
      $set: { subscription_status: 'suspended', suspension_reason: 'Non-payment' },
    });
    const suspRes = await api('GET', '/api/dashboard', null, tenant.token);
    assert.equal(suspRes.status, 403);
    assert.equal(suspRes.body.code, 'TENANT_SUSPENDED');
  });

  it('prevents PATCH /api/users/:id role-upgrade and quota bypass', async () => {
    const tenant = await createTestSchoolAndAdmin('UserPatchGate');

    // Put school on free plan with multipleRoles=false, maxStaff=2, maxTeachers=0
    await School.findByIdAndUpdate(tenant.schoolId, {
      $set: {
        plan_slug: 'free',
        custom_features: { multipleRoles: false, guardianAccess: false },
      },
    });

    // Create a basic staff account (uses slot 2 of 2)
    const staffRes = await api('POST', '/api/users', {
      name: 'Basic Staff',
      email: `staff_${Date.now()}@test.local`,
      password: 'Password123!',
      role: 'staff',
    }, tenant.token);
    assert.equal(staffRes.status, 201);
    const staffId = staffRes.body.data._id;

    // Attempting to promote staff -> teacher via PATCH must fail with PLAN_FEATURE_REQUIRED
    const promoteTeacher = await api('PATCH', `/api/users/${staffId}`, { role: 'teacher' }, tenant.token);
    assert.equal(promoteTeacher.status, 403);
    assert.equal(promoteTeacher.body.code, 'PLAN_FEATURE_REQUIRED');
    assert.equal(promoteTeacher.body.feature, 'multipleRoles');

    // Attempting to change role -> guardian via PATCH must fail with guardianAccess
    const promoteGuardian = await api('PATCH', `/api/users/${staffId}`, { role: 'guardian' }, tenant.token);
    assert.equal(promoteGuardian.status, 403);
    assert.equal(promoteGuardian.body.code, 'PLAN_FEATURE_REQUIRED');
    assert.equal(promoteGuardian.body.feature, 'guardianAccess');

    // Enable multipleRoles but keep maxTeachers = 0 -> teacher promotion blocked by quota
    await School.findByIdAndUpdate(tenant.schoolId, {
      $set: { custom_features: { multipleRoles: true } },
    });
    const teacherQuotaFail = await api('PATCH', `/api/users/${staffId}`, { role: 'teacher' }, tenant.token);
    assert.equal(teacherQuotaFail.status, 403);
    assert.equal(teacherQuotaFail.body.code, 'QUOTA_EXCEEDED');
  });

  it('enforces feature gates on exams, homework, school-notices, reports, sms-order, bulk import, and custom branding', async () => {
    const tenant = await createTestSchoolAndAdmin('FreeModulesGate');
    await School.findByIdAndUpdate(tenant.schoolId, { $set: { plan_slug: 'free' } });

    const checks = [
      ['GET', '/api/exams', null, 'examsAndResults'],
      ['GET', '/api/grading', null, 'examsAndResults'],
      ['GET', '/api/results', null, 'examsAndResults'],
      ['GET', '/api/homework', null, 'homeworkModule'],
      ['GET', '/api/school-notices', null, 'schoolNotices'],
      ['GET', '/api/reports/students', null, 'exportReports'],
      ['POST', '/api/sms-order/create-manual', { smsCount: 500, sender_last4: '1234', trxid: 'TXFREE1' }, 'smsNotifications'],
      ['POST', '/api/students/bulk', { students: [{ name: 'Bulk Kid', class: 'One' }] }, 'bulkStudentImport'],
      ['PUT', '/api/settings/categories', { feeCategories: ['Custom'] }, 'customFeeCategories'],
      ['PATCH', '/api/settings', { logoUrl: 'https://example.com/logo.png' }, 'customBranding'],
    ];

    for (const [method, path, body, expectedFeature] of checks) {
      const res = await api(method, path, body, tenant.token);
      assert.equal(res.status, 403, `${method} ${path} should be 403 on free plan`);
      assert.equal(res.body.code, 'PLAN_FEATURE_REQUIRED', `${method} ${path} code mismatch`);
      assert.equal(res.body.feature, expectedFeature, `${method} ${path} feature mismatch`);
    }
  });

  it('enforces class, exam, and bulkImportRows quotas', async () => {
    const tenant = await createTestSchoolAndAdmin('QuotaSchool');
    await School.findByIdAndUpdate(tenant.schoolId, {
      $set: {
        'custom_limits.maxClasses': 1,
        'custom_limits.maxExamsPerSession': 1,
        'custom_limits.maxBulkImportRows': 2,
      },
    });

    // Classes quota: 1st allowed, 2nd blocked
    assert.equal((await api('POST', '/api/academic/classes', { name: 'Class 1' }, tenant.token)).status, 201);
    const cls2 = await api('POST', '/api/academic/classes', { name: 'Class 2' }, tenant.token);
    assert.equal(cls2.status, 403);
    assert.equal(cls2.body.code, 'QUOTA_EXCEEDED');

    // Exams quota: 1st allowed, 2nd blocked
    assert.equal((await api('POST', '/api/exams', { name: 'Midterm' }, tenant.token)).status, 201);
    const exam2 = await api('POST', '/api/exams', { name: 'Final' }, tenant.token);
    assert.equal(exam2.status, 403);
    assert.equal(exam2.body.code, 'QUOTA_EXCEEDED');

    // Bulk import rows cap: 3 rows blocked when cap is 2
    const bulkRes = await api('POST', '/api/students/bulk', {
      students: [
        { name: 'A', class: 'Class 1' },
        { name: 'B', class: 'Class 1' },
        { name: 'C', class: 'Class 1' },
      ],
    }, tenant.token);
    assert.equal(bulkRes.status, 403);
    assert.equal(bulkRes.body.code, 'QUOTA_EXCEEDED');
  });

  it('validates subscription-wise settings via /api/settings/preferences and enforces them at runtime', async () => {
    const tenant = await createTestSchoolAndAdmin('SettingsSchool');

    // Switch to Free plan (autoSmsAlerts=false, attendanceEditWindowDays cap = 3, autoIncomeTracking=true in test free plan -> override false)
    await School.findByIdAndUpdate(tenant.schoolId, {
      $set: {
        plan_slug: 'free',
        custom_features: { autoIncomeTracking: false },
      },
    });

    // 1. Trying to enable autoSmsOnAbsent on Free -> 403 PLAN_FEATURE_REQUIRED
    const lockFail = await api('PATCH', '/api/settings/preferences', { autoSmsOnAbsent: true }, tenant.token);
    assert.equal(lockFail.status, 403);
    assert.equal(lockFail.body.code, 'PLAN_FEATURE_REQUIRED');

    // 2. Trying to set attendanceEditWindowDays = 10 on Free (max 3) -> 403 SETTING_CAP_EXCEEDED
    const capFail = await api('PATCH', '/api/settings/preferences', { attendanceEditWindowDays: 10 }, tenant.token);
    assert.equal(capFail.status, 403);
    assert.equal(capFail.body.code, 'SETTING_CAP_EXCEEDED');

    // 3. Allowed setting: disable partial payments + set attendanceEditWindowDays = 2
    const okPref = await api('PATCH', '/api/settings/preferences', {
      allowPartialPayments: false,
      attendanceEditWindowDays: 2,
    }, tenant.token);
    assert.equal(okPref.status, 200);
    assert.equal(okPref.body.data.effectiveSettings.allowPartialPayments, false);
    assert.equal(okPref.body.data.effectiveSettings.attendanceEditWindowDays, 2);

    // 4. Runtime enforcement: Attendance older than 2 days is rejected
    const student = await Student.create({
      school_id: tenant.schoolId,
      name: 'Attend Kid',
      class: 'Six',
      status: 'active',
    });
    const oldDate = new Date(Date.now() - 5 * 86400000).toISOString().slice(0, 10);
    const attFail = await api('POST', '/api/attendance/mark', {
      date: oldDate,
      class: 'Six',
      records: [{ student_id: student._id.toString(), status: 'present' }],
    }, tenant.token);
    assert.equal(attFail.status, 403);
    assert.equal(attFail.body.code, 'ATTENDANCE_WINDOW_EXCEEDED');

    // 5. Runtime enforcement: Partial payment rejected when allowPartialPayments=false
    const fee = await Fee.create({
      school_id: tenant.schoolId,
      student_id: student._id,
      month: '2026-06',
      category: 'student_fee',
      total_fee: 1000,
      paid_amount: 0,
      discount_amount: 0,
      due_amount: 1000,
      status: 'unpaid',
    });
    const partialRes = await api('POST', `/api/fees/${fee._id}/collect`, { amount: 500 }, tenant.token);
    assert.equal(partialRes.status, 400);

    // 6. Runtime enforcement: Full payment succeeds, AND autoIncomeTracking=false means NO Income record created
    const fullRes = await api('POST', `/api/fees/${fee._id}/collect`, { amount: 1000 }, tenant.token);
    assert.equal(fullRes.status, 200);
    const incomeCount = await Income.countDocuments({ school_id: tenant.schoolId, fee_id: fee._id });
    assert.equal(incomeCount, 0);
  });

  it('enforces guardianAccess and guardian visibility settings on guardian portal', async () => {
    const tenant = await createTestSchoolAndAdmin('GuardianGate');

    const student = await Student.create({
      school_id: tenant.schoolId,
      name: 'Ward One',
      class: 'Five',
      guardianPhone: '01711112222',
      status: 'active',
    });

    const guardian = await User.create({
      school_id: tenant.schoolId,
      name: 'Parent One',
      phone: '01711112222',
      passwordHash: 'ParentPass123!',
      role: 'guardian',
      student_ids: [student._id],
    });

    const loginRes = await api('POST', '/api/auth/login', {
      phone: guardian.phone,
      password: 'ParentPass123!',
    });
    assert.equal(loginRes.status, 200);
    const gToken = loginRes.body.data.token;

    // Disable guardianShowFees via preferences
    const prefRes = await api('PATCH', '/api/settings/preferences', {
      guardianShowFees: false,
      guardianShowAttendance: false,
    }, tenant.token);
    assert.equal(prefRes.status, 200);

    // Guardian fees & attendance endpoints blocked with SETTING_DISABLED
    const gFees = await api('GET', `/api/guardian/children/${student._id}/fees`, null, gToken);
    assert.equal(gFees.status, 403);
    assert.equal(gFees.body.code, 'SETTING_DISABLED');

    const gAtt = await api('GET', `/api/guardian/children/${student._id}/attendance?month=2026-06`, null, gToken);
    assert.equal(gAtt.status, 403);
    assert.equal(gAtt.body.code, 'SETTING_DISABLED');

    // Downgrade school to free plan (guardianAccess=false) -> even /api/guardian/children blocked
    await School.findByIdAndUpdate(tenant.schoolId, { $set: { plan_slug: 'free' } });
    const gChildren = await api('GET', '/api/guardian/children', null, gToken);
    assert.equal(gChildren.status, 403);
    assert.equal(gChildren.body.code, 'PLAN_FEATURE_REQUIRED');
    assert.equal(gChildren.body.feature, 'guardianAccess');
  });
});
