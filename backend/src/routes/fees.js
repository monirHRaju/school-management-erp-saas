const express = require('express');
const mongoose = require('mongoose');
const Fee = require('../models/Fee');
const FeePayment = require('../models/FeePayment');
const FeePaymentRequest = require('../models/FeePaymentRequest');
const Income = require('../models/Income');
const Transaction = require('../models/Transaction');
const Student = require('../models/Student');
const authMiddleware = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');
const { notifyFeeGenerated, notifyPaymentReceived } = require('../services/notifications');
const { requireActiveTenant, requireFeature } = require('../middleware/planGate');
const { getTenantEntitlements } = require('../services/entitlements');

const router = express.Router();
router.use(authMiddleware);
router.use(requireActiveTenant());
router.use(requireRole('admin', 'accountant', 'staff'));


// Legacy fee_type to category (for reading old records)
const FEE_TYPE_TO_CATEGORY = {
  monthly: 'student_fee',
  admission: 'other',
  exam: 'exam_fee',
  book: 'book_sales',
  other: 'other',
};

function normalizeFee(fee) {
  if (!fee) return fee;
  const category = fee.category || FEE_TYPE_TO_CATEGORY[fee.fee_type] || 'other';
  return { ...fee, category };
}

function buildCategoryMatch(categoryParam) {
  if (!categoryParam || typeof categoryParam !== 'string' || !categoryParam.trim()) return null;
  const cat = categoryParam.trim();
  // Legacy mapping: if category matches a canonical value, also match old fee_type values
  const legacyKeys = Object.keys(FEE_TYPE_TO_CATEGORY).filter((k) => FEE_TYPE_TO_CATEGORY[k] === cat);
  if (legacyKeys.length === 0) return { category: cat };
  return { $or: [{ category: cat }, { fee_type: { $in: legacyKeys } }] };
}

