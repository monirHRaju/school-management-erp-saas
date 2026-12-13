'use strict';

const express = require('express');
const mongoose = require('mongoose');
const Student = require('../models/Student');
const AcademicClass = require('../models/AcademicClass');
const Exam = require('../models/Exam');
const Fee = require('../models/Fee');
const PromotionBatch = require('../models/PromotionBatch');
const authMiddleware = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');
const { requireActiveTenant, hasFeature } = require('../middleware/planGate');
const { computeExamWiseResults, computeAnnualResults } = require('../utils/resultReport');

const router = express.Router();

router.use(authMiddleware);
router.use(requireActiveTenant());
router.use(requireRole('admin', 'staff'));

const MAX_BATCH_ITEMS = 500;
const VALID_BASES = ['annual', 'exam', 'manual'];
const VALID_ACTIONS = ['promote', 'repeat', 'graduated', 'skip'];
const ACTION_TO_HISTORY = {
  promote: 'promoted',
  repeat: 'repeated',
  graduated: 'graduated',
};

function parseRollNum(roll) {
  const n = Number(roll);
  return Number.isFinite(n) ? n : Number.MAX_SAFE_INTEGER;
}

function compareRollThenName(a, b) {
  const ra = parseRollNum(a.rollNo);
  const rb = parseRollNum(b.rollNo);
  if (ra !== rb) return ra - rb;
  const sa = String(a.rollNo || '');
  const sb = String(b.rollNo || '');
  if (sa !== sb) return sa.localeCompare(sb);
  return String(a.name || '').localeCompare(String(b.name || ''));
}

function buildSessionFeeDescription(targetSession) {
  return `Session Fee (${targetSession})`;
}

