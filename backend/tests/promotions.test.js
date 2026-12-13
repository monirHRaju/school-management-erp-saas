'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const School = require('../src/models/School');
const Fee = require('../src/models/Fee');
const { invalidateSchoolCache } = require('../src/services/entitlements');
const {
  setupTestEnvironment,
  teardownTestEnvironment,
  api,
  createTestSchoolAndAdmin,
} = require('./helpers');

describe('Student Promotion Module', () => {
  let schoolA;
  let schoolB;
  let stuTop;
  let stuSecond;
  let stuFail;
  let stuNoResult;
  let stuGrad;
  let finalExam;
  let executedBatchId;

  const baseStudentFields = {
    fatherName: 'Md. Rahman',
    dateOfBirth: '2014-05-10',
    gender: 'Male',
    admissionDate: '2026-01-05',
  };

  before(async () => {
    await setupTestEnvironment();
    schoolA = await createTestSchoolAndAdmin('PromoSchoolA');
    schoolB = await createTestSchoolAndAdmin('PromoSchoolB');

    // Configure classes with order & nextClass
    const c5 = await api(
      'POST',
      '/api/academic/classes',
      { name: 'Five', order: 5, nextClass: 'Six', tuitionFee: 1000, sessionFee: 1500 },
      schoolA.token
    );
    assert.equal(c5.status, 201);

    const c6 = await api(
      'POST',
      '/api/academic/classes',
      { name: 'Six', order: 6, nextClass: 'Seven', tuitionFee: 1200, sessionFee: 2000 },
      schoolA.token
    );
    assert.equal(c6.status, 201);

    const c10 = await api(
      'POST',
      '/api/academic/classes',
      { name: 'Ten', order: 10, nextClass: '', tuitionFee: 1800, sessionFee: 2500 },
      schoolA.token
    );
    assert.equal(c10.status, 201);

    // Create students in Class Five (2026)
    const s1 = await api(
      'POST',
      '/api/students',
      {
        ...baseStudentFields,
        name: 'Student Top',
        guardianPhone: '01711000001',
        class: 'Five',
        section: 'A',
        session: '2026',
        rollNo: '10',
        monthlyFee: 1000,
      },
      schoolA.token
    );
    assert.equal(s1.status, 201);
    stuTop = s1.body.data;

    const s2 = await api(
      'POST',
      '/api/students',
      {
        ...baseStudentFields,
        name: 'Student Second',
        guardianPhone: '01711000002',
        class: 'Five',
        section: 'A',
        session: '2026',
        rollNo: '02',
        monthlyFee: 1000,
      },
      schoolA.token
    );
    assert.equal(s2.status, 201);
    stuSecond = s2.body.data;

    const s3 = await api(
      'POST',
      '/api/students',
      {
        ...baseStudentFields,
        name: 'Student Fail',
        guardianPhone: '01711000003',
        class: 'Five',
        section: 'A',
        session: '2026',
        rollNo: '01',
        monthlyFee: 1000,
      },
      schoolA.token
    );
    assert.equal(s3.status, 201);
    stuFail = s3.body.data;

    const s4 = await api(
      'POST',
      '/api/students',
      {
        ...baseStudentFields,
        name: 'Student Absent',
        guardianPhone: '01711000004',
        class: 'Five',
        section: 'A',
        session: '2026',
        rollNo: '15',
        monthlyFee: 1000,
      },
      schoolA.token
    );
    assert.equal(s4.status, 201);
    stuNoResult = s4.body.data;

    // Create student in Class Ten (terminal class)
    const s5 = await api(
      'POST',
      '/api/students',
      {
        ...baseStudentFields,
        name: 'Senior Graduate',
        guardianPhone: '01711000005',
        class: 'Ten',
        section: 'A',
        session: '2026',
        rollNo: '01',
        monthlyFee: 1800,
      },
      schoolA.token
    );
    assert.equal(s5.status, 201);
    stuGrad = s5.body.data;

    // Create Final Exam & enter results for Class Five
    const ex = await api(
      'POST',
      '/api/exams',
      { name: 'Final', session: '2026', class: 'Five', term: 'Final' },
      schoolA.token
    );
    assert.equal(ex.status, 201);
    finalExam = ex.body.data;

    const resEntry = await api(
      'POST',
      '/api/results/entry',
      {
        exam_id: finalExam._id,
        session: '2026',
        class: 'Five',
        section: 'A',
        subject: 'Bangla',
        entries: [
          { student_id: stuTop._id, writtenMark: 90, mcqMark: 0, practicalMark: 0 },
          { student_id: stuSecond._id, writtenMark: 75, mcqMark: 0, practicalMark: 0 },
          { student_id: stuFail._id, writtenMark: 20, mcqMark: 0, practicalMark: 0 },
        ],
      },
      schoolA.token
    );
    assert.equal(resEntry.status, 200);
  });

  after(async () => {
    await teardownTestEnvironment();
  });

  it('previews annual promotion with merit rolls, repeat suggestion, and no-result skip', async () => {
    const res = await api(
      'GET',
      '/api/promotions/preview?fromSession=2026&fromClass=Five&targetSession=2027&basis=annual',
      null,
      schoolA.token
    );
    assert.equal(res.status, 200);
    assert.equal(res.body.data.meta.defaultNextClass, 'Six');
    assert.deepEqual(res.body.data.meta.summary, {
      total: 4,
      passed: 2,
      failed: 1,
      noResult: 1,
    });

    const byId = new Map(res.body.data.items.map((it) => [it.studentId, it]));
    const topItem = byId.get(stuTop._id);
    const secondItem = byId.get(stuSecond._id);
    const failItem = byId.get(stuFail._id);
    const noResItem = byId.get(stuNoResult._id);

    assert.equal(topItem.suggestedAction, 'promote');
    assert.equal(topItem.suggestedTargetClass, 'Six');
    assert.equal(topItem.meritRollNo, '1');
    assert.equal(topItem.examSummary.result, 'PASS');

    assert.equal(secondItem.suggestedAction, 'promote');
    assert.equal(secondItem.meritRollNo, '2');

    assert.equal(failItem.suggestedAction, 'repeat');
    assert.equal(failItem.suggestedTargetClass, 'Five');
    assert.equal(failItem.examSummary.result, 'FAIL');

    assert.equal(noResItem.suggestedAction, 'skip');
    assert.equal(noResItem.examSummary, null);
  });

  it('supports exam basis preview with specific examId', async () => {
    const res = await api(
      'GET',
      `/api/promotions/preview?fromSession=2026&fromClass=Five&targetSession=2027&basis=exam&examId=${finalExam._id}`,
      null,
      schoolA.token
    );
    assert.equal(res.status, 200);
    assert.equal(res.body.data.meta.basis, 'exam');
    assert.equal(res.body.data.meta.examName, 'Final');
    assert.equal(res.body.data.meta.summary.passed, 2);
  });

  it('blocks annual/exam preview on free plan but allows manual mode', async () => {
    await School.findByIdAndUpdate(schoolA.schoolId, { $set: { plan_slug: 'free' } });
    invalidateSchoolCache(schoolA.schoolId);

    const blocked = await api(
      'GET',
      '/api/promotions/preview?fromSession=2026&fromClass=Five&targetSession=2027&basis=annual',
      null,
      schoolA.token
    );
    assert.equal(blocked.status, 403);
    assert.equal(blocked.body.code, 'PLAN_FEATURE_REQUIRED');

    const manual = await api(
      'GET',
      '/api/promotions/preview?fromSession=2026&fromClass=Five&targetSession=2027&basis=manual',
      null,
      schoolA.token
    );
    assert.equal(manual.status, 200);
    assert.equal(manual.body.data.meta.basis, 'manual');
    assert.equal(manual.body.data.items.length, 4);

    // Restore pro plan
    await School.findByIdAndUpdate(schoolA.schoolId, { $set: { plan_slug: 'pro' } });
    invalidateSchoolCache(schoolA.schoolId);
  });

  it('executes promotion batch with monthlyFee update, sessionFee generation, repeat, and skip', async () => {
    const res = await api(
      'POST',
      '/api/promotions/execute',
      {
        fromSession: '2026',
        fromClass: 'Five',
        targetSession: '2027',
        basis: 'annual',
        feeOptions: { updateMonthlyFee: true, generateSessionFee: true },
        items: [
          {
            studentId: stuTop._id,
            action: 'promote',
            targetClass: 'Six',
            targetSection: 'A',
            targetRollNo: '1',
            totalMark: 90,
            gpa: '5.00',
            rank: 1,
            result: 'PASS',
          },
          {
            studentId: stuSecond._id,
            action: 'promote',
            targetClass: 'Six',
            targetSection: 'A',
            targetRollNo: '2',
            totalMark: 75,
            gpa: '4.00',
            rank: 2,
            result: 'PASS',
          },
          {
            studentId: stuFail._id,
            action: 'repeat',
            targetClass: 'Five',
            targetSection: 'A',
            targetRollNo: '1',
            totalMark: 20,
            gpa: '0.00',
            rank: 3,
            result: 'FAIL',
          },
          {
            studentId: stuNoResult._id,
            action: 'skip',
          },
        ],
      },
      schoolA.token
    );

    assert.equal(res.status, 201);
    executedBatchId = res.body.data.batchId;
    assert.deepEqual(res.body.data.summary, {
      promoted: 2,
      repeated: 1,
      graduated: 0,
      skipped: 1,
      feesCreated: 3,
    });

    // Verify promoted student state + history
    const topRes = await api('GET', `/api/students/${stuTop._id}`, null, schoolA.token);
    assert.equal(topRes.body.data.session, '2027');
    assert.equal(topRes.body.data.class, 'Six');
    assert.equal(topRes.body.data.rollNo, '1');
    assert.equal(topRes.body.data.monthlyFee, 1200);
    assert.equal(topRes.body.data.promotionHistory.length, 1);
    assert.equal(topRes.body.data.promotionHistory[0].action, 'promoted');
    assert.equal(topRes.body.data.promotionHistory[0].fromClass, 'Five');

    // Verify repeated student state
    const failRes = await api('GET', `/api/students/${stuFail._id}`, null, schoolA.token);
    assert.equal(failRes.body.data.session, '2027');
    assert.equal(failRes.body.data.class, 'Five');
    assert.equal(failRes.body.data.monthlyFee, 1000);
    assert.equal(failRes.body.data.promotionHistory[0].action, 'repeated');

    // Verify skipped student unchanged
    const noRes = await api('GET', `/api/students/${stuNoResult._id}`, null, schoolA.token);
    assert.equal(noRes.body.data.session, '2026');
    assert.equal(noRes.body.data.class, 'Five');
    assert.equal(noRes.body.data.promotionHistory.length, 0);

    // Verify Session Fee (2027) created for promoted & repeated students
    const fees = await Fee.find({
      school_id: schoolA.schoolId,
      description: 'Session Fee (2027)',
    }).lean();
    assert.equal(fees.length, 3);
  });

  it('graduates terminal class students with graduated status', async () => {
    const res = await api(
      'POST',
      '/api/promotions/execute',
      {
        fromSession: '2026',
        fromClass: 'Ten',
        targetSession: '2027',
        basis: 'manual',
        items: [{ studentId: stuGrad._id, action: 'graduated', note: 'SSC Passed' }],
      },
      schoolA.token
    );
    assert.equal(res.status, 201);
    assert.equal(res.body.data.summary.graduated, 1);

    const gradRes = await api('GET', `/api/students/${stuGrad._id}`, null, schoolA.token);
    assert.equal(gradRes.body.data.status, 'graduated');
    assert.equal(gradRes.body.data.class, 'Ten');
    assert.equal(gradRes.body.data.promotionHistory[0].action, 'graduated');

    // Graduated filter works in GET /api/students
    const listGrad = await api('GET', '/api/students?status=graduated', null, schoolA.token);
    assert.equal(listGrad.status, 200);
    assert.equal(listGrad.body.data.length, 1);
    assert.equal(listGrad.body.data[0]._id, stuGrad._id);
  });

  it('enforces tenant isolation and rolls back a promotion batch cleanly', async () => {
    // School B cannot see School A history or undo School A batch
    const otherHist = await api('GET', '/api/promotions/history', null, schoolB.token);
    assert.equal(otherHist.status, 200);
    assert.equal(otherHist.body.data.length, 0);

    const otherUndo = await api(
      'POST',
      `/api/promotions/undo/${executedBatchId}`,
      {},
      schoolB.token
    );
    assert.equal(otherUndo.status, 404);

    // Undo School A's Class Five batch
    const undo = await api(
      'POST',
      `/api/promotions/undo/${executedBatchId}`,
      {},
      schoolA.token
    );
    assert.equal(undo.status, 200);
    assert.equal(undo.body.data.restoredCount, 3);
    assert.equal(undo.body.data.deletedFeesCount, 3);

    const topAfterUndo = await api('GET', `/api/students/${stuTop._id}`, null, schoolA.token);
    assert.equal(topAfterUndo.body.data.session, '2026');
    assert.equal(topAfterUndo.body.data.class, 'Five');
    assert.equal(topAfterUndo.body.data.rollNo, '10');
    assert.equal(topAfterUndo.body.data.monthlyFee, 1000);
    assert.equal(topAfterUndo.body.data.promotionHistory.length, 0);

    const histAfterUndo = await api(
      'GET',
      `/api/promotions/history/${executedBatchId}`,
      null,
      schoolA.token
    );
    assert.equal(histAfterUndo.status, 200);
    assert.equal(histAfterUndo.body.data.status, 'rolled_back');
  });
});
