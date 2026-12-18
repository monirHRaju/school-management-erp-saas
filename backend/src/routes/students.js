const express = require('express');
const mongoose = require('mongoose');
const Student = require('../models/Student');
const { STUDENT_STATUSES } = Student;
const User = require('../models/User');
const Fee = require('../models/Fee');
const FeePayment = require('../models/FeePayment');
const Income = require('../models/Income');
const Attendance = require('../models/Attendance');
const ExamResult = require('../models/ExamResult');
const AcademicClass = require('../models/AcademicClass');
const authMiddleware = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');
const { findOrCreateGuardian, linkStudent, unlinkStudent } = require('../services/guardianService');
const { deleteR2ImageByUrl } = require('../utils/r2Storage');

const {
  requireActiveTenant,
  requireFeature,
  checkQuota,
  checkStudentLimit,
  checkGuardianLimit,
  hasFeature,
} = require('../middleware/planGate');

const router = express.Router();

router.use(authMiddleware);
router.use(requireActiveTenant());

const STUDENT_ID_REGEX = /^\d{6}$/;
const PHONE_REGEX = /^\d{11}$/;

// Generate a unique 6-digit numeric student ID for the given school.
// Retries on collision up to 50 attempts; throws if the school's ID space is exhausted.
async function generateUniqueStudentId(schoolId) {
  const schoolObjectId = typeof schoolId === 'string' ? new mongoose.Types.ObjectId(schoolId) : schoolId;
  for (let i = 0; i < 50; i++) {
    const candidate = String(Math.floor(100000 + Math.random() * 900000));
    const exists = await Student.exists({ school_id: schoolObjectId, studentId: candidate });
    if (!exists) return candidate;
  }
  throw new Error('Unable to allocate a unique 6-digit student ID. Please try again.');
}

