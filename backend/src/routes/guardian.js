'use strict';

const express = require('express');
const mongoose = require('mongoose');
const authMiddleware = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');
const { requireActiveTenant, requireFeature } = require('../middleware/planGate');
const Student = require('../models/Student');
const Fee = require('../models/Fee');
const FeePaymentRequest = require('../models/FeePaymentRequest');
const Attendance = require('../models/Attendance');
const LeaveRequest = require('../models/LeaveRequest');
const ClassRoutine = require('../models/ClassRoutine');
const { WEEKDAYS } = ClassRoutine;
const Notice = require('../models/Notice');
const SchoolNotice = require('../models/SchoolNotice');
const Homework = require('../models/Homework');
const HomeworkCompletion = require('../models/HomeworkCompletion');
const Holiday = require('../models/Holiday');
const AcademicConfig = require('../models/AcademicConfig');
const AcademicSubject = require('../models/AcademicSubject');
const Exam = require('../models/Exam');
const ExamResult = require('../models/ExamResult');
const User = require('../models/User');
const FeePayment = require('../models/FeePayment');
const School = require('../models/School');
const bcrypt = require('bcryptjs');
const { computeExamWiseResults } = require('../utils/resultReport');

const router = express.Router();
router.use(authMiddleware);
router.use(requireActiveTenant());
router.use(requireRole('guardian'));
router.use(requireFeature('guardianAccess'));

// Helper: verify student belongs to this guardian
function ownsStudent(req, studentId) {
  const ids = (req.user.student_ids || []).map((id) => id.toString());
  return ids.includes(studentId.toString());
}

// Helper: summarize attendance records matching attendance.js (present + late count as present)
function summarizeAttendance(records) {
  const totalDays = records.length;
  const present = records.filter((r) => r.status === 'present').length;
  const late = records.filter((r) => r.status === 'late').length;
  const absent = records.filter((r) => r.status === 'absent').length;
  const leave = records.filter((r) => r.status === 'leave').length;
  const percentage = totalDays ? Math.round(((present + late) / totalDays) * 100) : 0;
  return { totalDays, present, late, absent, leave, percentage };
}

// Helper: build SchoolNotice visibility filter for guardian
async function buildGuardianNoticeFilter(req, schoolObjectId, linkedStudents = null) {
  const orConditions = [
    { target_type: 'all' },
    { target_type: 'role', target_roles: 'guardian' },
    { target_type: 'users', target_users: req.user._id },
  ];
  if (req.user.student_ids?.length) {
    orConditions.push({
      target_type: 'students',
      target_students: { $in: req.user.student_ids },
    });
    const students =
      linkedStudents ||
      (await Student.find({ _id: { $in: req.user.student_ids }, school_id: schoolObjectId })
        .select('class section')
        .lean());
    for (const s of students) {
      if (!s.class) continue;
      const secConds = [{ target_section: '' }];
      if (s.section) secConds.push({ target_section: s.section });
      orConditions.push({
        target_type: 'class',
        target_class: s.class,
        $or: secConds,
      });
    }
  }
  return { school_id: schoolObjectId, $or: orConditions };
}

// Helper: build Homework filter for a student
function buildStudentHomeworkFilter(schoolObjectId, student) {
  const parts = [{ class: student.class }];
  if (student.section) {
    parts.push({ $or: [{ section: '' }, { section: student.section }] });
  }
  if (student.group) {
    parts.push({ $or: [{ group: '' }, { group: student.group }] });
  }
  return {
    school_id: schoolObjectId,
    status: 'active',
    ...(parts.length === 1 ? parts[0] : { $and: parts }),
  };
}

// Helper: check guardian results permission
function requireResultsAccess(req, res) {
  if (!req.entitlements?.features?.examsAndResults) {
    res.status(403).json({
      success: false,
      code: 'PLAN_FEATURE_REQUIRED',
      feature: 'examsAndResults',
      error: 'Exams & results are not available on your school’s current subscription plan.',
    });
    return false;
  }
  if (!req.entitlements?.effectiveSettings?.guardianShowResults) {
    res.status(403).json({
      success: false,
      code: 'SETTING_DISABLED',
      setting: 'guardianShowResults',
      error: 'Exam results are hidden for guardians by your school settings.',
    });
    return false;
  }
  return true;
}