// GET /api/promotions/preview?fromSession=&fromClass=&fromSection=&targetSession=&basis=&examId=
router.get('/preview', async (req, res) => {
  try {
    const schoolId = new mongoose.Types.ObjectId(req.schoolId);
    const fromSession = String(req.query.fromSession || '').trim();
    const fromClass = String(req.query.fromClass || '').trim();
    const fromSection = String(req.query.fromSection || '').trim();
    const targetSession = String(req.query.targetSession || '').trim();
    const requestedBasis = req.query.basis ? String(req.query.basis).trim() : '';
    const examId = req.query.examId ? String(req.query.examId).trim() : '';

    if (!fromSession || !fromClass) {
      return res.status(400).json({
        success: false,
        error: 'fromSession and fromClass are required',
      });
    }

    const examsAndResultsEnabled = await hasFeature(req.schoolId, 'examsAndResults');
    const basis = requestedBasis || (examsAndResultsEnabled ? 'annual' : 'manual');

    if (!VALID_BASES.includes(basis)) {
      return res.status(400).json({
        success: false,
        error: `basis must be one of ${VALID_BASES.join(', ')}`,
      });
    }

    if ((basis === 'annual' || basis === 'exam') && !examsAndResultsEnabled) {
      return res.status(403).json({
        success: false,
        code: 'PLAN_FEATURE_REQUIRED',
        feature: 'examsAndResults',
        error: 'Exams & Results is not enabled on your current plan. Use manual mode or upgrade.',
      });
    }

    let examDoc = null;
    if (basis === 'exam') {
      if (!examId || !mongoose.isValidObjectId(examId)) {
        return res.status(400).json({ success: false, error: 'Valid examId is required for exam basis' });
      }
      examDoc = await Exam.findOne({ _id: examId, school_id: schoolId }).lean();
      if (!examDoc) {
        return res.status(404).json({ success: false, error: 'Exam not found' });
      }
    }

    const studentFilter = {
      school_id: schoolId,
      session: fromSession,
      class: fromClass,
      status: 'active',
    };
    if (fromSection) studentFilter.section = fromSection;

    const [classes, students] = await Promise.all([
      AcademicClass.find({ school_id: schoolId, status: 'active' })
        .sort({ order: 1, name: 1 })
        .lean(),
      Student.find(studentFilter)
        .collation({ locale: 'en', numericOrdering: true })
        .sort({ rollNo: 1, name: 1 })
        .lean(),
    ]);

    const fromClassDoc = classes.find((c) => c.name === fromClass) || null;
    const defaultNextClass = fromClassDoc?.nextClass || '';

    let resultRows = [];
    if (basis === 'annual') {
      const annual = await computeAnnualResults({
        schoolId,
        session: fromSession,
        cls: fromClass,
        section: fromSection || undefined,
      });
      resultRows = annual.rows;
    } else if (basis === 'exam') {
      const examWise = await computeExamWiseResults({
        schoolId,
        session: fromSession,
        cls: fromClass,
        section: fromSection || undefined,
        examId: examDoc._id,
      });
      resultRows = examWise.rows;
    }

    const resultByStudentId = new Map();
    for (const r of resultRows) {
      const sid = r.student?._id?.toString();
      if (sid) resultByStudentId.set(sid, r);
    }

    // Build merit order rolls for passed students and repeating students
    const passedStudents = [];
    const failedStudents = [];
    for (const s of students) {
      const resRow = resultByStudentId.get(s._id.toString());
      if (resRow?.result === 'PASS') passedStudents.push({ student: s, resRow });
      else if (resRow?.result === 'FAIL') failedStudents.push({ student: s, resRow });
    }

    passedStudents.sort((a, b) => {
      if (a.resRow.rank !== b.resRow.rank) return a.resRow.rank - b.resRow.rank;
      return compareRollThenName(a.student, b.student);
    });
    failedStudents.sort((a, b) => {
      if (a.resRow.rank !== b.resRow.rank) return a.resRow.rank - b.resRow.rank;
      return compareRollThenName(a.student, b.student);
    });

    const meritRollMap = new Map();
    passedStudents.forEach((entry, idx) => {
      meritRollMap.set(entry.student._id.toString(), String(idx + 1));
    });
    failedStudents.forEach((entry, idx) => {
      meritRollMap.set(entry.student._id.toString(), String(idx + 1));
    });

    let passedCount = 0;
    let failedCount = 0;
    let noResultCount = 0;

    const previewItems = students.map((s, idx) => {
      const sid = s._id.toString();
      const resRow = resultByStudentId.get(sid) || null;
      const resultStatus = resRow ? resRow.result : 'NO_RESULT';

      if (resultStatus === 'PASS') passedCount += 1;
      else if (resultStatus === 'FAIL') failedCount += 1;
      else noResultCount += 1;

      let suggestedAction = 'skip';
      let suggestedTargetClass = '';
      if (basis === 'manual') {
        suggestedAction = defaultNextClass ? 'promote' : 'graduated';
        suggestedTargetClass = defaultNextClass;
      } else if (resultStatus === 'PASS') {
        suggestedAction = defaultNextClass ? 'promote' : 'graduated';
        suggestedTargetClass = defaultNextClass;
      } else if (resultStatus === 'FAIL') {
        suggestedAction = 'repeat';
        suggestedTargetClass = fromClass;
      }

      const meritRollNo = meritRollMap.get(sid) || null;
      const sequentialRollNo = String(idx + 1);
      const suggestedRollNo =
        basis === 'manual'
          ? s.rollNo || sequentialRollNo
          : meritRollNo || s.rollNo || sequentialRollNo;

      const alreadyPromotedToTarget = Boolean(
        targetSession &&
          (s.session === targetSession ||
            (Array.isArray(s.promotionHistory) &&
              s.promotionHistory.some(
                (h) => h.fromSession === fromSession && h.toSession === targetSession
              )))
      );

      return {
        studentId: sid,
        studentCode: s.studentId || '',
        name: s.name,
        nameBn: s.nameBn || '',
        photoUrl: s.photoUrl || '',
        currentSession: s.session || '',
        currentClass: s.class || '',
        currentSection: s.section || '',
        currentShift: s.shift || '',
        currentGroup: s.group || '',
        currentRollNo: s.rollNo || '',
        currentMonthlyFee: s.monthlyFee ?? null,
        examSummary: resRow
          ? {
              total: resRow.total,
              gpa: resRow.gpa,
              hasFail: resRow.hasFail,
              result: resRow.result,
              rank: resRow.rank,
            }
          : null,
        suggestedAction,
        suggestedTargetClass,
        suggestedRollNo,
        meritRollNo,
        sequentialRollNo,
        alreadyPromotedToTarget,
      };
    });

    res.json({
      success: true,
      data: {
        meta: {
          fromSession,
          fromClass,
          fromSection,
          targetSession,
          basis,
          examId: examDoc?._id?.toString() || null,
          examName: examDoc?.name || '',
          examsAndResultsEnabled,
          defaultNextClass,
          classes,
          summary: {
            total: students.length,
            passed: passedCount,
            failed: failedCount,
            noResult: noResultCount,
          },
        },
        items: previewItems,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/promotions/execute
router.post('/execute', async (req, res) => {
  try {
    const schoolId = new mongoose.Types.ObjectId(req.schoolId);
    const {
      fromSession,
      fromClass,
      fromSection = '',
      targetSession,
      basis = 'manual',
      examId,
      feeOptions = {},
      items,
    } = req.body || {};

    const cleanFromSession = String(fromSession || '').trim();
    const cleanFromClass = String(fromClass || '').trim();
    const cleanFromSection = String(fromSection || '').trim();
    const cleanTargetSession = String(targetSession || '').trim();

    if (!cleanFromSession || !cleanFromClass || !cleanTargetSession) {
      return res.status(400).json({
        success: false,
        error: 'fromSession, fromClass, and targetSession are required',
      });
    }
    if (!VALID_BASES.includes(basis)) {
      return res.status(400).json({
        success: false,
        error: `basis must be one of ${VALID_BASES.join(', ')}`,
      });
    }
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, error: 'items[] must be a non-empty array' });
    }
    if (items.length > MAX_BATCH_ITEMS) {
      return res.status(400).json({
        success: false,
        error: `Maximum ${MAX_BATCH_ITEMS} students can be processed per batch`,
      });
    }

    let examDoc = null;
    if (basis === 'exam' && examId) {
      if (!mongoose.isValidObjectId(examId)) {
        return res.status(400).json({ success: false, error: 'Invalid examId' });
      }
      examDoc = await Exam.findOne({ _id: examId, school_id: schoolId }).lean();
      if (!examDoc) {
        return res.status(404).json({ success: false, error: 'Exam not found' });
      }
    }

    const seenIds = new Set();
    const activeItemObjectIds = [];
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (!item || !mongoose.isValidObjectId(item.studentId)) {
        return res.status(400).json({ success: false, error: `Invalid studentId at row ${i + 1}` });
      }
      const sid = String(item.studentId);
      if (seenIds.has(sid)) {
        return res.status(400).json({ success: false, error: `Duplicate studentId ${sid} in batch` });
      }
      seenIds.add(sid);

      if (!VALID_ACTIONS.includes(item.action)) {
        return res.status(400).json({
          success: false,
          error: `Invalid action '${item.action}' at row ${i + 1}`,
        });
      }
      if (item.action === 'promote' && !String(item.targetClass || '').trim()) {
        return res.status(400).json({
          success: false,
          error: `targetClass is required for promote action at row ${i + 1}`,
        });
      }
      if (item.action !== 'skip') {
        activeItemObjectIds.push(new mongoose.Types.ObjectId(sid));
      }
    }

    if (activeItemObjectIds.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'At least one student must have an action other than skip',
      });
    }

    const [students, classDocs] = await Promise.all([
      Student.find({ _id: { $in: activeItemObjectIds }, school_id: schoolId }).lean(),
      AcademicClass.find({ school_id: schoolId, status: 'active' }).lean(),
    ]);

    if (students.length !== activeItemObjectIds.length) {
      return res.status(404).json({
        success: false,
        error: 'One or more students were not found in this school',
      });
    }

    const studentMap = new Map(students.map((s) => [s._id.toString(), s]));
    const classMap = new Map(classDocs.map((c) => [c.name, c]));

    const updateMonthlyFee = Boolean(feeOptions.updateMonthlyFee);
    const generateSessionFee = Boolean(feeOptions.generateSessionFee);
    const sessionFeeDescription = buildSessionFeeDescription(cleanTargetSession);

    let existingSessionFeeStudentIds = new Set();
    if (generateSessionFee) {
      const existingFees = await Fee.find(
        {
          school_id: schoolId,
          student_id: { $in: activeItemObjectIds },
          category: 'other',
          description: sessionFeeDescription,
        },
        { student_id: 1 }
      ).lean();
      existingSessionFeeStudentIds = new Set(existingFees.map((f) => f.student_id.toString()));
    }

    const batchDocId = new mongoose.Types.ObjectId();
    const batchIdStr = batchDocId.toString();
    const now = new Date();
    const examBasisTag = basis === 'exam' && examDoc ? `exam:${examDoc._id.toString()}` : basis;

    const studentBulkOps = [];
    const feeDocsToInsert = [];
    const batchItems = [];
    const summary = {
      promoted: 0,
      repeated: 0,
      graduated: 0,
      skipped: 0,
      feesCreated: 0,
    };

    for (const item of items) {
      if (item.action === 'skip') {
        summary.skipped += 1;
        continue;
      }

      const sid = String(item.studentId);
      const stu = studentMap.get(sid);
      if (stu.status !== 'active') {
        return res.status(400).json({
          success: false,
          error: `Student '${stu.name}' has status '${stu.status}' and cannot be promoted`,
        });
      }

      const previousState = {
        session: stu.session || '',
        class: stu.class || '',
        section: stu.section || '',
        shift: stu.shift || '',
        group: stu.group || '',
        rollNo: stu.rollNo || '',
        monthlyFee: stu.monthlyFee,
        status: stu.status || 'active',
        statusChangedAt: stu.statusChangedAt,
        statusReason: stu.statusReason,
      };

      const historyAction = ACTION_TO_HISTORY[item.action];
      let nextState;
      const generatedFeeIds = [];

      if (item.action === 'graduated') {
        const reason =
          String(item.note || '').trim() ||
          `Graduated from ${stu.class || cleanFromClass} (${stu.session || cleanFromSession})`;
        nextState = {
          session: stu.session || cleanFromSession,
          class: stu.class || cleanFromClass,
          section: stu.section || '',
          shift: stu.shift || '',
          group: stu.group || '',
          rollNo: stu.rollNo || '',
          monthlyFee: stu.monthlyFee,
          status: 'graduated',
          statusChangedAt: now,
          statusReason: reason,
        };
        summary.graduated += 1;
      } else {
        const targetClass =
          item.action === 'promote'
            ? String(item.targetClass).trim()
            : String(item.targetClass || stu.class || cleanFromClass).trim();
        const targetSection =
          item.targetSection !== undefined ? String(item.targetSection).trim() : (stu.section || '');
        const targetShift =
          item.targetShift !== undefined ? String(item.targetShift).trim() : (stu.shift || '');
        const targetGroup =
          item.targetGroup !== undefined ? String(item.targetGroup).trim() : (stu.group || '');
        const targetRollNo =
          item.targetRollNo !== undefined ? String(item.targetRollNo).trim() : (stu.rollNo || '');

        const targetClassDoc = classMap.get(targetClass);
        let nextMonthlyFee = stu.monthlyFee;
        if (updateMonthlyFee && targetClassDoc && typeof targetClassDoc.tuitionFee === 'number' && targetClassDoc.tuitionFee > 0) {
          nextMonthlyFee = targetClassDoc.tuitionFee;
        }

        nextState = {
          session: cleanTargetSession,
          class: targetClass,
          section: targetSection,
          shift: targetShift,
          group: targetGroup,
          rollNo: targetRollNo,
          monthlyFee: nextMonthlyFee,
          status: 'active',
        };

        if (item.action === 'promote') summary.promoted += 1;
        else summary.repeated += 1;

        if (
          generateSessionFee &&
          targetClassDoc &&
          typeof targetClassDoc.sessionFee === 'number' &&
          targetClassDoc.sessionFee > 0 &&
          !existingSessionFeeStudentIds.has(sid)
        ) {
          const feeId = new mongoose.Types.ObjectId();
          const amount = targetClassDoc.sessionFee;
          feeDocsToInsert.push({
            _id: feeId,
            school_id: schoolId,
            student_id: stu._id,
            category: 'other',
            month: '',
            description: sessionFeeDescription,
            total_fee: amount,
            paid_amount: 0,
            discount_amount: 0,
            due_amount: amount,
            status: 'unpaid',
          });
          generatedFeeIds.push(feeId);
          existingSessionFeeStudentIds.add(sid);
          summary.feesCreated += 1;
        }
      }

      const historyEntry = {
        batchId: batchIdStr,
        fromSession: previousState.session,
        fromClass: previousState.class,
        fromSection: previousState.section,
        fromShift: previousState.shift,
        fromGroup: previousState.group,
        fromRollNo: previousState.rollNo,
        toSession: item.action === 'graduated' ? cleanTargetSession : nextState.session,
        toClass: item.action === 'graduated' ? '' : nextState.class,
        toSection: item.action === 'graduated' ? '' : nextState.section,
        toShift: item.action === 'graduated' ? '' : nextState.shift,
        toGroup: item.action === 'graduated' ? '' : nextState.group,
        toRollNo: item.action === 'graduated' ? '' : nextState.rollNo,
        action: historyAction,
        examBasis: examBasisTag,
        totalMark: item.totalMark != null && !isNaN(Number(item.totalMark)) ? Number(item.totalMark) : undefined,
        gpa: item.gpa != null ? String(item.gpa) : undefined,
        rank: item.rank != null && !isNaN(Number(item.rank)) ? Number(item.rank) : undefined,
        result: item.result ? String(item.result) : undefined,
        note: item.note ? String(item.note).trim() : '',
        promotedBy: req.user._id,
        promotedAt: now,
      };

      const setFields = {
        session: nextState.session,
        class: nextState.class,
        section: nextState.section,
        shift: nextState.shift,
        group: nextState.group,
        rollNo: nextState.rollNo,
        status: nextState.status,
      };
      if (nextState.monthlyFee !== undefined) setFields.monthlyFee = nextState.monthlyFee;
      if (nextState.statusChangedAt !== undefined) setFields.statusChangedAt = nextState.statusChangedAt;
      if (nextState.statusReason !== undefined) setFields.statusReason = nextState.statusReason;

      studentBulkOps.push({
        updateOne: {
          filter: { _id: stu._id, school_id: schoolId },
          update: {
            $set: setFields,
            $push: { promotionHistory: historyEntry },
          },
        },
      });

      batchItems.push({
        student_id: stu._id,
        studentName: stu.name,
        action: historyAction,
        previousState,
        nextState,
        generatedFeeIds,
      });
    }

    if (studentBulkOps.length > 0) {
      await Student.bulkWrite(studentBulkOps);
    }
    if (feeDocsToInsert.length > 0) {
      await Fee.insertMany(feeDocsToInsert, { ordered: false });
    }

    const batch = await PromotionBatch.create({
      _id: batchDocId,
      school_id: schoolId,
      fromSession: cleanFromSession,
      fromClass: cleanFromClass,
      fromSection: cleanFromSection,
      targetSession: cleanTargetSession,
      basis,
      exam_id: examDoc?._id || null,
      examName: examDoc?.name || '',
      feeOptions: { updateMonthlyFee, generateSessionFee },
      summary,
      status: 'completed',
      items: batchItems,
      createdBy: req.user._id,
    });

    res.status(201).json({
      success: true,
      data: {
        batchId: batch._id,
        summary,
        batch,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/promotions/history
router.get('/history', async (req, res) => {
  try {
    const schoolId = new mongoose.Types.ObjectId(req.schoolId);
    const batches = await PromotionBatch.find({ school_id: schoolId })
      .select('-items')
      .sort({ createdAt: -1 })
      .limit(50)
      .populate('createdBy', 'name email')
      .populate('rolledBackBy', 'name email')
      .lean();
    res.json({ success: true, data: batches });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/promotions/history/:batchId
router.get('/history/:batchId', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.batchId)) {
      return res.status(400).json({ success: false, error: 'Invalid batchId' });
    }
    const batch = await PromotionBatch.findOne({
      _id: req.params.batchId,
      school_id: new mongoose.Types.ObjectId(req.schoolId),
    })
      .populate('createdBy', 'name email')
      .populate('rolledBackBy', 'name email')
      .lean();
    if (!batch) {
      return res.status(404).json({ success: false, error: 'Promotion batch not found' });
    }
    res.json({ success: true, data: batch });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/promotions/undo/:batchId — admin-only rollback
router.post('/undo/:batchId', requireRole('admin'), async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.batchId)) {
      return res.status(400).json({ success: false, error: 'Invalid batchId' });
    }
    const schoolId = new mongoose.Types.ObjectId(req.schoolId);
    const batch = await PromotionBatch.findOne({ _id: req.params.batchId, school_id: schoolId });
    if (!batch) {
      return res.status(404).json({ success: false, error: 'Promotion batch not found' });
    }
    if (batch.status === 'rolled_back') {
      return res.status(400).json({ success: false, error: 'This promotion batch has already been rolled back' });
    }

    const allFeeIds = batch.items.flatMap((it) => it.generatedFeeIds || []);
    if (allFeeIds.length > 0) {
      const paidFeeCount = await Fee.countDocuments({
        _id: { $in: allFeeIds },
        school_id: schoolId,
        $or: [{ paid_amount: { $gt: 0 } }, { discount_amount: { $gt: 0 } }],
      });
      if (paidFeeCount > 0) {
        return res.status(409).json({
          success: false,
          error: `Cannot undo promotion batch because ${paidFeeCount} generated session fee(s) already have recorded payments or discounts.`,
        });
      }
    }

    const batchIdStr = batch._id.toString();
    const restoreOps = batch.items.map((it) => {
      const prev = it.previousState;
      const setFields = {
        session: prev.session || '',
        class: prev.class || '',
        section: prev.section || '',
        shift: prev.shift || '',
        group: prev.group || '',
        rollNo: prev.rollNo || '',
        status: prev.status || 'active',
      };
      const unsetFields = {};
      if (prev.monthlyFee !== undefined && prev.monthlyFee !== null) setFields.monthlyFee = prev.monthlyFee;
      else unsetFields.monthlyFee = '';
      if (prev.statusChangedAt) setFields.statusChangedAt = prev.statusChangedAt;
      else unsetFields.statusChangedAt = '';
      if (prev.statusReason !== undefined) setFields.statusReason = prev.statusReason;
      else unsetFields.statusReason = '';

      const update = {
        $set: setFields,
        $pull: { promotionHistory: { batchId: batchIdStr } },
      };
      if (Object.keys(unsetFields).length > 0) update.$unset = unsetFields;

      return {
        updateOne: {
          filter: { _id: it.student_id, school_id: schoolId },
          update,
        },
      };
    });

    if (restoreOps.length > 0) {
      await Student.bulkWrite(restoreOps);
    }

    let deletedFeesCount = 0;
    if (allFeeIds.length > 0) {
      const feeDel = await Fee.deleteMany({
        _id: { $in: allFeeIds },
        school_id: schoolId,
        paid_amount: 0,
        discount_amount: 0,
      });
      deletedFeesCount = feeDel.deletedCount || 0;
    }

    batch.status = 'rolled_back';
    batch.rolledBackAt = new Date();
    batch.rolledBackBy = req.user._id;
    await batch.save();

    res.json({
      success: true,
      data: {
        batchId: batch._id,
        restoredCount: restoreOps.length,
        deletedFeesCount,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