// GET /api/students — list with optional filters; defaults to status='active' unless status='all'
router.get('/', requireRole('admin', 'staff', 'accountant', 'teacher'), async (req, res) => {
  try {
    const { class: classFilter, section, session, status, shift, group, gender, q, page, limit } = req.query;
    const filter = { school_id: new mongoose.Types.ObjectId(req.schoolId) };
    if (classFilter) filter.class = classFilter;
    if (section) filter.section = section;
    if (session) filter.session = session;
    if (shift) filter.shift = shift;
    if (group) filter.group = group;
    if (gender) filter.gender = gender;

    // Default to 'active' unless caller explicitly requests 'all' or a specific status
    if (!status || status === '') {
      filter.status = 'active';
    } else if (status !== 'all' && STUDENT_STATUSES.includes(String(status))) {
      filter.status = String(status);
    }

    const conditions = [filter];
    if (q && typeof q === 'string' && q.trim()) {
      const term = q.trim();
      const safe = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(safe, 'i');
      conditions.push({
        $or: [
          { name: regex },
          { rollNo: regex },
          { studentId: regex },
          { nameBn: regex },
          { guardianPhone: regex },
        ],
      });
    }

    const finalFilter = conditions.length > 1 ? { $and: conditions } : filter;

    if (page != null) {
      const pageNum = Math.max(1, parseInt(page) || 1);
      const limitNum = Math.min(100, Math.max(1, parseInt(limit) || 20));
      const total = await Student.countDocuments(finalFilter);
      const students = await Student.find(finalFilter)
        .collation({ locale: 'en', numericOrdering: true })
        .sort({ rollNo: 1, name: 1 })
        .skip((pageNum - 1) * limitNum)
        .limit(limitNum)
        .lean();
      return res.json({ success: true, data: students, total, page: pageNum, totalPages: Math.ceil(total / limitNum) });
    }

    // No pagination — return all (used by dropdowns in other pages)
    const students = await Student.find(finalFilter)
      .collation({ locale: 'en', numericOrdering: true })
      .sort({ rollNo: 1, name: 1 })
      .lean();
    res.json({ success: true, data: students });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/students/bulk — batch import (must be before /:id)
router.post('/bulk', requireRole('admin', 'staff'), requireFeature('bulkStudentImport'), async (req, res) => {
  try {
    const { defaults = {}, students: rows } = req.body;
    if (!Array.isArray(rows) || rows.length === 0) {
      return res.status(400).json({ success: false, error: 'No student rows provided' });
    }
    if (rows.length > 500) {
      return res.status(400).json({ success: false, error: 'Maximum 500 students per import' });
    }

    const importCap = await checkQuota(req.schoolId, 'bulkImportRows', rows.length);
    if (!importCap.allowed) {
      return res.status(403).json({
        success: false,
        code: importCap.code,
        metric: importCap.metric,
        error: importCap.error,
      });
    }

    const limitCheck = await checkStudentLimit(req.schoolId, rows.length);
    if (!limitCheck.allowed) {
      return res.status(403).json({
        success: false,
        code: limitCheck.code,
        metric: limitCheck.metric,
        error: limitCheck.error,
      });
    }

    const schoolId = new mongoose.Types.ObjectId(req.schoolId);
    const created = [];
    const failed = [];

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const name = (row.name || '').trim();
      if (!name) {
        failed.push({ row: i + 1, name: name || '(blank)', error: 'Name is required' });
        continue;
      }

      // Merge: row values take precedence over defaults
      const cls    = (row.class        || defaults.class        || '').trim();
      const sec    = (row.section      || defaults.section      || '').trim();
      const shift  = (row.shift        || defaults.shift        || '').trim();
      const grp    = (row.group        || defaults.group        || '').trim();
      const phone  = (row.guardianPhone || '').trim();
      const fee    = row.monthlyFee != null && row.monthlyFee !== ''
        ? Number(row.monthlyFee)
        : defaults.monthlyFee != null && defaults.monthlyFee !== ''
          ? Number(defaults.monthlyFee)
          : undefined;
      const admDate = row.admissionDate || defaults.admissionDate;

      try {
        const studentIdValue = await generateUniqueStudentId(schoolId);
        const numOrUndef = (v) =>
          v !== undefined && v !== null && v !== '' && !isNaN(Number(v)) ? Number(v) : undefined;
        const student = await Student.create({
          school_id: schoolId,
          studentId: studentIdValue,
          name,
          nameBn:        row.nameBn        ? String(row.nameBn).trim()        : undefined,
          bloodGroup:    row.bloodGroup    ? String(row.bloodGroup).trim()    : undefined,
          fatherName:    row.fatherName    ? String(row.fatherName).trim()    : undefined,
          fatherProfession: row.fatherProfession ? String(row.fatherProfession).trim() : undefined,
          fatherMobile:  row.fatherMobile  ? String(row.fatherMobile).trim()  : undefined,
          fatherMonthlyIncome: numOrUndef(row.fatherMonthlyIncome),
          motherName:    row.motherName    ? String(row.motherName).trim()    : undefined,
          motherProfession: row.motherProfession ? String(row.motherProfession).trim() : undefined,
          motherMobile:  row.motherMobile  ? String(row.motherMobile).trim()  : undefined,
          motherMonthlyIncome: numOrUndef(row.motherMonthlyIncome),
          guardianName:  row.guardianName  ? String(row.guardianName).trim()  : (row.fatherName ? String(row.fatherName).trim() : undefined),
          guardianPhone: phone || undefined,
          guardianRelation: row.guardianRelation ? String(row.guardianRelation).trim() : undefined,
          gender:        row.gender        ? String(row.gender).trim()        : undefined,
          religion:      row.religion      ? String(row.religion).trim()      : undefined,
          dateOfBirth:   row.dateOfBirth   ? new Date(row.dateOfBirth)        : undefined,
          birthRegNo:    row.birthRegNo    ? String(row.birthRegNo).trim()    : undefined,
          rollNo:        row.rollNo != null ? String(row.rollNo).trim()       : undefined,
          address:       row.address       ? String(row.address).trim()       : undefined,
          whatsappNumber: row.whatsappNumber ? String(row.whatsappNumber).trim() : undefined,
          class:         cls  || undefined,
          section:       sec  || undefined,
          shift:         shift || undefined,
          group:         grp  || undefined,
          monthlyFee:    fee,
          admissionDate: admDate ? new Date(admDate) : undefined,
          status: 'active',
        });

        if (phone) {
          try {
            const result = await findOrCreateGuardian(
              req.schoolId, phone,
              row.guardianName?.trim() || row.fatherName?.trim() || 'Guardian'
            );
            if (result?.user) await linkStudent(result.user._id, student._id);
          } catch (_) { /* guardian creation non-fatal */ }
        }

        created.push(student._id);
      } catch (err) {
        failed.push({ row: i + 1, name, error: err.message });
      }
    }

    res.status(201).json({
      success: true,
      created: created.length,
      failed,
      total: rows.length,
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/students/:id/profile — comprehensive 360° student profile aggregate
router.get('/:id/profile', requireRole('admin', 'staff', 'accountant', 'teacher'), async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, error: 'Invalid student id' });
    }
    const schoolId = new mongoose.Types.ObjectId(req.schoolId);
    const studentId = new mongoose.Types.ObjectId(req.params.id);

    const student = await Student.findOne({ _id: studentId, school_id: schoolId }).lean();
    if (!student) {
      return res.status(404).json({ success: false, error: 'Student not found' });
    }

    const canSeeFinance = ['admin', 'staff', 'accountant'].includes(req.user.role);
    const canSeeGuardian = ['admin', 'staff'].includes(req.user.role);

    const now = new Date();
    const yearStart = new Date(Date.UTC(now.getUTCFullYear(), 0, 1));
    const yearEnd = new Date(Date.UTC(now.getUTCFullYear(), 11, 31, 23, 59, 59, 999));
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const monthEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0, 23, 59, 59, 999));

    const siblingOr = [];
    if (student.guardianPhone && student.guardianPhone.trim()) {
      siblingOr.push({ guardianPhone: student.guardianPhone.trim() });
    }
    if (student.fatherMobile && student.fatherMobile.trim()) {
      siblingOr.push({ fatherMobile: student.fatherMobile.trim() });
    }

    const [
      allFees,
      yearAttendance,
      examResults,
      guardianAccounts,
      siblings,
      totalAttendanceCount,
      totalResultsCount,
    ] = await Promise.all([
      Fee.find({ school_id: schoolId, student_id: studentId })
        .sort({ month: -1, createdAt: -1 })
        .lean(),
      Attendance.find({
        school_id: schoolId,
        student_id: studentId,
        date: { $gte: yearStart, $lte: yearEnd },
      })
        .sort({ date: -1 })
        .lean(),
      ExamResult.find({ school_id: schoolId, student_id: studentId })
        .populate('exam_id', 'name term examDate')
        .sort({ createdAt: -1 })
        .lean(),
      canSeeGuardian
        ? User.find({
            school_id: schoolId,
            role: 'guardian',
            $or: [
              { student_ids: studentId },
              ...(student.guardianPhone ? [{ phone: student.guardianPhone }] : []),
            ],
          })
            .select('name phone status student_ids createdAt')
            .lean()
        : Promise.resolve([]),
      siblingOr.length > 0
        ? Student.find({
            school_id: schoolId,
            _id: { $ne: studentId },
            $or: siblingOr,
          })
            .select('_id studentId name class section rollNo photoUrl status')
            .lean()
        : Promise.resolve([]),
      Attendance.countDocuments({ school_id: schoolId, student_id: studentId }),
      ExamResult.countDocuments({ school_id: schoolId, student_id: studentId }),
    ]);

    const feeIds = allFees.map((f) => f._id);
    const [payments, totalPaymentsCount] = await Promise.all([
      canSeeFinance && feeIds.length > 0
        ? FeePayment.find({ school_id: schoolId, fee_id: { $in: feeIds } })
            .sort({ payment_date: -1, createdAt: -1 })
            .limit(20)
            .lean()
        : Promise.resolve([]),
      feeIds.length > 0
        ? FeePayment.countDocuments({ school_id: schoolId, fee_id: { $in: feeIds } })
        : Promise.resolve(0),
    ]);

    const feeMap = new Map(allFees.map((f) => [String(f._id), f]));
    const enrichedPayments = payments.map((p) => {
      const f = feeMap.get(String(p.fee_id));
      return {
        ...p,
        feeCategory: f?.category || '',
        feeMonth: f?.month || '',
        feeDescription: f?.description || '',
      };
    });

    const feeTotals = allFees.reduce(
      (acc, f) => {
        acc.total += Number(f.total_fee || 0);
        acc.paid += Number(f.paid_amount || 0);
        acc.discount += Number(f.discount_amount || 0);
        if (f.status === 'unpaid' || f.status === 'partial') {
          acc.due += Number(f.due_amount || 0);
          acc.unpaidCount += 1;
        }
        return acc;
      },
      { total: 0, paid: 0, discount: 0, due: 0, unpaidCount: 0 }
    );

    const summarizeAttendance = (records) => {
      const s = { present: 0, absent: 0, late: 0, leave: 0, total: records.length, pct: 0 };
      for (const r of records) {
        if (s[r.status] !== undefined) s[r.status] += 1;
      }
      s.pct = s.total > 0 ? Math.round(((s.present + s.late) / s.total) * 100) : 0;
      return s;
    };

    const monthAttendance = yearAttendance.filter(
      (r) => r.date >= monthStart && r.date <= monthEnd
    );
    const thisMonthStats = summarizeAttendance(monthAttendance);
    const thisYearStats = summarizeAttendance(yearAttendance);

    // Group exam results by exam
    const examGroupsMap = new Map();
    for (const r of examResults) {
      const exId = r.exam_id?._id ? String(r.exam_id._id) : String(r.exam_id || 'unknown');
      if (!examGroupsMap.has(exId)) {
        examGroupsMap.set(exId, {
          examId: exId,
          examName: r.exam_id?.name || 'Exam',
          term: r.exam_id?.term || '',
          examDate: r.exam_id?.examDate || null,
          session: r.session || '',
          class: r.class || '',
          subjects: [],
          totalMark: 0,
          totalGpa: 0,
          isFail: false,
        });
      }
      const g = examGroupsMap.get(exId);
      g.subjects.push({
        _id: r._id,
        subject: r.subject,
        writtenMark: r.writtenMark,
        mcqMark: r.mcqMark,
        practicalMark: r.practicalMark,
        totalMark: r.totalMark,
        grade: r.grade,
        gradePoint: r.gradePoint,
        isFail: r.isFail,
      });
      g.totalMark += Number(r.totalMark || 0);
      g.totalGpa += Number(r.gradePoint || 0);
      if (r.isFail) g.isFail = true;
    }

    const groupedResults = Array.from(examGroupsMap.values()).map((g) => {
      const count = g.subjects.length;
      const gpa = g.isFail ? 0 : count > 0 ? Number((g.totalGpa / count).toFixed(2)) : 0;
      return {
        examId: g.examId,
        examName: g.examName,
        term: g.term,
        examDate: g.examDate,
        session: g.session,
        class: g.class,
        subjectsCount: count,
        totalMark: g.totalMark,
        gpa,
        isFail: g.isFail,
        subjects: g.subjects,
      };
    });

    const sanitizedStudent = { ...student };
    if (req.user.role === 'teacher') {
      delete sanitizedStudent.fatherMonthlyIncome;
      delete sanitizedStudent.motherMonthlyIncome;
    }

    res.json({
      success: true,
      data: {
        student: sanitizedStudent,
        fees: canSeeFinance
          ? {
              ...feeTotals,
              records: allFees,
              payments: enrichedPayments,
            }
          : null,
        attendance: {
          thisMonth: {
            ...thisMonthStats,
            records: monthAttendance.map((r) => ({
              _id: r._id,
              date: r.date,
              status: r.status,
            })),
          },
          thisYear: thisYearStats,
        },
        results: groupedResults,
        guardian: {
          accounts: guardianAccounts.map((g) => ({
            _id: g._id,
            name: g.name,
            phone: g.phone,
            status: g.status,
            isLinked: Array.isArray(g.student_ids) && g.student_ids.some((id) => String(id) === String(studentId)),
          })),
        },
        siblings,
        counts: {
          fees: allFees.length,
          payments: totalPaymentsCount,
          attendance: totalAttendanceCount,
          results: totalResultsCount,
        },
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// PATCH /api/students/:id/status — soft delete (deactivate) or reactivate student
router.patch('/:id/status', requireRole('admin', 'staff'), async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, error: 'Invalid student id' });
    }
    const { status, reason } = req.body || {};
    if (!status || !STUDENT_STATUSES.includes(status)) {
      return res.status(400).json({
        success: false,
        error: "Status must be one of 'active', 'inactive', 'left', or 'graduated'",
      });
    }

    const schoolId = new mongoose.Types.ObjectId(req.schoolId);
    const existing = await Student.findOne({ _id: req.params.id, school_id: schoolId }).lean();
    if (!existing) {
      return res.status(404).json({ success: false, error: 'Student not found' });
    }

    // Check student limit if reactivating an inactive/left student
    if (status === 'active' && existing.status !== 'active') {
      const limitCheck = await checkStudentLimit(req.schoolId, 1);
      if (!limitCheck.allowed) {
        return res.status(403).json({ success: false, error: limitCheck.error });
      }
    }

    const update = {
      status,
      statusChangedAt: new Date(),
    };
    if (reason !== undefined) {
      update.statusReason = reason ? String(reason).trim() : '';
    }

    const updated = await Student.findOneAndUpdate(
      { _id: req.params.id, school_id: schoolId },
      { $set: update },
      { new: true, runValidators: true }
    ).lean();

    res.json({ success: true, data: updated });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/students/:id — get one
router.get('/:id', requireRole('admin', 'staff', 'accountant', 'teacher'), async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, error: 'Invalid student id' });
    }
    const student = await Student.findOne({
      _id: req.params.id,
      school_id: new mongoose.Types.ObjectId(req.schoolId),
    }).lean();
    if (!student) {
      return res.status(404).json({ success: false, error: 'Student not found' });
    }
    res.json({ success: true, data: student });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/students — create
router.post('/', requireRole('admin', 'staff'), async (req, res) => {
  try {
    const {
      studentId,
      name,
      nameBn,
      bloodGroup,
      fatherName,
      motherName,
      guardianName,
      guardianPhone,
      guardianRelation,
      fatherProfession,
      motherProfession,
      fatherMobile,
      motherMobile,
      fatherMonthlyIncome,
      motherMonthlyIncome,
      whatsappNumber,
      address,
      photoUrl,
      shift,
      group,
      dateOfBirth,
      birthRegNo,
      gender,
      religion,
      class: className,
      section,
      session,
      rollNo,
      monthlyFee,
      admissionDate,
      status,
    } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ success: false, error: 'Student Name is required' });
    }
    if (!guardianPhone || !String(guardianPhone).trim()) {
      return res.status(400).json({ success: false, error: 'Phone Number is required' });
    }
    if (!PHONE_REGEX.test(String(guardianPhone).trim())) {
      return res.status(400).json({ success: false, error: 'Phone Number must be exactly 11 digits' });
    }
    if (whatsappNumber && String(whatsappNumber).trim() && !PHONE_REGEX.test(String(whatsappNumber).trim())) {
      return res.status(400).json({ success: false, error: 'WhatsApp Number must be exactly 11 digits' });
    }
    if (!fatherName || !String(fatherName).trim()) {
      return res.status(400).json({ success: false, error: 'Father Name is required' });
    }
    if (fatherMobile && String(fatherMobile).trim() && !PHONE_REGEX.test(String(fatherMobile).trim())) {
      return res.status(400).json({ success: false, error: 'Father Mobile must be exactly 11 digits' });
    }
    if (motherMobile && String(motherMobile).trim() && !PHONE_REGEX.test(String(motherMobile).trim())) {
      return res.status(400).json({ success: false, error: 'Mother Mobile must be exactly 11 digits' });
    }
    if (!dateOfBirth || !String(dateOfBirth).trim()) {
      return res.status(400).json({ success: false, error: 'Date of Birth is required' });
    }
    if (!gender || !String(gender).trim()) {
      return res.status(400).json({ success: false, error: 'Gender is required' });
    }
    if (!className || !String(className).trim()) {
      return res.status(400).json({ success: false, error: 'Class is required' });
    }
    if (!session || !String(session).trim()) {
      return res.status(400).json({ success: false, error: 'Academic Session is required' });
    }
    if (!admissionDate || !String(admissionDate).trim()) {
      return res.status(400).json({ success: false, error: 'Admission Date is required' });
    }

    const limitCheck = await checkStudentLimit(req.schoolId, 1);
    if (!limitCheck.allowed) {
      return res.status(403).json({ success: false, error: limitCheck.error });
    }

    // Resolve studentId: caller-supplied (admin only + requires customStudentId feature) or auto-generate
    let resolvedStudentId = (typeof studentId === 'string' && studentId.trim()) ? studentId.trim() : null;
    if (resolvedStudentId) {
      if (req.user.role !== 'admin') {
        return res.status(403).json({ success: false, error: 'Only admin can set a custom student ID' });
      }
      const canCustomId = await hasFeature(req.schoolId, 'customStudentId');
      if (!canCustomId) {
        return res.status(403).json({
          success: false,
          code: 'PLAN_FEATURE_REQUIRED',
          feature: 'customStudentId',
          error: 'Custom student IDs are not available on your current plan. Please upgrade.',
        });
      }
      if (!STUDENT_ID_REGEX.test(resolvedStudentId)) {
        return res.status(400).json({ success: false, error: 'Student ID must be exactly 6 digits' });
      }
      const dup = await Student.exists({ school_id: new mongoose.Types.ObjectId(req.schoolId), studentId: resolvedStudentId });
      if (dup) return res.status(400).json({ success: false, error: 'Student ID already in use' });
    } else {
      resolvedStudentId = await generateUniqueStudentId(req.schoolId);
    }

    const student = await Student.create({
      school_id: new mongoose.Types.ObjectId(req.schoolId),
      studentId: resolvedStudentId,
      name: name.trim(),
      nameBn: nameBn ? String(nameBn).trim() : undefined,
      bloodGroup: bloodGroup ? String(bloodGroup).trim() : undefined,
      fatherName: fatherName ? fatherName.trim() : undefined,
      motherName: motherName ? motherName.trim() : undefined,
      guardianName:
        guardianName?.trim() ||
        fatherName?.trim() ||
        motherName?.trim() ||
        undefined,
      guardianPhone: guardianPhone ? String(guardianPhone).trim() : undefined,
      guardianRelation: guardianRelation ? String(guardianRelation).trim() : undefined,
      fatherProfession: fatherProfession ? String(fatherProfession).trim() : undefined,
      motherProfession: motherProfession ? String(motherProfession).trim() : undefined,
      fatherMobile: fatherMobile ? String(fatherMobile).trim() : undefined,
      motherMobile: motherMobile ? String(motherMobile).trim() : undefined,
      fatherMonthlyIncome: fatherMonthlyIncome !== undefined && fatherMonthlyIncome !== null && fatherMonthlyIncome !== '' ? Number(fatherMonthlyIncome) : undefined,
      motherMonthlyIncome: motherMonthlyIncome !== undefined && motherMonthlyIncome !== null && motherMonthlyIncome !== '' ? Number(motherMonthlyIncome) : undefined,
      whatsappNumber: whatsappNumber ? String(whatsappNumber).trim() : undefined,
      address: address ? String(address).trim() : undefined,
      photoUrl: photoUrl ? String(photoUrl).trim() : undefined,
      shift: shift ? String(shift).trim() : undefined,
      group: group ? String(group).trim() : undefined,
      dateOfBirth: dateOfBirth ? new Date(dateOfBirth) : undefined,
      birthRegNo: birthRegNo ? String(birthRegNo).trim() : undefined,
      gender: gender ? String(gender).trim() : undefined,
      religion: religion ? String(religion).trim() : undefined,
      class: className ? String(className).trim() : undefined,
      section: section ? String(section).trim() : undefined,
      session: session ? String(session).trim() : undefined,
      rollNo: rollNo != null ? String(rollNo).trim() : undefined,
      monthlyFee:
        monthlyFee !== undefined && monthlyFee !== null && monthlyFee !== ''
          ? Number(monthlyFee)
          : undefined,
      admissionDate: admissionDate ? new Date(admissionDate) : undefined,
      status: status && STUDENT_STATUSES.includes(status) ? status : 'active',
    });

    // Auto-create one-time fee records from class fee config
    if (className) {
      try {
        const academicClass = await AcademicClass.findOne({
          school_id: new mongoose.Types.ObjectId(req.schoolId),
          name: String(className).trim(),
          status: 'active',
        }).lean();
        if (academicClass) {
          const feeEntries = [
            { amount: academicClass.admissionFee, description: 'Admission Fee' },
            { amount: academicClass.examFee, description: 'Exam Fee' },
            { amount: academicClass.idCardFee, description: 'ID Card Fee' },
            { amount: academicClass.sessionFee, description: 'Session Fee' },
            { amount: academicClass.transcriptFee, description: 'Transcript Fee' },
          ].filter((e) => e.amount > 0);
          if (feeEntries.length) {
            await Fee.insertMany(
              feeEntries.map((e) => ({
                school_id: new mongoose.Types.ObjectId(req.schoolId),
                student_id: student._id,
                category: 'other',
                description: e.description,
                month: '',
                total_fee: e.amount,
                paid_amount: 0,
                due_amount: e.amount,
                status: 'unpaid',
              })),
              { ordered: false }
            );
          }
        }
      } catch (err) {
        console.error('[Fees] Auto-create from class config failed:', err.message);
      }
    }

    // Auto-create guardian if phone provided
    if (guardianPhone) {
      try {
        const result = await findOrCreateGuardian(
          req.schoolId,
          guardianPhone,
          guardianName?.trim() || fatherName?.trim() || 'Guardian'
        );
        if (result?.user) {
          await linkStudent(result.user._id, student._id);
        }
      } catch (err) {
        console.error('[Guardian] Auto-create failed:', err.message);
      }
    }

    res.status(201).json({ success: true, data: student.toObject() });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// PATCH /api/students/:id — update
router.patch('/:id', requireRole('admin', 'staff'), async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, error: 'Invalid student id' });
    }
    const {
      studentId,
      name,
      nameBn,
      bloodGroup,
      fatherName,
      motherName,
      guardianName,
      guardianPhone,
      guardianRelation,
      fatherProfession,
      motherProfession,
      fatherMobile,
      motherMobile,
      fatherMonthlyIncome,
      motherMonthlyIncome,
      whatsappNumber,
      address,
      photoUrl,
      shift,
      group,
      dateOfBirth,
      birthRegNo,
      gender,
      religion,
      class: className,
      section,
      session,
      rollNo,
      monthlyFee,
      admissionDate,
      status,
    } = req.body;
    const update = {};

    // studentId change is admin-only; must be exactly 6 digits and unique within the school
    if (studentId !== undefined) {
      if (req.user.role !== 'admin') {
        return res.status(403).json({ success: false, error: 'Only admin can change student ID' });
      }
      const trimmed = String(studentId).trim();
      if (!STUDENT_ID_REGEX.test(trimmed)) {
        return res.status(400).json({ success: false, error: 'Student ID must be exactly 6 digits' });
      }
      const dup = await Student.exists({
        school_id: new mongoose.Types.ObjectId(req.schoolId),
        studentId: trimmed,
        _id: { $ne: req.params.id },
      });
      if (dup) return res.status(400).json({ success: false, error: 'Student ID already in use' });
      update.studentId = trimmed;
    }

    if (guardianPhone !== undefined && String(guardianPhone).trim() && !PHONE_REGEX.test(String(guardianPhone).trim())) {
      return res.status(400).json({ success: false, error: 'Phone Number must be exactly 11 digits' });
    }
    if (whatsappNumber !== undefined && String(whatsappNumber).trim() && !PHONE_REGEX.test(String(whatsappNumber).trim())) {
      return res.status(400).json({ success: false, error: 'WhatsApp Number must be exactly 11 digits' });
    }
    if (fatherMobile !== undefined && String(fatherMobile).trim() && !PHONE_REGEX.test(String(fatherMobile).trim())) {
      return res.status(400).json({ success: false, error: 'Father Mobile must be exactly 11 digits' });
    }
    if (motherMobile !== undefined && String(motherMobile).trim() && !PHONE_REGEX.test(String(motherMobile).trim())) {
      return res.status(400).json({ success: false, error: 'Mother Mobile must be exactly 11 digits' });
    }

    if (name !== undefined) update.name = name.trim();
    if (nameBn !== undefined) update.nameBn = nameBn ? String(nameBn).trim() : '';
    if (bloodGroup !== undefined) update.bloodGroup = bloodGroup ? String(bloodGroup).trim() : '';
    if (fatherMobile !== undefined) update.fatherMobile = fatherMobile ? String(fatherMobile).trim() : '';
    if (motherMobile !== undefined) update.motherMobile = motherMobile ? String(motherMobile).trim() : '';
    if (fatherMonthlyIncome !== undefined) update.fatherMonthlyIncome = fatherMonthlyIncome === '' || fatherMonthlyIncome === null ? undefined : Number(fatherMonthlyIncome);
    if (motherMonthlyIncome !== undefined) update.motherMonthlyIncome = motherMonthlyIncome === '' || motherMonthlyIncome === null ? undefined : Number(motherMonthlyIncome);
    if (fatherName !== undefined) update.fatherName = fatherName ? fatherName.trim() : '';
    if (motherName !== undefined) update.motherName = motherName ? motherName.trim() : '';
    if (guardianName !== undefined) update.guardianName = guardianName ? guardianName.trim() : '';
    if (guardianPhone !== undefined)
      update.guardianPhone = guardianPhone ? String(guardianPhone).trim() : '';
    if (guardianRelation !== undefined) update.guardianRelation = guardianRelation ? String(guardianRelation).trim() : '';
    if (fatherProfession !== undefined) update.fatherProfession = fatherProfession ? String(fatherProfession).trim() : '';
    if (motherProfession !== undefined) update.motherProfession = motherProfession ? String(motherProfession).trim() : '';
    if (whatsappNumber !== undefined) update.whatsappNumber = whatsappNumber ? String(whatsappNumber).trim() : '';
    if (address !== undefined) update.address = address ? String(address).trim() : '';
    if (photoUrl !== undefined) update.photoUrl = photoUrl ? String(photoUrl).trim() : '';
    if (shift !== undefined) update.shift = shift ? String(shift).trim() : '';
    if (group !== undefined) update.group = group ? String(group).trim() : '';
    if (dateOfBirth !== undefined)
      update.dateOfBirth = dateOfBirth ? new Date(dateOfBirth) : undefined;
    if (birthRegNo !== undefined) update.birthRegNo = birthRegNo ? String(birthRegNo).trim() : '';
    if (gender !== undefined) update.gender = gender ? String(gender).trim() : '';
    if (religion !== undefined) update.religion = religion ? String(religion).trim() : '';
    if (className !== undefined) update.class = String(className).trim();
    if (section !== undefined) update.section = String(section).trim();
    if (session !== undefined) update.session = String(session).trim();
    if (rollNo !== undefined) update.rollNo = String(rollNo).trim();
    if (monthlyFee !== undefined && monthlyFee !== null && monthlyFee !== '')
      update.monthlyFee = Number(monthlyFee);
    if (admissionDate !== undefined)
      update.admissionDate = admissionDate ? new Date(admissionDate) : undefined;
    if (status !== undefined && STUDENT_STATUSES.includes(status)) update.status = status;

    // Get old student to check if guardianPhone or photoUrl changed
    const oldStudent = (guardianPhone !== undefined || photoUrl !== undefined)
      ? await Student.findOne({ _id: req.params.id, school_id: new mongoose.Types.ObjectId(req.schoolId) }).select('guardianPhone guardianName photoUrl').lean()
      : null;

    const student = await Student.findOneAndUpdate(
      { _id: req.params.id, school_id: new mongoose.Types.ObjectId(req.schoolId) },
      { $set: update },
      { new: true, runValidators: true }
    ).lean();
    if (!student) {
      return res.status(404).json({ success: false, error: 'Student not found' });
    }

    if (oldStudent?.photoUrl && update.photoUrl !== undefined && oldStudent.photoUrl !== update.photoUrl) {
      await deleteR2ImageByUrl(oldStudent.photoUrl);
    }

    // Re-link guardian if phone changed
    if (oldStudent && update.guardianPhone !== undefined && oldStudent.guardianPhone !== update.guardianPhone) {
      try {
        // Unlink from old guardian
        if (oldStudent.guardianPhone) {
          const oldGuardian = await User.findOne({ school_id: req.schoolId, phone: oldStudent.guardianPhone, role: 'guardian' });
          if (oldGuardian) await unlinkStudent(oldGuardian._id, student._id);
        }
        // Link to new guardian
        if (update.guardianPhone) {
          const result = await findOrCreateGuardian(
            req.schoolId, update.guardianPhone,
            update.guardianName || student.guardianName || 'Guardian'
          );
          if (result?.user) await linkStudent(result.user._id, student._id);
        }
      } catch (err) {
        console.error('[Guardian] Re-link failed:', err.message);
      }
    }

    res.json({ success: true, data: student });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/students/:id/guardian — create or link a guardian account for this student.
