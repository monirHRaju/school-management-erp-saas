'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const User = require('../src/models/User');
const {
  setupTestEnvironment,
  teardownTestEnvironment,
  api,
  createTestSchoolAndAdmin,
} = require('./helpers');

describe('Guardian Portal Phase 1 APIs', () => {
  before(async () => {
    await setupTestEnvironment();
  });

  after(async () => {
    await teardownTestEnvironment();
  });

  it('returns overview, attendance with late/leave/holidays, results with rank, and group-filtered homework', async () => {
    const school = await createTestSchoolAndAdmin('GuardianPhase1');

    // Create two children for the same guardian, and one sibling/other student in same class for rank check
    const stu1Res = await api('POST', '/api/students', {
      name: 'Child Science',
      fatherName: 'Parent One',
      dateOfBirth: '2012-01-10',
      gender: 'male',
      admissionDate: '2026-01-01',
      class: 'Nine',
      section: 'A',
      group: 'Science',
      session: '2026',
      rollNo: '1',
      guardianName: 'Parent One',
      guardianPhone: '01711223344',
    }, school.token);
    assert.equal(stu1Res.status, 201);
    const child1Id = stu1Res.body.data._id;

    const stu2Res = await api('POST', '/api/students', {
      name: 'Child Arts',
      fatherName: 'Parent One',
      dateOfBirth: '2012-05-12',
      gender: 'female',
      admissionDate: '2026-01-01',
      class: 'Nine',
      section: 'A',
      group: 'Arts',
      session: '2026',
      rollNo: '2',
      guardianName: 'Parent One',
      guardianPhone: '01711223344',
    }, school.token);
    assert.equal(stu2Res.status, 201);
    const child2Id = stu2Res.body.data._id;

    const otherStuRes = await api('POST', '/api/students', {
      name: 'Other Student',
      fatherName: 'Other Parent',
      dateOfBirth: '2012-03-15',
      gender: 'male',
      admissionDate: '2026-01-01',
      class: 'Nine',
      section: 'A',
      group: 'Science',
      session: '2026',
      rollNo: '3',
      guardianName: 'Other Parent',
      guardianPhone: '01899887766',
    }, school.token);
    assert.equal(otherStuRes.status, 201);
    const otherId = otherStuRes.body.data._id;

    // Login as Guardian One
    const gLogin = await api('POST', '/api/auth/login', {
      phone: '01711223344',
      password: '01711223344',
    });
    assert.equal(gLogin.status, 200);
    const gToken = gLogin.body.data.token;

    // Mark attendance (present + late + absent + leave)
    const now = new Date();
    const ym = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
    const d1 = `${ym}-01`;
    const d2 = `${ym}-02`;
    const d3 = `${ym}-03`;
    const d4 = `${ym}-04`;
    const holidayDate = `${ym}-15`;

    await api('POST', '/api/attendance/mark', {
      date: d1, class: 'Nine', section: 'A',
      records: [{ student_id: child1Id, status: 'present' }],
    }, school.token);
    await api('POST', '/api/attendance/mark', {
      date: d2, class: 'Nine', section: 'A',
      records: [{ student_id: child1Id, status: 'late' }],
    }, school.token);
    await api('POST', '/api/attendance/mark', {
      date: d3, class: 'Nine', section: 'A',
      records: [{ student_id: child1Id, status: 'absent' }],
    }, school.token);
    await api('POST', '/api/attendance/mark', {
      date: d4, class: 'Nine', section: 'A',
      records: [{ student_id: child1Id, status: 'leave' }],
    }, school.token);

    // Add a holiday in this month
    const holRes = await api('POST', '/api/holidays', {
      date: holidayDate,
      name: 'Victory Day',
      description: 'National Holiday',
    }, school.token);
    assert.equal(holRes.status, 201);

    // Attendance endpoint returns present+late=2/4 -> 50%, plus holidays & yearSummary
    const attRes = await api('GET', `/api/guardian/children/${child1Id}/attendance?month=${ym}`, null, gToken);
    assert.equal(attRes.status, 200);
    assert.equal(attRes.body.data.summary.totalDays, 4);
    assert.equal(attRes.body.data.summary.present, 1);
    assert.equal(attRes.body.data.summary.late, 1);
    assert.equal(attRes.body.data.summary.absent, 1);
    assert.equal(attRes.body.data.summary.leave, 1);
    assert.equal(attRes.body.data.summary.percentage, 50);
    assert.equal(attRes.body.data.holidays.length, 1);
    assert.equal(attRes.body.data.holidays[0].name, 'Victory Day');
    assert.ok(Array.isArray(attRes.body.data.weeklyHolidays));
    assert.equal(attRes.body.data.yearSummary.totalDays, 4);

    // Create exam + results
    const examRes = await api('POST', '/api/exams', {
      name: 'Annual Exam',
      session: '2026',
      class: 'Nine',
      term: 'Final',
    }, school.token);
    assert.equal(examRes.status, 201);
    const examId = examRes.body.data._id;

    // Enter results: Other Student scores 90, Child Science scores 80 -> Child Science rank = 2
    const entryRes = await api('POST', '/api/results/entry', {
      exam_id: examId,
      session: '2026',
      class: 'Nine',
      section: 'A',
      subject: 'Physics',
      entries: [
        { student_id: otherId, writtenMark: 70, mcqMark: 20, practicalMark: 0 },
        { student_id: child1Id, writtenMark: 60, mcqMark: 20, practicalMark: 0 },
      ],
    }, school.token);
    assert.equal(entryRes.status, 200);

    // Guardian can view Child1 exams & results
    const gExams = await api('GET', `/api/guardian/children/${child1Id}/exams`, null, gToken);
    assert.equal(gExams.status, 200);
    assert.equal(gExams.body.data.examsWithResults.length, 1);
    assert.equal(gExams.body.data.examsWithResults[0].totalMark, 80);

    const gResults = await api('GET', `/api/guardian/children/${child1Id}/results?examId=${examId}`, null, gToken);
    assert.equal(gResults.status, 200);
    assert.equal(gResults.body.data.summary.totalMark, 80);
    assert.equal(gResults.body.data.summary.gpa, '5.00');
    assert.equal(gResults.body.data.summary.result, 'PASS');
    assert.equal(gResults.body.data.summary.rank, 2);
    assert.equal(gResults.body.data.summary.totalParticipants, 2);

    // Guardian cannot view Other Student's results
    const otherResults = await api('GET', `/api/guardian/children/${otherId}/results?examId=${examId}`, null, gToken);
    assert.equal(otherResults.status, 403);

    // Homework: one for Science, one for Arts
    const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    await api('POST', '/api/homework', {
      title: 'Physics Lab',
      description: 'Lab report',
      subject: 'Physics',
      class: 'Nine',
      section: 'A',
      group: 'Science',
      due_date: tomorrow,
    }, school.token);
    await api('POST', '/api/homework', {
      title: 'History Essay',
      description: 'Write essay',
      subject: 'History',
      class: 'Nine',
      section: 'A',
      group: 'Arts',
      due_date: tomorrow,
    }, school.token);

    // Filter homework by studentId=child1Id -> only Physics Lab (Science)
    const hwChild1 = await api('GET', `/api/homework?studentId=${child1Id}`, null, gToken);
    assert.equal(hwChild1.status, 200);
    assert.equal(hwChild1.body.data.length, 1);
    assert.equal(hwChild1.body.data[0].title, 'Physics Lab');

    // Filter homework by unowned student -> 403
    const hwForbidden = await api('GET', `/api/homework?studentId=${otherId}`, null, gToken);
    assert.equal(hwForbidden.status, 403);

    // Create a school notice for guardians
    await api('POST', '/api/school-notices', {
      title: 'PTM Notice',
      message: 'Meeting on Saturday',
      target_type: 'role',
      target_roles: ['guardian'],
    }, school.token);

    // Overview endpoint
    const ov = await api('GET', '/api/guardian/overview', null, gToken);
    assert.equal(ov.status, 200);
    assert.equal(ov.body.data.totals.childrenCount, 2);
    assert.equal(ov.body.data.totals.unreadNoticesCount, 1);
    assert.equal(ov.body.data.totals.activeHomeworkCount, 2);
    const c1Ov = ov.body.data.children.find((c) => c._id === child1Id);
    assert.equal(c1Ov.monthAttendance.percentage, 50);
    assert.equal(c1Ov.latestResult.gpa, '5.00');

    // Disable guardianShowResults -> results endpoint returns 403 SETTING_DISABLED
    const prefRes = await api('PATCH', '/api/settings/preferences', { guardianShowResults: false }, school.token);
    assert.equal(prefRes.status, 200);
    const blockedRes = await api('GET', `/api/guardian/children/${child1Id}/results?examId=${examId}`, null, gToken);
    assert.equal(blockedRes.status, 403);
    assert.equal(blockedRes.body.code, 'SETTING_DISABLED');
    assert.equal(blockedRes.body.setting, 'guardianShowResults');

    // Phase 2: Homework completion toggle + overview completedCount
    const physicsHwId = hwChild1.body.data[0]._id;
    const toggleOn = await api('POST', `/api/guardian/homework/${physicsHwId}/toggle`, {
      studentId: child1Id,
      completed: true,
    }, gToken);
    assert.equal(toggleOn.status, 200);
    assert.equal(toggleOn.body.data.completed, true);

    const hwAfterToggle = await api('GET', `/api/homework?studentId=${child1Id}`, null, gToken);
    assert.equal(hwAfterToggle.status, 200);
    assert.deepEqual(hwAfterToggle.body.data[0].completedStudentIds, [child1Id]);

    // Cannot toggle homework for Arts group with Science child, or unowned student
    const toggleUnowned = await api('POST', `/api/guardian/homework/${physicsHwId}/toggle`, {
      studentId: otherId,
      completed: true,
    }, gToken);
    assert.equal(toggleUnowned.status, 403);

    const ovAfter = await api('GET', '/api/guardian/overview', null, gToken);
    assert.equal(ovAfter.status, 200);
    assert.equal(ovAfter.body.data.totals.activeHomeworkCount, 1);
    const c1After = ovAfter.body.data.children.find((c) => c._id === child1Id);
    assert.equal(c1After.homework.completedCount, 1);
    assert.equal(c1After.homework.activeCount, 0);

    // Phase 2: Academics (subjects, teachers, holidays)
    await api('POST', '/api/academic/subjects', {
      name: 'Physics',
      code: '174',
      classes: ['Nine'],
      writtenMark: 70,
      mcqMark: 30,
    }, school.token);
    const teacherEmail = `teacher_${Date.now()}@test.local`;
    await api('POST', '/api/users', {
      name: 'Teacher Rahman',
      email: teacherEmail,
      password: 'Password123!',
      role: 'teacher',
    }, school.token);
    const tLogin = await api('POST', '/api/auth/login', {
      email: teacherEmail,
      password: 'Password123!',
    });
    assert.equal(tLogin.status, 200);
    await api('PATCH', '/api/profile', {
      designation: 'Senior Teacher',
      subjects: ['Physics'],
    }, tLogin.body.data.token);

    const acadRes = await api('GET', `/api/guardian/children/${child1Id}/academics`, null, gToken);
    assert.equal(acadRes.status, 200);
    assert.equal(acadRes.body.data.subjects.length, 1);
    assert.equal(acadRes.body.data.subjects[0].name, 'Physics');
    assert.equal(acadRes.body.data.teachers.length, 1);
    assert.equal(acadRes.body.data.teachers[0].name, 'Teacher Rahman');
    assert.equal(acadRes.body.data.teachers[0].teachesChildClass, true);

    // Phase 2: Admit card endpoint
    const admitRes = await api('GET', `/api/guardian/children/${child1Id}/admit-card?examId=${examId}`, null, gToken);
    assert.equal(admitRes.status, 200);
    assert.equal(admitRes.body.data.student.name, 'Child Science');
    assert.equal(admitRes.body.data.exam.name, 'Annual Exam');

    const admitForbidden = await api('GET', `/api/guardian/children/${otherId}/admit-card`, null, gToken);
    assert.equal(admitForbidden.status, 403);

    // Phase 3: Fee Payment Request -> Admin Approve -> updates Fee & creates FeePayment
    const feeRes = await api('POST', '/api/fees/one-time', {
      student_id: child1Id,
      fee_type: 'exam',
      amount: 500,
      description: 'Annual Exam Fee',
    }, school.token);
    assert.equal(feeRes.status, 201);
    const feeId = feeRes.body.data._id;

    const prCreate = await api('POST', '/api/guardian/payment-requests', {
      feeId,
      amount: 500,
      paymentMethod: 'bkash',
      transactionId: 'TRX123456',
      senderPhone: '01711223344',
    }, gToken);
    assert.equal(prCreate.status, 201);
    const prId = prCreate.body.data._id;

    const prListAdmin = await api('GET', '/api/fees/payment-requests?status=pending', null, school.token);
    assert.equal(prListAdmin.status, 200);
    assert.equal(prListAdmin.body.pendingCount, 1);

    const prApprove = await api('POST', `/api/fees/payment-requests/${prId}/approve`, {}, school.token);
    assert.equal(prApprove.status, 200);
    assert.equal(prApprove.body.data.fee.status, 'paid');
    assert.equal(prApprove.body.data.fee.due_amount, 0);

    // Phase 3: Leave Request -> Admin Approve -> auto-marks Attendance as 'leave'
    const leaveDate1 = `${ym}-10`;
    const leaveDate2 = `${ym}-11`;
    const lrCreate = await api('POST', '/api/guardian/leave-requests', {
      studentId: child1Id,
      fromDate: leaveDate1,
      toDate: leaveDate2,
      reason: 'Family function',
    }, gToken);
    assert.equal(lrCreate.status, 201);
    const lrId = lrCreate.body.data._id;

    const lrApprove = await api('POST', `/api/attendance/leave-requests/${lrId}/review`, {
      status: 'approved',
      reviewNote: 'Granted',
    }, school.token);
    assert.equal(lrApprove.status, 200);
    assert.equal(lrApprove.body.data.status, 'approved');

    const attAfterLeave = await api('GET', `/api/guardian/children/${child1Id}/attendance?month=${ym}`, null, gToken);
    assert.equal(attAfterLeave.status, 200);
    assert.equal(attAfterLeave.body.data.summary.leave, 3); // 1 earlier + 2 approved leave days

    // Phase 3: Class-targeted notice visibility
    await api('POST', '/api/school-notices', {
      title: 'Class Nine Notice',
      message: 'Bring lab coat',
      target_type: 'class',
      target_class: 'Nine',
      target_section: 'A',
    }, school.token);
    const noticesRes = await api('GET', '/api/school-notices', null, gToken);
    assert.equal(noticesRes.status, 200);
    assert.ok(noticesRes.body.data.some((n) => n.title === 'Class Nine Notice'));

    // Phase 3: Class Routine -> Admin PUT -> Guardian GET
    const putRoutine = await api('PUT', '/api/academic/routines', {
      class: 'Nine',
      section: 'A',
      day: 'Sunday',
      periods: [
        { periodNo: 1, startTime: '09:00', endTime: '09:45', subject: 'Physics', teacherName: 'Teacher Rahman', room: '101' },
      ],
    }, school.token);
    assert.equal(putRoutine.status, 200);

    const gRoutine = await api('GET', `/api/guardian/children/${child1Id}/routine`, null, gToken);
    assert.equal(gRoutine.status, 200);
    assert.equal(gRoutine.body.data.routines.length, 1);
    assert.equal(gRoutine.body.data.routines[0].periods[0].subject, 'Physics');
  });

  it('handles default-password flag, multi-school phone disambiguation, and SMS OTP password reset', async () => {
    const schoolA = await createTestSchoolAndAdmin('MultiA');
    const schoolB = await createTestSchoolAndAdmin('MultiB');

    const sharedPhone = '01755667788';
    await api('POST', '/api/students', {
      name: 'Stu A',
      fatherName: 'Father Shared',
      dateOfBirth: '2013-01-01',
      gender: 'male',
      admissionDate: '2026-01-01',
      class: 'Six',
      session: '2026',
      guardianPhone: sharedPhone,
    }, schoolA.token);

    // Single school login -> mustChangePassword is true
    const loginA = await api('POST', '/api/auth/login', {
      phone: sharedPhone,
      password: sharedPhone,
    });
    assert.equal(loginA.status, 200);
    assert.equal(loginA.body.data.user.mustChangePassword, true);

    // Create student in School B with same guardianPhone
    await api('POST', '/api/students', {
      name: 'Stu B',
      fatherName: 'Father Shared',
      dateOfBirth: '2014-01-01',
      gender: 'female',
      admissionDate: '2026-01-01',
      class: 'Five',
      session: '2026',
      guardianPhone: sharedPhone,
    }, schoolB.token);

    // Login without schoolId -> 409 MULTIPLE_SCHOOLS
    const multiLogin = await api('POST', '/api/auth/login', {
      phone: sharedPhone,
      password: sharedPhone,
    });
    assert.equal(multiLogin.status, 409);
    assert.equal(multiLogin.body.code, 'MULTIPLE_SCHOOLS');
    assert.equal(multiLogin.body.schools.length, 2);

    // Login with schoolId -> succeeds for School B
    const loginB = await api('POST', '/api/auth/login', {
      phone: sharedPhone,
      password: sharedPhone,
      schoolId: schoolB.schoolId,
    });
    assert.equal(loginB.status, 200);
    assert.equal(loginB.body.data.school._id, schoolB.schoolId);

    // Change password via /api/guardian/profile -> clears mustChangePassword
    const patchProf = await api('PATCH', '/api/guardian/profile', {
      currentPassword: sharedPhone,
      newPassword: 'NewSecurePassword1',
    }, loginB.body.data.token);
    assert.equal(patchProf.status, 200);
    assert.equal(patchProf.body.data.mustChangePassword, false);

    // Forgot password without schoolId -> 409 MULTIPLE_SCHOOLS
    const fpMulti = await api('POST', '/api/auth/forgot-password/request', {
      phone: sharedPhone,
    });
    assert.equal(fpMulti.status, 409);
    assert.equal(fpMulti.body.code, 'MULTIPLE_SCHOOLS');

    // Forgot password with schoolId -> 200 & sets resetOtpHash
    const fpReq = await api('POST', '/api/auth/forgot-password/request', {
      phone: sharedPhone,
      schoolId: schoolA.schoolId,
    });
    assert.equal(fpReq.status, 200);

    // Set known OTP hash to test /forgot-password/reset verification
    const userA = await User.findOne({ school_id: schoolA.schoolId, phone: sharedPhone });
    assert.ok(userA);
    userA.resetOtpHash = await bcrypt.hash('654321', 8);
    await userA.save();

    const wrongOtp = await api('POST', '/api/auth/forgot-password/reset', {
      phone: sharedPhone,
      schoolId: schoolA.schoolId,
      otp: '000000',
      newPassword: 'ResetPassword99',
    });
    assert.equal(wrongOtp.status, 400);

    const resetOk = await api('POST', '/api/auth/forgot-password/reset', {
      phone: sharedPhone,
      schoolId: schoolA.schoolId,
      otp: '654321',
      newPassword: 'ResetPassword99',
    });
    assert.equal(resetOk.status, 200);

    // Login with new password succeeds & mustChangePassword is false
    const loginAfterReset = await api('POST', '/api/auth/login', {
      phone: sharedPhone,
      password: 'ResetPassword99',
    });
    assert.equal(loginAfterReset.status, 200);
    assert.equal(loginAfterReset.body.data.school._id, schoolA.schoolId);
    assert.equal(loginAfterReset.body.data.user.mustChangePassword, false);
  });
});