// ── GET /api/guardian/overview — consolidated dashboard summary ────────────────
router.get('/overview', async (req, res) => {
  try {
    const schoolObjectId = new mongoose.Types.ObjectId(req.schoolId);
    const studentIds = (req.user.student_ids || []).map((id) => new mongoose.Types.ObjectId(id));

    const features = req.entitlements?.features || {};
    const settings = req.entitlements?.effectiveSettings || {};
    const showFees = Boolean(settings.guardianShowFees);
    const showAttendance = Boolean(settings.guardianShowAttendance);
    const showHomework = Boolean(features.homeworkModule && settings.guardianShowHomework);
    const showResults = Boolean(features.examsAndResults && settings.guardianShowResults);
    const showNotices = Boolean(features.schoolNotices);

    const now = new Date();
    const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const monthEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0, 23, 59, 59, 999));

    const students = studentIds.length > 0
      ? await Student.find({ _id: { $in: studentIds }, school_id: schoolObjectId })
          .select('_id studentId name nameBn class section shift group session rollNo photoUrl status')
          .lean()
      : [];

    const noticeFilter = showNotices
      ? await buildGuardianNoticeFilter(req, schoolObjectId, students)
      : null;

    const [unreadNoticesCount, upcomingHolidays] = await Promise.all([
      showNotices && noticeFilter
        ? SchoolNotice.countDocuments({
            ...noticeFilter,
            read_by: { $ne: req.user._id },
          })
        : Promise.resolve(0),
      Holiday.find({
        school_id: schoolObjectId,
        date: { $gte: todayUtc },
      })
        .sort({ date: 1 })
        .limit(5)
        .lean(),
    ]);

    const todayEndUtc = new Date(todayUtc.getTime() + 24 * 60 * 60 * 1000 - 1);

    let totalDue = 0;
    let unpaidFeesCount = 0;
    let activeHomeworkCount = 0;
    let dueTodayHomeworkCount = 0;
    let overdueHomeworkCount = 0;

    const childrenSummaries = await Promise.all(
      students.map(async (student) => {
        const [fees, monthAtt, homeworks, latestExamRes] = await Promise.all([
          showFees
            ? Fee.find({ school_id: schoolObjectId, student_id: student._id, status: { $ne: 'paid' } })
                .select('due_amount status')
                .lean()
            : Promise.resolve([]),
          showAttendance
            ? Attendance.find({
                school_id: schoolObjectId,
                student_id: student._id,
                date: { $gte: monthStart, $lte: monthEnd },
              })
                .select('date status')
                .lean()
            : Promise.resolve([]),
          showHomework
            ? Homework.find(buildStudentHomeworkFilter(schoolObjectId, student))
                .select('due_date')
                .lean()
            : Promise.resolve([]),
          showResults
            ? ExamResult.find({ school_id: schoolObjectId, student_id: student._id })
                .populate('exam_id', 'name term examDate')
                .sort({ createdAt: -1 })
                .lean()
            : Promise.resolve([]),
        ]);

        const childDue = fees.reduce((sum, f) => sum + Number(f.due_amount || 0), 0);
        totalDue += childDue;
        unpaidFeesCount += fees.length;

        let todayAttendance = null;
        let monthAttendance = null;
        if (showAttendance) {
          const todayRec = monthAtt.find((r) => {
            const d = new Date(r.date);
            return d >= todayUtc && d <= todayEndUtc;
          });
          todayAttendance = todayRec ? todayRec.status : null;
          monthAttendance = summarizeAttendance(monthAtt);
        }

        let hwSummary = null;
        if (showHomework) {
          const hwIds = homeworks.map((h) => h._id);
          const completedDocs = hwIds.length > 0
            ? await HomeworkCompletion.find({
                school_id: schoolObjectId,
                student_id: student._id,
                homework_id: { $in: hwIds },
              })
                .select('homework_id')
                .lean()
            : [];
          const completedSet = new Set(completedDocs.map((c) => String(c.homework_id)));
          const pendingHws = homeworks.filter((h) => !completedSet.has(String(h._id)));

          const dueToday = pendingHws.filter((h) => {
            const d = new Date(h.due_date);
            return d >= todayUtc && d <= todayEndUtc;
          }).length;
          const overdue = pendingHws.filter((h) => new Date(h.due_date) < todayUtc).length;
          const upcoming = pendingHws.length - overdue;
          activeHomeworkCount += upcoming;
          dueTodayHomeworkCount += dueToday;
          overdueHomeworkCount += overdue;
          hwSummary = {
            activeCount: upcoming,
            dueTodayCount: dueToday,
            overdueCount: overdue,
            completedCount: completedSet.size,
          };
        }

        let latestResult = null;
        if (showResults && latestExamRes.length > 0) {
          // Group by exam_id and pick most recent exam
          const examGroups = new Map();
          for (const r of latestExamRes) {
            const exId = r.exam_id?._id ? String(r.exam_id._id) : String(r.exam_id || '');
            if (!exId) continue;
            if (!examGroups.has(exId)) {
              examGroups.set(exId, {
                examId: exId,
                examName: r.exam_id?.name || 'Exam',
                term: r.exam_id?.term || '',
                examDate: r.exam_id?.examDate || null,
                totalMark: 0,
                totalGpa: 0,
                subjectsCount: 0,
                isFail: false,
              });
            }
            const g = examGroups.get(exId);
            g.totalMark += Number(r.totalMark || 0);
            g.totalGpa += Number(r.gradePoint || 0);
            g.subjectsCount += 1;
            if (r.isFail) g.isFail = true;
          }
          const first = Array.from(examGroups.values())[0];
          if (first) {
            latestResult = {
              examId: first.examId,
              examName: first.examName,
              term: first.term,
              examDate: first.examDate,
              totalMark: first.totalMark,
              subjectsCount: first.subjectsCount,
              isFail: first.isFail,
              gpa: first.isFail || first.subjectsCount === 0
                ? '0.00'
                : (first.totalGpa / first.subjectsCount).toFixed(2),
            };
          }
        }

        return {
          ...student,
          todayAttendance,
          monthAttendance,
          fees: showFees ? { totalDue: childDue, unpaidCount: fees.length } : null,
          homework: hwSummary,
          latestResult,
        };
      })
    );

    res.json({
      success: true,
      data: {
        children: childrenSummaries,
        totals: {
          childrenCount: students.length,
          totalDue: showFees ? totalDue : null,
          unpaidFeesCount: showFees ? unpaidFeesCount : null,
          unreadNoticesCount,
          activeHomeworkCount: showHomework ? activeHomeworkCount : null,
          dueTodayHomeworkCount: showHomework ? dueTodayHomeworkCount : null,
          overdueHomeworkCount: showHomework ? overdueHomeworkCount : null,
        },
        upcomingHolidays,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── GET /api/guardian/children ─────────────────────────────────────────────────
router.get('/children', async (req, res) => {
  try {
    const studentIds = req.user.student_ids || [];
    if (studentIds.length === 0) return res.json({ success: true, data: [] });

    const students = await Student.find({
      _id: { $in: studentIds },
      school_id: new mongoose.Types.ObjectId(req.schoolId),
    }).lean();

    res.json({ success: true, data: students });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── GET /api/guardian/children/:studentId ──────────────────────────────────────
router.get('/children/:studentId', async (req, res) => {
  try {
    const { studentId } = req.params;
    if (!mongoose.isValidObjectId(studentId) || !ownsStudent(req, studentId)) {
      return res.status(403).json({ success: false, error: 'Forbidden' });
    }

    const student = await Student.findOne({
      _id: studentId,
      school_id: new mongoose.Types.ObjectId(req.schoolId),
    }).lean();

    if (!student) return res.status(404).json({ success: false, error: 'Student not found' });
    res.json({ success: true, data: student });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── GET /api/guardian/children/:studentId/fees ─────────────────────────────────
router.get('/children/:studentId/fees', async (req, res) => {
  try {
    if (!req.entitlements?.effectiveSettings?.guardianShowFees) {
      return res.status(403).json({
        success: false,
        code: 'SETTING_DISABLED',
        setting: 'guardianShowFees',
        error: 'Fee details are hidden for guardians by your school settings.',
      });
    }
    const { studentId } = req.params;
    if (!mongoose.isValidObjectId(studentId) || !ownsStudent(req, studentId)) {
      return res.status(403).json({ success: false, error: 'Forbidden' });
    }

    const { status, month } = req.query;
    const filter = {
      student_id: new mongoose.Types.ObjectId(studentId),
      school_id: new mongoose.Types.ObjectId(req.schoolId),
    };
    if (status && ['paid', 'partial', 'unpaid'].includes(status)) filter.status = status;
    if (month) filter.month = month;

    const fees = await Fee.find(filter).sort({ createdAt: -1 }).lean();
    res.json({ success: true, data: fees });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── GET /api/guardian/children/:studentId/attendance ───────────────────────────
router.get('/children/:studentId/attendance', async (req, res) => {
  try {
    if (!req.entitlements?.effectiveSettings?.guardianShowAttendance) {
      return res.status(403).json({
        success: false,
        code: 'SETTING_DISABLED',
        setting: 'guardianShowAttendance',
        error: 'Attendance details are hidden for guardians by your school settings.',
      });
    }
    const { studentId } = req.params;
    if (!mongoose.isValidObjectId(studentId) || !ownsStudent(req, studentId)) {
      return res.status(403).json({ success: false, error: 'Forbidden' });
    }

    const { month } = req.query; // YYYY-MM
    if (!month || !/^\d{4}-\d{2}$/.test(month)) {
      return res.status(400).json({ success: false, error: 'month query param required (YYYY-MM)' });
    }

    const [year, mon] = month.split('-').map(Number);
    const startDate = new Date(Date.UTC(year, mon - 1, 1));
    const endDate = new Date(Date.UTC(year, mon, 0, 23, 59, 59, 999));
    const yearStart = new Date(Date.UTC(year, 0, 1));
    const yearEnd = new Date(Date.UTC(year, 11, 31, 23, 59, 59, 999));

    const schoolObjectId = new mongoose.Types.ObjectId(req.schoolId);
    const studentObjectId = new mongoose.Types.ObjectId(studentId);

    const [records, yearRecords, holidays, academicCfg] = await Promise.all([
      Attendance.find({
        school_id: schoolObjectId,
        student_id: studentObjectId,
        date: { $gte: startDate, $lte: endDate },
      })
        .sort({ date: 1 })
        .lean(),
      Attendance.find({
        school_id: schoolObjectId,
        student_id: studentObjectId,
        date: { $gte: yearStart, $lte: yearEnd },
      })
        .select('status')
        .lean(),
      Holiday.find({
        school_id: schoolObjectId,
        date: { $gte: startDate, $lte: endDate },
      })
        .sort({ date: 1 })
        .lean(),
      AcademicConfig.findOne({ school_id: schoolObjectId })
        .select('weeklyHolidays')
        .lean(),
    ]);

    const summary = summarizeAttendance(records);
    const yearSummary = summarizeAttendance(yearRecords);
    const weeklyHolidays = Array.isArray(academicCfg?.weeklyHolidays)
      ? academicCfg.weeklyHolidays
      : ['Friday'];

    res.json({
      success: true,
      data: {
        month,
        records,
        holidays,
        weeklyHolidays,
        summary,
        yearSummary,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── GET /api/guardian/children/:studentId/exams ──────────────────────────────
router.get('/children/:studentId/exams', async (req, res) => {
  try {
    if (!requireResultsAccess(req, res)) return;
    const { studentId } = req.params;
    if (!mongoose.isValidObjectId(studentId) || !ownsStudent(req, studentId)) {
      return res.status(403).json({ success: false, error: 'Forbidden' });
    }

    const schoolObjectId = new mongoose.Types.ObjectId(req.schoolId);
    const studentObjectId = new mongoose.Types.ObjectId(studentId);
    const student = await Student.findOne({ _id: studentObjectId, school_id: schoolObjectId })
      .select('name class section session rollNo')
      .lean();
    if (!student) return res.status(404).json({ success: false, error: 'Student not found' });

    const [results, classExams] = await Promise.all([
      ExamResult.find({ school_id: schoolObjectId, student_id: studentObjectId })
        .populate('exam_id', 'name term examDate session class status')
        .sort({ createdAt: -1 })
        .lean(),
      Exam.find({
        school_id: schoolObjectId,
        status: 'active',
        $or: [{ class: '' }, { class: student.class }],
      })
        .sort({ examDate: 1, createdAt: -1 })
        .lean(),
    ]);

    const examMap = new Map();
    for (const r of results) {
      const exId = r.exam_id?._id ? String(r.exam_id._id) : String(r.exam_id || '');
      if (!exId) continue;
      if (!examMap.has(exId)) {
        examMap.set(exId, {
          examId: exId,
          examName: r.exam_id?.name || 'Exam',
          term: r.exam_id?.term || '',
          examDate: r.exam_id?.examDate || null,
          session: r.session || r.exam_id?.session || '',
          class: r.class || r.exam_id?.class || '',
          subjectsCount: 0,
          totalMark: 0,
          totalGpa: 0,
          isFail: false,
        });
      }
      const g = examMap.get(exId);
      g.subjectsCount += 1;
      g.totalMark += Number(r.totalMark || 0);
      g.totalGpa += Number(r.gradePoint || 0);
      if (r.isFail) g.isFail = true;
    }

    const examsWithResults = Array.from(examMap.values()).map((g) => ({
      examId: g.examId,
      examName: g.examName,
      term: g.term,
      examDate: g.examDate,
      session: g.session,
      class: g.class,
      subjectsCount: g.subjectsCount,
      totalMark: g.totalMark,
      gpa: g.isFail || g.subjectsCount === 0 ? '0.00' : (g.totalGpa / g.subjectsCount).toFixed(2),
      isFail: g.isFail,
      result: g.isFail ? 'FAIL' : 'PASS',
    }));

    const examIdsWithResults = new Set(examsWithResults.map((e) => e.examId));
    const upcomingExams = classExams
      .filter((ex) => !examIdsWithResults.has(String(ex._id)))
      .filter((ex) => !ex.session || !student.session || ex.session === student.session);

    res.json({
      success: true,
      data: {
        examsWithResults,
        upcomingExams,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── GET /api/guardian/children/:studentId/results ────────────────────────────
router.get('/children/:studentId/results', async (req, res) => {
  try {
    if (!requireResultsAccess(req, res)) return;
    const { studentId } = req.params;
    if (!mongoose.isValidObjectId(studentId) || !ownsStudent(req, studentId)) {
      return res.status(403).json({ success: false, error: 'Forbidden' });
    }

    const { examId, session } = req.query;
    if (examId && !mongoose.isValidObjectId(examId)) {
      return res.status(400).json({ success: false, error: 'Invalid examId' });
    }

    const schoolObjectId = new mongoose.Types.ObjectId(req.schoolId);
    const studentObjectId = new mongoose.Types.ObjectId(studentId);

    const filter = { school_id: schoolObjectId, student_id: studentObjectId };
    if (examId) filter.exam_id = new mongoose.Types.ObjectId(examId);
    if (session) filter.session = String(session);

    const [student, school, results] = await Promise.all([
      Student.findOne({ _id: studentObjectId, school_id: schoolObjectId })
        .select('name nameBn studentId class section shift group session rollNo photoUrl fatherName motherName')
        .lean(),
      School.findById(schoolObjectId).select('name nameBn address contact logoUrl').lean(),
      ExamResult.find(filter)
        .populate('exam_id', 'name term examDate session class')
        .sort({ subject: 1 })
        .lean(),
    ]);

    if (!student) return res.status(404).json({ success: false, error: 'Student not found' });

    const totalMark = results.reduce((sum, r) => sum + Number(r.totalMark || 0), 0);
    const isFail = results.some((r) => r.isFail);
    const gpa =
      isFail || results.length === 0
        ? '0.00'
        : (results.reduce((sum, r) => sum + Number(r.gradePoint || 0), 0) / results.length).toFixed(2);

    let rank = null;
    let totalParticipants = null;
    let highestMark = null;
    let examInfo = null;

    if (examId && results.length > 0) {
      const first = results[0];
      examInfo = first.exam_id || null;
      const { rows } = await computeExamWiseResults({
        schoolId: schoolObjectId,
        session: first.session || undefined,
        cls: first.class || student.class || undefined,
        examId: new mongoose.Types.ObjectId(examId),
      });
      totalParticipants = rows.length;
      highestMark = rows.length ? rows[0].highestMark : null;
      const myRow = rows.find((row) => String(row.student?._id) === String(studentId));
      if (myRow) rank = myRow.rank;
    } else if (results.length > 0) {
      examInfo = results[0].exam_id || null;
    }

    res.json({
      success: true,
      data: {
        student,
        school,
        exam: examInfo,
        subjects: results,
        summary: {
          subjectsCount: results.length,
          totalMark,
          gpa,
          isFail,
          result: results.length === 0 ? null : isFail ? 'FAIL' : 'PASS',
          rank,
          totalParticipants,
          highestMark,
        },
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── POST /api/guardian/homework/:homeworkId/toggle ────────────────────────────
router.post('/homework/:homeworkId/toggle', async (req, res) => {
  try {
    if (!req.entitlements?.features?.homeworkModule) {
      return res.status(403).json({
        success: false,
        code: 'PLAN_FEATURE_REQUIRED',
        feature: 'homeworkModule',
        error: 'Homework module is not available on your school’s current plan.',
      });
    }
    if (!req.entitlements?.effectiveSettings?.guardianShowHomework) {
      return res.status(403).json({
        success: false,
        code: 'SETTING_DISABLED',
        setting: 'guardianShowHomework',
        error: 'Homework visibility for guardians is disabled by your school.',
      });
    }

    const { homeworkId } = req.params;
    const { studentId, completed, note } = req.body || {};

    if (!mongoose.isValidObjectId(homeworkId)) {
      return res.status(400).json({ success: false, error: 'Invalid homework id' });
    }
    if (!studentId || !mongoose.isValidObjectId(studentId) || !ownsStudent(req, studentId)) {
      return res.status(403).json({ success: false, error: 'Forbidden' });
    }

    const schoolObjectId = new mongoose.Types.ObjectId(req.schoolId);
    const hwObjectId = new mongoose.Types.ObjectId(homeworkId);
    const studentObjectId = new mongoose.Types.ObjectId(studentId);

    const [hw, student] = await Promise.all([
      Homework.findOne({ _id: hwObjectId, school_id: schoolObjectId, status: 'active' }).lean(),
      Student.findOne({ _id: studentObjectId, school_id: schoolObjectId })
        .select('class section group')
        .lean(),
    ]);

    if (!hw) return res.status(404).json({ success: false, error: 'Homework not found' });
    if (!student) return res.status(404).json({ success: false, error: 'Student not found' });

    if (hw.class !== student.class) {
      return res.status(403).json({ success: false, error: 'Homework does not apply to this student' });
    }
    if (hw.section && student.section && hw.section !== student.section) {
      return res.status(403).json({ success: false, error: 'Homework does not apply to this student section' });
    }
    if (hw.group && student.group && hw.group !== student.group) {
      return res.status(403).json({ success: false, error: 'Homework does not apply to this student group' });
    }

    const existing = await HomeworkCompletion.findOne({
      school_id: schoolObjectId,
      homework_id: hwObjectId,
      student_id: studentObjectId,
    }).lean();

    const targetCompleted = typeof completed === 'boolean' ? completed : !existing;

    if (targetCompleted) {
      const doc = await HomeworkCompletion.findOneAndUpdate(
        { school_id: schoolObjectId, homework_id: hwObjectId, student_id: studentObjectId },
        {
          $set: {
            completed_by: req.user._id,
            completedAt: new Date(),
            ...(note !== undefined ? { note: String(note).trim() } : {}),
          },
        },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      ).lean();

      return res.json({
        success: true,
        data: {
          homeworkId: String(hwObjectId),
          studentId: String(studentObjectId),
          completed: true,
          completedAt: doc.completedAt,
        },
      });
    }

    await HomeworkCompletion.deleteOne({
      school_id: schoolObjectId,
      homework_id: hwObjectId,
      student_id: studentObjectId,
    });

    res.json({
      success: true,
      data: {
        homeworkId: String(hwObjectId),
        studentId: String(studentObjectId),
        completed: false,
        completedAt: null,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── GET /api/guardian/children/:studentId/academics ──────────────────────────
router.get('/children/:studentId/academics', async (req, res) => {
  try {
    const { studentId } = req.params;
    if (!mongoose.isValidObjectId(studentId) || !ownsStudent(req, studentId)) {
      return res.status(403).json({ success: false, error: 'Forbidden' });
    }

    const schoolObjectId = new mongoose.Types.ObjectId(req.schoolId);
    const studentObjectId = new mongoose.Types.ObjectId(studentId);

    const student = await Student.findOne({ _id: studentObjectId, school_id: schoolObjectId })
      .select('name nameBn studentId class section shift group session rollNo')
      .lean();
    if (!student) return res.status(404).json({ success: false, error: 'Student not found' });

    const now = new Date();
    const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

    const [subjectDocs, academicCfg, teacherDocs, upcomingHolidays] = await Promise.all([
      AcademicSubject.find({
        school_id: schoolObjectId,
        status: 'active',
        $or: [{ classes: student.class }, { classes: { $size: 0 } }],
      })
        .sort({ type: 1, name: 1 })
        .lean(),
      AcademicConfig.findOne({ school_id: schoolObjectId })
        .select('classSubjects weeklyHolidays')
        .lean(),
      User.find({
        school_id: schoolObjectId,
        role: 'teacher',
        status: { $ne: 'inactive' },
      })
        .select('_id name designation qualification subjects photoUrl')
        .sort({ name: 1 })
        .lean(),
      Holiday.find({
        school_id: schoolObjectId,
        date: { $gte: todayUtc },
      })
        .sort({ date: 1 })
        .limit(20)
        .lean(),
    ]);

    let subjects = subjectDocs;
    if (subjects.length === 0 && academicCfg?.classSubjects?.length) {
      const match = academicCfg.classSubjects.find((cs) => cs.class === student.class);
      if (match?.subjects?.length) {
        subjects = match.subjects.map((name, idx) => ({
          _id: `legacy-${idx}`,
          name,
          code: '',
          type: 'Main',
          writtenMark: 0,
          mcqMark: 0,
          practicalMark: 0,
        }));
      }
    }

    const subjectNameSet = new Set(subjects.map((s) => String(s.name || '').toLowerCase()));
    const teachers = teacherDocs
      .map((tc) => {
        const matchedSubjects = (tc.subjects || []).filter((sub) =>
          subjectNameSet.has(String(sub || '').toLowerCase())
        );
        return {
          ...tc,
          matchedSubjects,
          teachesChildClass: matchedSubjects.length > 0,
        };
      })
      .sort((a, b) => Number(b.teachesChildClass) - Number(a.teachesChildClass));

    const weeklyHolidays = Array.isArray(academicCfg?.weeklyHolidays)
      ? academicCfg.weeklyHolidays
      : ['Friday'];

    res.json({
      success: true,
      data: {
        student,
        subjects,
        teachers,
        upcomingHolidays,
        weeklyHolidays,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── GET /api/guardian/children/:studentId/admit-card ─────────────────────────
router.get('/children/:studentId/admit-card', async (req, res) => {
  try {
    if (!req.entitlements?.features?.admitCardsAndIds) {
      return res.status(403).json({
        success: false,
        code: 'PLAN_FEATURE_REQUIRED',
        feature: 'admitCardsAndIds',
        error: 'Admit cards & ID cards are not available on your school’s current plan.',
      });
    }

    const { studentId } = req.params;
    if (!mongoose.isValidObjectId(studentId) || !ownsStudent(req, studentId)) {
      return res.status(403).json({ success: false, error: 'Forbidden' });
    }

    const { examId } = req.query;
    if (examId && !mongoose.isValidObjectId(examId)) {
      return res.status(400).json({ success: false, error: 'Invalid examId' });
    }

    const schoolObjectId = new mongoose.Types.ObjectId(req.schoolId);
    const studentObjectId = new mongoose.Types.ObjectId(studentId);

    const [student, school] = await Promise.all([
      Student.findOne({ _id: studentObjectId, school_id: schoolObjectId })
        .select('name nameBn studentId class section shift group session rollNo photoUrl')
        .lean(),
      School.findById(schoolObjectId).select('name nameBn address contact logoUrl').lean(),
    ]);

    if (!student) return res.status(404).json({ success: false, error: 'Student not found' });

    let exam = null;
    if (examId) {
      exam = await Exam.findOne({ _id: examId, school_id: schoolObjectId }).lean();
      if (!exam) return res.status(404).json({ success: false, error: 'Exam not found' });
    } else {
      const candidates = await Exam.find({
        school_id: schoolObjectId,
        status: 'active',
        $or: [{ class: '' }, { class: student.class }],
      })
        .sort({ examDate: 1, createdAt: -1 })
        .lean();
      exam = candidates.find((e) => !e.session || !student.session || e.session === student.session) || candidates[0] || null;
    }

    res.json({
      success: true,
      data: {
        student,
        school,
        exam,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── GET /api/guardian/payment-requests ────────────────────────────────────────
router.get('/payment-requests', async (req, res) => {
  try {
    if (!req.entitlements?.effectiveSettings?.guardianShowFees) {
      return res.status(403).json({
        success: false,
        code: 'SETTING_DISABLED',
        setting: 'guardianShowFees',
        error: 'Fee details are hidden for guardians by your school settings.',
      });
    }
    const schoolObjectId = new mongoose.Types.ObjectId(req.schoolId);
    const filter = { school_id: schoolObjectId, guardian_id: req.user._id };
    if (req.query.studentId) {
      if (!mongoose.isValidObjectId(req.query.studentId) || !ownsStudent(req, req.query.studentId)) {
        return res.status(403).json({ success: false, error: 'Forbidden' });
      }
      filter.student_id = new mongoose.Types.ObjectId(String(req.query.studentId));
    }

    const requests = await FeePaymentRequest.find(filter)
      .populate('student_id', 'name class section rollNo')
      .populate('fee_id', 'category month total_fee due_amount status')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    res.json({ success: true, data: requests });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── POST /api/guardian/payment-requests ───────────────────────────────────────
router.post('/payment-requests', async (req, res) => {
  try {
    if (!req.entitlements?.effectiveSettings?.guardianShowFees) {
      return res.status(403).json({
        success: false,
        code: 'SETTING_DISABLED',
        setting: 'guardianShowFees',
        error: 'Fee details are hidden for guardians by your school settings.',
      });
    }

    const { feeId, amount, paymentMethod, transactionId, senderPhone, note } = req.body || {};
    if (!feeId || !mongoose.isValidObjectId(feeId)) {
      return res.status(400).json({ success: false, error: 'Valid feeId is required' });
    }
    if (!transactionId || !String(transactionId).trim()) {
      return res.status(400).json({ success: false, error: 'Transaction ID is required' });
    }

    const numAmount = Number(amount);
    if (isNaN(numAmount) || numAmount <= 0) {
      return res.status(400).json({ success: false, error: 'Amount must be a positive number' });
    }

    const schoolObjectId = new mongoose.Types.ObjectId(req.schoolId);
    const fee = await Fee.findOne({ _id: feeId, school_id: schoolObjectId }).lean();
    if (!fee) return res.status(404).json({ success: false, error: 'Fee not found' });
    if (!ownsStudent(req, fee.student_id)) {
      return res.status(403).json({ success: false, error: 'Forbidden' });
    }

    const currentDue = Math.max(0, Number(fee.due_amount || 0));
    if (fee.status === 'paid' || currentDue <= 0) {
      return res.status(400).json({ success: false, error: 'This fee is already fully paid' });
    }
    if (numAmount > currentDue) {
      return res.status(400).json({
        success: false,
        error: `Amount (${numAmount}) cannot exceed current due (${currentDue})`,
      });
    }

    const allowedMethods = ['bkash', 'nagad', 'rocket', 'bank', 'cash', 'other'];
    const method = allowedMethods.includes(paymentMethod) ? paymentMethod : 'bkash';

    const doc = await FeePaymentRequest.create({
      school_id: schoolObjectId,
      student_id: fee.student_id,
      fee_id: fee._id,
      guardian_id: req.user._id,
      amount: numAmount,
      paymentMethod: method,
      transactionId: String(transactionId).trim(),
      senderPhone: String(senderPhone || '').trim(),
      note: String(note || '').trim(),
      status: 'pending',
    });

    const populated = await FeePaymentRequest.findById(doc._id)
      .populate('student_id', 'name class section rollNo')
      .populate('fee_id', 'category month total_fee due_amount status')
      .lean();

    res.status(201).json({ success: true, data: populated });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── GET /api/guardian/leave-requests ──────────────────────────────────────────
router.get('/leave-requests', async (req, res) => {
  try {
    const schoolObjectId = new mongoose.Types.ObjectId(req.schoolId);
    const filter = { school_id: schoolObjectId, guardian_id: req.user._id };
    if (req.query.studentId) {
      if (!mongoose.isValidObjectId(req.query.studentId) || !ownsStudent(req, req.query.studentId)) {
        return res.status(403).json({ success: false, error: 'Forbidden' });
      }
      filter.student_id = new mongoose.Types.ObjectId(String(req.query.studentId));
    }

    const requests = await LeaveRequest.find(filter)
      .populate('student_id', 'name class section rollNo')
      .populate('reviewedBy', 'name')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    res.json({ success: true, data: requests });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── POST /api/guardian/leave-requests ─────────────────────────────────────────
router.post('/leave-requests', async (req, res) => {
  try {
    const { studentId, fromDate, toDate, reason } = req.body || {};
    if (!studentId || !mongoose.isValidObjectId(studentId) || !ownsStudent(req, studentId)) {
      return res.status(403).json({ success: false, error: 'Forbidden' });
    }
    if (!fromDate || !toDate || !/^\d{4}-\d{2}-\d{2}$/.test(String(fromDate)) || !/^\d{4}-\d{2}-\d{2}$/.test(String(toDate))) {
      return res.status(400).json({ success: false, error: 'Valid fromDate and toDate (YYYY-MM-DD) are required' });
    }
    if (!reason || !String(reason).trim()) {
      return res.status(400).json({ success: false, error: 'Reason is required' });
    }

    const start = new Date(`${fromDate}T00:00:00.000Z`);
    const end = new Date(`${toDate}T00:00:00.000Z`);
    if (isNaN(start.getTime()) || isNaN(end.getTime()) || end < start) {
      return res.status(400).json({ success: false, error: 'toDate must be on or after fromDate' });
    }
    const daySpan = Math.floor((end.getTime() - start.getTime()) / (24 * 60 * 60 * 1000)) + 1;
    if (daySpan > 31) {
      return res.status(400).json({ success: false, error: 'Leave request cannot exceed 31 days at once' });
    }

    const schoolObjectId = new mongoose.Types.ObjectId(req.schoolId);
    const lr = await LeaveRequest.create({
      school_id: schoolObjectId,
      student_id: new mongoose.Types.ObjectId(studentId),
      guardian_id: req.user._id,
      fromDate: start,
      toDate: end,
      reason: String(reason).trim(),
      status: 'pending',
    });

    const populated = await LeaveRequest.findById(lr._id)
      .populate('student_id', 'name class section rollNo')
      .lean();

    res.status(201).json({ success: true, data: populated });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── GET /api/guardian/children/:studentId/routine ─────────────────────────────
router.get('/children/:studentId/routine', async (req, res) => {
  try {
    const { studentId } = req.params;
    if (!mongoose.isValidObjectId(studentId) || !ownsStudent(req, studentId)) {
      return res.status(403).json({ success: false, error: 'Forbidden' });
    }

    const schoolObjectId = new mongoose.Types.ObjectId(req.schoolId);
    const student = await Student.findOne({ _id: studentId, school_id: schoolObjectId })
      .select('name class section shift group')
      .lean();
    if (!student) return res.status(404).json({ success: false, error: 'Student not found' });

    const sectionConds = [{ section: '' }];
    if (student.section) sectionConds.push({ section: student.section });

    const docs = await ClassRoutine.find({
      school_id: schoolObjectId,
      class: student.class,
      $or: sectionConds,
    }).lean();

    // Prefer section-specific doc over general ('') doc for each day
    const byDay = new Map();
    for (const d of docs) {
      const existing = byDay.get(d.day);
      if (!existing || (student.section && d.section === student.section)) {
        byDay.set(d.day, d);
      }
    }
    const routines = Array.from(byDay.values()).sort(
      (a, b) => WEEKDAYS.indexOf(a.day) - WEEKDAYS.indexOf(b.day)
    );

    res.json({ success: true, data: { student, routines } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── GET /api/guardian/notices ──────────────────────────────────────────────────
router.get('/notices', async (req, res) => {
  try {
    const notices = await Notice.find({
      $or: [{ target: 'all' }, { target: req.schoolId }],
    })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    const userId = req.user._id.toString();
    const result = notices.map((n) => ({
      ...n,
      isRead: (n.read_by || []).some((id) => id.toString() === userId),
    }));

    res.json({ success: true, data: result });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── GET /api/guardian/payments — list all payments across guardian's children ─
router.get('/payments', async (req, res) => {
  try {
    if (!req.entitlements?.effectiveSettings?.guardianShowFees) {
      return res.status(403).json({
        success: false,
        code: 'SETTING_DISABLED',
        setting: 'guardianShowFees',
        error: 'Payment details are hidden for guardians by your school settings.',
      });
    }
    const studentIds = (req.user.student_ids || []).map((id) => new mongoose.Types.ObjectId(id));
    if (studentIds.length === 0) return res.json({ success: true, data: [] });

    const schoolObjectId = new mongoose.Types.ObjectId(req.schoolId);
    const fees = await Fee.find({
      school_id: schoolObjectId,
      student_id: { $in: studentIds },
    }).select('_id student_id category month total_fee fee_type description').lean();
    const feeIds = fees.map((f) => f._id);
    const feeById = new Map(fees.map((f) => [f._id.toString(), f]));

    const payments = await FeePayment.find({
      school_id: schoolObjectId,
      fee_id: { $in: feeIds },
    })
      .sort({ payment_date: -1 })
      .limit(100)
      .lean();

    const studentMap = new Map();
    const students = await Student.find({ _id: { $in: studentIds } })
      .select('_id name class section rollNo').lean();
    students.forEach((s) => studentMap.set(s._id.toString(), s));

    const data = payments.map((p) => {
      const fee = feeById.get(p.fee_id.toString());
      const student = fee ? studentMap.get(fee.student_id.toString()) : null;
      return {
        _id: p._id,
        amount: p.amount,
        discount: p.discount,
        note: p.note,
        payment_date: p.payment_date,
        fee: fee ? {
          _id: fee._id,
          category: fee.category || fee.fee_type || 'other',
          month: fee.month,
          total_fee: fee.total_fee,
          description: fee.description,
        } : null,
        student: student ? {
          _id: student._id,
          name: student.name,
          class: student.class,
          section: student.section,
          rollNo: student.rollNo,
        } : null,
      };
    });

    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── GET /api/guardian/payments/:id — fetch one payment with full invoice data ─
router.get('/payments/:id', async (req, res) => {
  try {
    if (!req.entitlements?.effectiveSettings?.guardianShowFees) {
      return res.status(403).json({
        success: false,
        code: 'SETTING_DISABLED',
        setting: 'guardianShowFees',
        error: 'Payment invoices are hidden for guardians by your school settings.',
      });
    }
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, error: 'Invalid payment id' });
    }
    const schoolObjectId = new mongoose.Types.ObjectId(req.schoolId);
    const payment = await FeePayment.findOne({ _id: req.params.id, school_id: schoolObjectId })
      .populate('created_by', 'name role')
      .lean();
    if (!payment) return res.status(404).json({ success: false, error: 'Payment not found' });

    const fee = await Fee.findOne({ _id: payment.fee_id, school_id: schoolObjectId }).lean();
    if (!fee) return res.status(404).json({ success: false, error: 'Fee not found' });
    if (!ownsStudent(req, fee.student_id)) {
      return res.status(403).json({ success: false, error: 'Forbidden' });
    }

    const student = await Student.findOne({ _id: fee.student_id, school_id: schoolObjectId }).lean();
    const school = await School.findById(schoolObjectId).select('name nameBn address contact logoUrl').lean();

    res.json({ success: true, data: { payment, fee, student, school } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── GET /api/guardian/profile ─────────────────────────────────────────────────
router.get('/profile', async (req, res) => {
  try {
    res.json({ success: true, data: req.user });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── PATCH /api/guardian/profile ───────────────────────────────────────────────
router.patch('/profile', async (req, res) => {
  try {
    const { name, currentPassword, newPassword } = req.body;
    const update = {};

    if (name && name.trim()) update.name = name.trim();

    if (newPassword) {
      if (!currentPassword) {
        return res.status(400).json({ success: false, error: 'Current password is required' });
      }
      if (String(newPassword).length < 6) {
        return res.status(400).json({ success: false, error: 'New password must be at least 6 characters' });
      }
      const user = await User.findById(req.user._id).select('+passwordHash');
      if (!user || !(await bcrypt.compare(currentPassword, user.passwordHash))) {
        return res.status(401).json({ success: false, error: 'Current password is incorrect' });
      }
      update.passwordHash = await bcrypt.hash(newPassword, 10);
      update.mustChangePassword = false;
    }

    if (Object.keys(update).length === 0) {
      return res.status(400).json({ success: false, error: 'Nothing to update' });
    }

    const updated = await User.findByIdAndUpdate(req.user._id, { $set: update }, { new: true }).lean();
    delete updated.passwordHash;

    res.json({ success: true, data: updated });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