router.post('/:id/guardian', requireRole('admin', 'staff'), requireFeature('guardianAccess'), async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, error: 'Invalid student id' });
    }

    const student = await Student.findOne({
      _id: req.params.id,
      school_id: new mongoose.Types.ObjectId(req.schoolId),
    }).lean();
    if (!student) return res.status(404).json({ success: false, error: 'Student not found' });

    const { phone: phoneOverride, name: nameOverride } = req.body || {};
    const phone = (phoneOverride || student.guardianPhone || '').trim();
    if (!phone) {
      return res.status(400).json({
        success: false,
        error: 'Guardian phone is required. Add a guardian phone to the student or pass one in the request.',
      });
    }

    const existing = await User.findOne({
      school_id: new mongoose.Types.ObjectId(req.schoolId),
      phone,
      role: 'guardian',
    }).lean();

    if (!existing) {
      const limitCheck = await checkGuardianLimit(req.schoolId);
      if (!limitCheck.allowed) {
        return res.status(403).json({ success: false, error: limitCheck.error });
      }
    }

    const result = await findOrCreateGuardian(
      req.schoolId,
      phone,
      nameOverride?.trim() || student.guardianName || student.fatherName || 'Guardian'
    );
    if (!result?.user) {
      return res.status(400).json({ success: false, error: 'Invalid guardian phone number' });
    }

    await linkStudent(result.user._id, student._id);

    if (!student.guardianPhone && phone) {
      await Student.updateOne({ _id: student._id }, { $set: { guardianPhone: phone } });
    }

    const userObj = result.user.toObject ? result.user.toObject() : result.user;
    delete userObj.passwordHash;

    res.status(201).json({
      success: true,
      created: result.created,
      data: userObj,
      message: result.created
        ? 'Guardian account created and linked. Credentials sent via SMS.'
        : 'Existing guardian linked to this student.',
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// DELETE /api/students/:id — Permanent delete (admin-only, cascades related records)
router.delete('/:id', requireRole('admin'), async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, error: 'Invalid student id' });
    }
    const schoolId = new mongoose.Types.ObjectId(req.schoolId);
    const studentId = new mongoose.Types.ObjectId(req.params.id);

    const student = await Student.findOne({ _id: studentId, school_id: schoolId }).lean();
    if (!student) {
      return res.status(404).json({ success: false, error: 'Student not found' });
    }

    const { confirmName } = req.body || {};
    if (
      confirmName !== undefined &&
      String(confirmName).trim().toLowerCase() !== student.name.trim().toLowerCase()
    ) {
      return res.status(400).json({
        success: false,
        error: 'Confirmation name does not match the student name.',
      });
    }

    // 1. Find all fees belonging to this student
    const studentFees = await Fee.find({ school_id: schoolId, student_id: studentId }, { _id: 1 }).lean();
    const feeIds = studentFees.map((f) => f._id);

    // 2. Cascade delete related records
    const [paymentsDel, incomeDel, feesDel, attendanceDel, resultsDel] = await Promise.all([
      feeIds.length > 0
        ? FeePayment.deleteMany({ school_id: schoolId, fee_id: { $in: feeIds } })
        : Promise.resolve({ deletedCount: 0 }),
      feeIds.length > 0
        ? Income.deleteMany({ school_id: schoolId, fee_id: { $in: feeIds } })
        : Promise.resolve({ deletedCount: 0 }),
      Fee.deleteMany({ school_id: schoolId, student_id: studentId }),
      Attendance.deleteMany({ school_id: schoolId, student_id: studentId }),
      ExamResult.deleteMany({ school_id: schoolId, student_id: studentId }),
      User.updateMany(
        { school_id: schoolId, student_ids: studentId },
        { $pull: { student_ids: studentId } }
      ),
    ]);

    await Student.deleteOne({ _id: studentId, school_id: schoolId });

    if (student.photoUrl) {
      await deleteR2ImageByUrl(student.photoUrl);
    }

    res.json({
      success: true,
      data: {
        _id: req.params.id,
        deleted: true,
        deletedCounts: {
          fees: feesDel.deletedCount || 0,
          payments: paymentsDel.deletedCount || 0,
          income: incomeDel.deletedCount || 0,
          attendance: attendanceDel.deletedCount || 0,
          results: resultsDel.deletedCount || 0,
        },
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