// GET /api/fees — list fees with filters; supports pagination via page & limit params
router.get('/', async (req, res) => {
  try {
    const schoolId = new mongoose.Types.ObjectId(req.schoolId);
    const { month, status, class: classFilter, student_id: studentIdParam, category: categoryParam, page, limit } = req.query;

    const pageNum = Math.max(1, parseInt(page) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit) || 20));

    const match = { school_id: schoolId };
    if (month && typeof month === 'string' && month.trim()) {
      match.month = month.trim();
    }
    if (status && ['unpaid', 'partial', 'paid'].includes(status)) {
      match.status = status;
    }
    const categoryMatch = buildCategoryMatch(categoryParam);
    if (categoryMatch) Object.assign(match, categoryMatch);
    if (studentIdParam && mongoose.isValidObjectId(studentIdParam)) {
      match.student_id = new mongoose.Types.ObjectId(studentIdParam);
    }

    if (classFilter && typeof classFilter === 'string' && classFilter.trim() && !match.student_id) {
      const studentIds = await Student.find(
        { school_id: schoolId, class: classFilter.trim() },
        { _id: 1 }
      ).lean();
      match.student_id = { $in: studentIds.map((s) => s._id) };
    }

    // Summary aggregation over full result set (not affected by pagination)
    const summaryAgg = await Fee.aggregate([
      { $match: match },
      {
        $group: {
          _id: null,
          totalDue: { $sum: { $cond: [{ $in: ['$status', ['unpaid', 'partial']] }, '$due_amount', 0] } },
          unpaidCount: { $sum: { $cond: [{ $in: ['$status', ['unpaid', 'partial']] }, 1, 0] } },
        },
      },
    ]);
    const summary = summaryAgg[0]
      ? { totalDue: summaryAgg[0].totalDue, unpaidCount: summaryAgg[0].unpaidCount }
      : { totalDue: 0, unpaidCount: 0 };

    const total = await Fee.countDocuments(match);

    const fees = await Fee.find(match)
      .populate('student_id', 'name class section rollNo studentId')
      .sort({ month: -1, category: 1, createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum)
      .lean();

    res.json({
      success: true,
      data: fees.map(normalizeFee),
      summary,
      total,
      page: pageNum,
      totalPages: Math.ceil(total / limitNum),
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── GET /api/fees/payment-requests — list guardian payment verification requests ──
router.get('/payment-requests', async (req, res) => {
  try {
    const schoolId = new mongoose.Types.ObjectId(req.schoolId);
    const { status } = req.query;
    const filter = { school_id: schoolId };
    if (status && ['pending', 'approved', 'rejected'].includes(status)) {
      filter.status = status;
    }

    const [requests, pendingCount] = await Promise.all([
      FeePaymentRequest.find(filter)
        .populate('student_id', 'name class section rollNo studentId')
        .populate('fee_id', 'category month total_fee paid_amount due_amount status description')
        .populate('guardian_id', 'name phone')
        .populate('reviewedBy', 'name')
        .sort({ createdAt: -1 })
        .limit(100)
        .lean(),
      FeePaymentRequest.countDocuments({ school_id: schoolId, status: 'pending' }),
    ]);

    res.json({ success: true, data: requests, pendingCount });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── POST /api/fees/payment-requests/:id/approve ───────────────────────────────
router.post('/payment-requests/:id/approve', requireRole('admin', 'accountant'), async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, error: 'Invalid request id' });
    }
    const schoolId = new mongoose.Types.ObjectId(req.schoolId);
    const pr = await FeePaymentRequest.findOne({ _id: req.params.id, school_id: schoolId });
    if (!pr) return res.status(404).json({ success: false, error: 'Payment request not found' });
    if (pr.status !== 'pending') {
      return res.status(400).json({ success: false, error: `Request is already ${pr.status}` });
    }

    const noteParts = [
      `${String(pr.paymentMethod || 'online').toUpperCase()} TrxID: ${pr.transactionId}`,
      pr.senderPhone ? `From: ${pr.senderPhone}` : '',
      pr.note || '',
    ].filter(Boolean);

    const result = await collectSingleFeePayment({
      schoolId,
      feeId: pr.fee_id,
      amount: pr.amount,
      discount: 0,
      note: noteParts.join(' · '),
      userId: req.user._id,
    });

    if (!result.ok) {
      return res.status(result.status).json({ success: false, error: result.error });
    }

    pr.status = 'approved';
    pr.reviewedBy = req.user._id;
    pr.reviewedAt = new Date();
    pr.feePaymentId = result.feePayment._id;
    await pr.save();

    res.json({
      success: true,
      data: {
        request: pr,
        fee: result.fee,
        feePayment: result.feePayment,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ── POST /api/fees/payment-requests/:id/reject ────────────────────────────────
router.post('/payment-requests/:id/reject', requireRole('admin', 'accountant'), async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, error: 'Invalid request id' });
    }
    const schoolId = new mongoose.Types.ObjectId(req.schoolId);
    const pr = await FeePaymentRequest.findOne({ _id: req.params.id, school_id: schoolId });
    if (!pr) return res.status(404).json({ success: false, error: 'Payment request not found' });
    if (pr.status !== 'pending') {
      return res.status(400).json({ success: false, error: `Request is already ${pr.status}` });
    }

    pr.status = 'rejected';
    pr.rejectionReason = String(req.body?.reason || '').trim();
    pr.reviewedBy = req.user._id;
    pr.reviewedAt = new Date();
    await pr.save();

    res.json({ success: true, data: pr });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/fees/generate-month — create/update monthly student_fee for all active students
router.post('/generate-month', requireFeature('bulkFeeGeneration'), requireRole('admin', 'accountant'), async (req, res) => {
  try {
    const schoolId = new mongoose.Types.ObjectId(req.schoolId);
    const { month, invoiceDate } = req.body;
    if (!month || typeof month !== 'string' || !/^\d{4}-\d{2}$/.test(month.trim())) {
      return res.status(400).json({ success: false, error: 'month required (YYYY-MM)' });
    }
    const monthStr = month.trim();
    const createdAtDate = invoiceDate ? new Date(invoiceDate) : undefined;

    const students = await Student.find(
      { school_id: schoolId, status: 'active' },
      { _id: 1, monthlyFee: 1 }
    ).lean();

    const existingFees = await Fee.find({
      school_id: schoolId,
      student_id: { $in: students.map((s) => s._id) },
      $or: [{ category: 'student_fee' }, { fee_type: 'monthly' }],
      month: monthStr,
    }).lean();
    const existingMap = new Map(existingFees.map((f) => [f.student_id.toString(), f]));

    let created = 0;
    let updated = 0;
    const ops = [];
    const description = `${monthStr} Student Fee`;

    for (const stu of students) {
      const totalFee = typeof stu.monthlyFee === 'number' && stu.monthlyFee >= 0 ? stu.monthlyFee : 0;
      const existing = existingMap.get(stu._id.toString());
      if (existing) {
        const paid = existing.paid_amount || 0;
        const discount = existing.discount_amount || 0;
        const due = Math.max(0, totalFee - paid - discount);
        const status = due <= 0 ? 'paid' : (paid > 0 || discount > 0) ? 'partial' : 'unpaid';
        ops.push({
          updateOne: {
            filter: { _id: existing._id },
            update: {
              $set: {
                category: 'student_fee',
                total_fee: totalFee,
                due_amount: due,
                status,
                description,
              },
            },
          },
        });
        updated += 1;
      } else {
        const due = Math.max(0, totalFee);
        const feeData = {
          school_id: schoolId,
          student_id: stu._id,
          category: 'student_fee',
          month: monthStr,
          description,
          total_fee: totalFee,
          paid_amount: 0,
          discount_amount: 0,
          due_amount: due,
          status: due <= 0 ? 'paid' : 'unpaid',
        };
        if (createdAtDate) feeData.createdAt = createdAtDate;
        ops.push({ insertOne: { document: feeData } });
        created += 1;
      }
    }

    if (ops.length > 0) {
      await Fee.bulkWrite(ops);
    }

    res.json({
      success: true,
      data: { month: monthStr, created, updated, totalStudents: students.length },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/fees/generate-year — create/update monthly student_fee for full year
router.post('/generate-year', requireFeature('bulkFeeGeneration'), requireRole('admin', 'accountant'), async (req, res) => {
  try {
    const schoolId = new mongoose.Types.ObjectId(req.schoolId);
    const { year } = req.body;
    const y = year != null ? Number(year) : new Date().getFullYear();
    if (isNaN(y) || y < 2000 || y > 2100) {
      return res.status(400).json({ success: false, error: 'year required (e.g. 2025)' });
    }

    const students = await Student.find(
      { school_id: schoolId, status: 'active' },
      { _id: 1, monthlyFee: 1 }
    ).lean();

    const months = Array.from({ length: 12 }, (_, i) => `${y}-${String(i + 1).padStart(2, '0')}`);
    const existingFees = await Fee.find({
      school_id: schoolId,
      student_id: { $in: students.map((s) => s._id) },
      $or: [{ category: 'student_fee' }, { fee_type: 'monthly' }],
      month: { $in: months },
    }).lean();
    const existingMap = new Map(existingFees.map((f) => [`${f.student_id.toString()}_${f.month}`, f]));

    let totalCreated = 0;
    let totalUpdated = 0;
    const ops = [];

    for (const monthStr of months) {
      const description = `${monthStr} Student Fee`;
      for (const stu of students) {
        const totalFee = typeof stu.monthlyFee === 'number' && stu.monthlyFee >= 0 ? stu.monthlyFee : 0;
        const existing = existingMap.get(`${stu._id.toString()}_${monthStr}`);
        if (existing) {
          const paid = existing.paid_amount || 0;
          const discount = existing.discount_amount || 0;
          const due = Math.max(0, totalFee - paid - discount);
          const status = due <= 0 ? 'paid' : (paid > 0 || discount > 0) ? 'partial' : 'unpaid';
          ops.push({
            updateOne: {
              filter: { _id: existing._id },
              update: { $set: { category: 'student_fee', total_fee: totalFee, due_amount: due, status, description } },
            },
          });
          totalUpdated += 1;
        } else {
          const due = Math.max(0, totalFee);
          ops.push({
            insertOne: {
              document: {
                school_id: schoolId,
                student_id: stu._id,
                category: 'student_fee',
                month: monthStr,
                description,
                total_fee: totalFee,
                paid_amount: 0,
                discount_amount: 0,
                due_amount: due,
                status: due <= 0 ? 'paid' : 'unpaid',
              },
            },
          });
          totalCreated += 1;
        }
      }
    }

    if (ops.length > 0) {
      await Fee.bulkWrite(ops);
    }

    res.json({
      success: true,
      data: { year: y, created: totalCreated, updated: totalUpdated, totalStudents: students.length },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/fees/batch — batch fee generation by class/section/shift
router.post('/batch', requireFeature('bulkFeeGeneration'), requireRole('admin', 'accountant'), async (req, res) => {
  try {
    const schoolId = new mongoose.Types.ObjectId(req.schoolId);
    const { category, description, month, amount, class: classFilter, section, shift, invoiceDate } = req.body;

    if (!category || typeof category !== 'string' || !category.trim()) {
      return res.status(400).json({ success: false, error: 'category is required' });
    }
    if (!classFilter || typeof classFilter !== 'string' || !classFilter.trim()) {
      return res.status(400).json({ success: false, error: 'class is required for batch fee generation' });
    }
    const numAmount = Number(amount);
    if (isNaN(numAmount) || numAmount <= 0) {
      return res.status(400).json({ success: false, error: 'amount must be a positive number' });
    }

    const createdAtDate = invoiceDate ? new Date(invoiceDate) : undefined;

    const studentFilter = { school_id: schoolId, status: 'active', class: classFilter.trim() };
    if (section && typeof section === 'string' && section.trim()) studentFilter.section = section.trim();
    if (shift && typeof shift === 'string' && shift.trim()) studentFilter.shift = shift.trim();

    const monthStr = typeof month === 'string' ? month.trim() : '';
    const cat = category.trim();
    const descStr = typeof description === 'string' && description.trim()
      ? description.trim()
      : monthStr ? `${monthStr} ${cat}` : cat;

    const students = await Student.find(studentFilter, { _id: 1 }).lean();
    if (students.length === 0) {
      return res.status(404).json({ success: false, error: 'No active students found for the selected class/section/shift' });
    }

    const created = [];
    for (const stu of students) {
      const feeData = {
        school_id: schoolId,
        student_id: stu._id,
        category: cat,
        month: monthStr,
        description: descStr,
        total_fee: numAmount,
        paid_amount: 0,
        discount_amount: 0,
        due_amount: numAmount,
        status: 'unpaid',
      };
      if (createdAtDate) feeData.createdAt = createdAtDate;
      const fee = await Fee.create(feeData);
      created.push(fee._id);
    }

    res.status(201).json({
      success: true,
      data: { created: created.length, class: classFilter.trim(), section: section?.trim() || null, shift: shift?.trim() || null },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/fees/additional — create additional fee(s): single student or all students
router.post('/additional', requireRole('admin', 'accountant'), async (req, res) => {
  try {
    const schoolId = new mongoose.Types.ObjectId(req.schoolId);
    const { category, description, month, amount, student_id: studentIdParam, for_all_students, invoiceDate } = req.body;

    if (!category || typeof category !== 'string' || !category.trim()) {
      return res.status(400).json({ success: false, error: 'category is required' });
    }
    const numAmount = Number(amount);
    if (isNaN(numAmount) || numAmount <= 0) {
      return res.status(400).json({ success: false, error: 'amount must be a positive number' });
    }

    const monthStr = typeof month === 'string' ? month.trim() : '';
    const descStr = typeof description === 'string' ? description.trim() : (monthStr ? `${monthStr} ${category}` : category);
    const createdAtDate = invoiceDate ? new Date(invoiceDate) : undefined;

    let students;
    if (for_all_students) {
      students = await Student.find({ school_id: schoolId, status: 'active' }, { _id: 1 }).lean();
    } else {
      if (!studentIdParam || !mongoose.isValidObjectId(studentIdParam)) {
        return res.status(400).json({ success: false, error: 'student_id is required when not for_all_students' });
      }
      const student = await Student.findOne({
        _id: new mongoose.Types.ObjectId(studentIdParam),
        school_id: schoolId,
      }).lean();
      if (!student) return res.status(404).json({ success: false, error: 'Student not found' });
      students = [student];
    }

    const created = [];
    for (const stu of students) {
      const feeData = {
        school_id: schoolId,
        student_id: stu._id,
        category,
        month: monthStr,
        description: descStr,
        total_fee: numAmount,
        paid_amount: 0,
        discount_amount: 0,
        due_amount: numAmount,
        status: 'unpaid',
      };
      if (createdAtDate) feeData.createdAt = createdAtDate;
      const fee = await Fee.create(feeData);
      created.push(fee._id);
    }

    const populated = await Fee.find({ _id: { $in: created } })
      .populate('student_id', 'name class section rollNo studentId')
      .lean();

    // Send SMS for individual fees (skip bulk to avoid SMS flood)
    if (!for_all_students && students.length === 1) {
      notifyFeeGenerated(schoolId, students[0]._id, numAmount, monthStr, descStr).catch(() => {});
    }

    res.status(201).json({
      success: true,
      data: populated.map(normalizeFee),
      count: created.length,
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Legacy: POST /api/fees/one-time — keep for backward compat; maps fee_type to category
router.post('/one-time', requireRole('admin', 'accountant'), async (req, res) => {
  try {
    const schoolId = new mongoose.Types.ObjectId(req.schoolId);
    const { student_id, fee_type, amount } = req.body;
    if (!student_id || !fee_type || amount === undefined || amount === null) {
      return res.status(400).json({ success: false, error: 'student_id, fee_type, and amount are required' });
    }
    if (!mongoose.isValidObjectId(student_id)) {
      return res.status(400).json({ success: false, error: 'Invalid student_id' });
    }
    const categoryMap = { admission: 'other', exam: 'exam_fee', book: 'book_sales', other: 'other' };
    const category = categoryMap[fee_type] || 'other';
    const numAmount = Number(amount);
    if (isNaN(numAmount) || numAmount <= 0) {
      return res.status(400).json({ success: false, error: 'amount must be a positive number' });
    }

    const student = await Student.findOne({
      _id: new mongoose.Types.ObjectId(student_id),
      school_id: schoolId,
    }).lean();
    if (!student) return res.status(404).json({ success: false, error: 'Student not found' });

    const fee = await Fee.create({
      school_id: schoolId,
      student_id: student._id,
      category,
      month: '',
      description: typeof req.body.description === 'string' ? req.body.description.trim() : `${fee_type} fee`,
      total_fee: numAmount,
      paid_amount: 0,
      discount_amount: 0,
      due_amount: numAmount,
      status: 'unpaid',
    });

    const populated = await Fee.findById(fee._id)
      .populate('student_id', 'name class section rollNo studentId')
      .lean();

    res.status(201).json({ success: true, data: normalizeFee(populated) });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Shared helper to validate and execute a single fee collection atomically
async function collectSingleFeePayment({
  schoolId,
  userId,
  feeId,
  amount,
  discount = 0,
  note = '',
  paymentDate = new Date(),
  populateFields = 'name class section rollNo studentId',
}) {
  if (!mongoose.isValidObjectId(feeId)) {
    return { ok: false, status: 400, error: 'Invalid fee id' };
  }
  if (amount === undefined || amount === null) {
    return { ok: false, status: 400, error: 'amount is required' };
  }
  const numAmount = Number(amount);
  const numDiscount = Number(discount || 0);
  if (isNaN(numAmount) || numAmount <= 0) {
    return { ok: false, status: 400, error: 'amount must be a positive number' };
  }
  if (isNaN(numDiscount) || numDiscount < 0) {
    return { ok: false, status: 400, error: 'discount cannot be negative' };
  }

  const fee = await Fee.findOne({ _id: feeId, school_id: schoolId });
  if (!fee) {
    return { ok: false, status: 404, error: 'Fee record not found' };
  }

  const totalFee = fee.total_fee || 0;
  const paidBefore = fee.paid_amount || 0;
  const discountBefore = fee.discount_amount || 0;
  const currentDue = Math.max(0, totalFee - paidBefore - discountBefore);

  if (fee.status === 'paid' || currentDue <= 0) {
    return { ok: false, status: 400, error: 'Fee is already fully paid' };
  }
  if (numAmount + numDiscount > currentDue) {
    return {
      ok: false,
      status: 400,
      error: `Payment (${numAmount}) plus discount (${numDiscount}) cannot exceed due amount (${currentDue})`,
    };
  }

  const ent = await getTenantEntitlements(schoolId);
  const effectiveSettings = ent?.effectiveSettings || {};
  if (effectiveSettings.allowPartialPayments === false && (numAmount + numDiscount < currentDue)) {
    return {
      ok: false,
      status: 400,
      error: `Partial payments are disabled in school settings. Full due amount (${currentDue}) is required.`,
    };
  }

  const newPaid = paidBefore + numAmount;
  const newDiscount = discountBefore + numDiscount;
  const newDue = Math.max(0, totalFee - newPaid - newDiscount);
  const newStatus = newDue <= 0 ? 'paid' : 'partial';

  // Atomic update guarded against concurrent double-pay
  const updatedDoc = await Fee.findOneAndUpdate(
    {
      _id: fee._id,
      school_id: schoolId,
      due_amount: { $gte: numAmount + numDiscount },
      status: { $ne: 'paid' },
    },
    {
      $set: {
        paid_amount: newPaid,
        discount_amount: newDiscount,
        due_amount: newDue,
        status: newStatus,
      },
    },
    { new: true }
  );

  if (!updatedDoc) {
    return {
      ok: false,
      status: 400,
      error: 'Payment amount plus discount exceeds current due amount or fee is already paid',
    };
  }

  const feePayment = await FeePayment.create({
    school_id: schoolId,
    fee_id: fee._id,
    amount: numAmount,
    discount: numDiscount,
    note: typeof note === 'string' ? note.trim() : '',
    payment_date: paymentDate,
    created_by: userId,
  });

  const category = fee.category || FEE_TYPE_TO_CATEGORY[fee.fee_type] || 'other';
  if (effectiveSettings.autoIncomeOnFeePayment !== false) {
    await Income.create({
      school_id: schoolId,
      category,
      amount: numAmount,
      student_id: fee.student_id,
      fee_id: fee._id,
      date: paymentDate,
      created_by: userId,
    });
  }

  const updatedFee = await Fee.findById(fee._id)
    .populate('student_id', populateFields)
    .lean();

  notifyPaymentReceived(schoolId, fee.student_id, numAmount, null, category).catch(() => {});

  return {
    ok: true,
    fee: normalizeFee(updatedFee),
    feePayment: {
      _id: feePayment._id,
      amount: feePayment.amount,
      discount: feePayment.discount,
      note: feePayment.note,
      payment_date: feePayment.payment_date,
    },
  };
}

// POST /api/fees/collect-multi — collect payments for multiple fees at once; returns all payments + fees
router.post('/collect-multi', requireRole('admin', 'accountant'), async (req, res) => {
  try {
    const schoolId = new mongoose.Types.ObjectId(req.schoolId);
    const userId = req.user._id;
    const { items, payment_date } = req.body;

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, error: 'items array is required' });
    }

    // Pre-validate all items before applying changes so no partial writes occur on bad input
    for (const item of items) {
      const { fee_id, amount, discount = 0 } = item || {};
      if (!mongoose.isValidObjectId(fee_id)) {
        return res.status(400).json({ success: false, error: 'Invalid fee_id in items' });
      }
      const numAmount = Number(amount);
      const numDiscount = Number(discount || 0);
      if (isNaN(numAmount) || numAmount <= 0) {
        return res.status(400).json({ success: false, error: 'Each item must have a positive amount' });
      }
      if (isNaN(numDiscount) || numDiscount < 0) {
        return res.status(400).json({ success: false, error: 'discount cannot be negative' });
      }
      const fee = await Fee.findOne({ _id: fee_id, school_id: schoolId }).lean();
      if (!fee) {
        return res.status(404).json({ success: false, error: `Fee not found: ${fee_id}` });
      }
      const totalFee = fee.total_fee || 0;
      const currentDue = Math.max(0, totalFee - (fee.paid_amount || 0) - (fee.discount_amount || 0));
      if (fee.status === 'paid' || currentDue <= 0) {
        return res.status(400).json({ success: false, error: 'One or more fees are already fully paid' });
      }
      if (numAmount + numDiscount > currentDue) {
        return res.status(400).json({
          success: false,
          error: `Payment (${numAmount}) plus discount (${numDiscount}) cannot exceed due amount (${currentDue})`,
        });
      }
    }

    const paymentDate = payment_date ? new Date(payment_date) : new Date();
    const results = [];

    for (const item of items) {
      const { fee_id, amount, discount = 0, note = '' } = item;
      const outcome = await collectSingleFeePayment({
        schoolId,
        userId,
        feeId: fee_id,
        amount,
        discount,
        note,
        paymentDate,
        populateFields: 'name class section rollNo studentId fatherName guardianName guardianPhone',
      });
      if (!outcome.ok) {
        return res.status(outcome.status).json({ success: false, error: outcome.error });
      }
      results.push({
        fee: outcome.fee,
        payment: outcome.feePayment,
      });
    }

    const totalAmount = results.reduce((s, r) => s + r.payment.amount, 0);
    res.status(201).json({ success: true, data: { results, totalAmount, count: results.length } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/fees/:id/history — payment history for a fee
router.get('/:id/history', async (req, res) => {
  try {
    const schoolId = new mongoose.Types.ObjectId(req.schoolId);
    const feeId = req.params.id;
    if (!mongoose.isValidObjectId(feeId)) {
      return res.status(400).json({ success: false, error: 'Invalid fee id' });
    }

    const fee = await Fee.findOne({ _id: feeId, school_id: schoolId }).lean();
    if (!fee) return res.status(404).json({ success: false, error: 'Fee not found' });

    const payments = await FeePayment.find({ fee_id: feeId, school_id: schoolId })
      .populate('created_by', 'name')
      .sort({ payment_date: -1, createdAt: -1 })
      .lean();

    res.json({ success: true, data: payments });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// DELETE /api/fees/:id — delete a fee (and its payments + related income) e.g. if created by mistake
router.delete('/:id', requireRole('admin', 'accountant'), async (req, res) => {
  try {
    const schoolId = new mongoose.Types.ObjectId(req.schoolId);
    const feeId = req.params.id;
    if (!mongoose.isValidObjectId(feeId)) {
      return res.status(400).json({ success: false, error: 'Invalid fee id' });
    }

    const fee = await Fee.findOne({ _id: feeId, school_id: schoolId });
    if (!fee) return res.status(404).json({ success: false, error: 'Fee not found' });

    await FeePayment.deleteMany({ fee_id: feeId, school_id: schoolId });
    await Income.deleteMany({ fee_id: feeId, school_id: schoolId });
    await Fee.deleteOne({ _id: feeId, school_id: schoolId });

    res.json({ success: true, data: { deleted: true } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/fees/:id/collect — collect payment: amount, optional discount, note; create FeePayment + Income
router.post('/:id/collect', requireRole('admin', 'accountant'), async (req, res) => {
  try {
    const schoolId = new mongoose.Types.ObjectId(req.schoolId);
    const userId = req.user._id;
    const feeId = req.params.id;
    const { amount, discount = 0, note = '', payment_date } = req.body;
    const paymentDate = payment_date ? new Date(payment_date) : new Date();

    const outcome = await collectSingleFeePayment({
      schoolId,
      userId,
      feeId,
      amount,
      discount,
      note,
      paymentDate,
    });

    if (!outcome.ok) {
      return res.status(outcome.status).json({ success: false, error: outcome.error });
    }

    res.status(201).json({
      success: true,
      data: {
        fee: outcome.fee,
        feePayment: outcome.feePayment,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Legacy: POST /api/fees/:id/pay — backward compat; same as collect with amount only
router.post('/:id/pay', requireRole('admin', 'accountant'), async (req, res) => {
  try {
    const schoolId = new mongoose.Types.ObjectId(req.schoolId);
    const userId = req.user._id;
    const feeId = req.params.id;
    const { amount, payment_date } = req.body;
    const paymentDate = payment_date ? new Date(payment_date) : new Date();

    const outcome = await collectSingleFeePayment({
      schoolId,
      userId,
      feeId,
      amount,
      discount: 0,
      note: '',
      paymentDate,
    });

    if (!outcome.ok) {
      return res.status(outcome.status).json({ success: false, error: outcome.error });
    }

    res.status(201).json({
      success: true,
      data: {
        fee: outcome.fee,
        feePayment: outcome.feePayment,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/fees/pay — record payment by student_id + month (legacy; for monthly/student_fee)
router.post('/pay', requireRole('admin', 'accountant'), async (req, res) => {
  try {
    const schoolId = new mongoose.Types.ObjectId(req.schoolId);
    const userId = req.user._id;
    const { student_id, month, amount } = req.body;
    if (!student_id || !month || amount === undefined || amount === null) {
      return res.status(400).json({
        success: false,
        error: 'student_id, month, and amount are required',
      });
    }
    if (!mongoose.isValidObjectId(student_id)) {
      return res.status(400).json({ success: false, error: 'Invalid student_id' });
    }
    const numAmount = Number(amount);
    if (isNaN(numAmount) || numAmount <= 0) {
      return res.status(400).json({ success: false, error: 'amount must be a positive number' });
    }
    const monthStr = String(month).trim();
    if (!/^\d{4}-\d{2}$/.test(monthStr)) {
      return res.status(400).json({ success: false, error: 'month must be YYYY-MM' });
    }

    const fee = await Fee.findOne({
      school_id: schoolId,
      student_id: new mongoose.Types.ObjectId(student_id),
      $or: [{ category: 'student_fee' }, { fee_type: 'monthly' }],
      month: monthStr,
    }).lean();
    if (!fee) {
      return res.status(404).json({
        success: false,
        error: 'Fee record not found for this student and month. Generate the month first.',
      });
    }

    const outcome = await collectSingleFeePayment({
      schoolId,
      userId,
      feeId: fee._id,
      amount: numAmount,
      discount: 0,
      note: '',
    });

    if (!outcome.ok) {
      return res.status(outcome.status).json({ success: false, error: outcome.error });
    }

    res.status(201).json({
      success: true,
      data: {
        fee: outcome.fee,
        feePayment: outcome.feePayment,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
