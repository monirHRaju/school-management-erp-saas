const express = require('express');
const mongoose = require('mongoose');
const Income = require('../models/Income');
const Transaction = require('../models/Transaction');
const authMiddleware = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');
const { requireActiveTenant, requireFeature } = require('../middleware/planGate');

const router = express.Router();
router.use(authMiddleware);
router.use(requireActiveTenant());
router.use(requireRole('admin', 'accountant'));

const EXPENSE_CATEGORIES = [
  'Teachers Salary',
  'Rents',
  'Hospitality',
  'Printing',
  'Stationary',
  'Furniture',
  'Repair',
  'Entertainment',
  'Advertisement',
  'Other',
];

const MANUAL_INCOME_CATEGORIES = [
  'Selling Assets',
  'Receive Donation',
  'Other',
];

// Category label helper for income categories
const INCOME_CATEGORY_LABELS = {
  student_fee: 'Student Fee',
  book_sales: 'Book Sales',
  stationery: 'Stationery',
  exam_fee: 'Exam Fee',
  syllabus_fee: 'Syllabus Fee',
  fine: 'Fine',
  other: 'Other',
};

function parseDateRange(from, to) {
  const dateFilter = {};
  let fromDate = null;
  let endDate = null;

  if (from && typeof from === 'string' && from.trim()) {
    fromDate = new Date(from.trim());
    if (isNaN(fromDate.getTime())) {
      return { error: 'Invalid from date' };
    }
    dateFilter.$gte = fromDate;
  }
  if (to && typeof to === 'string' && to.trim()) {
    const toStr = to.trim();
    endDate = new Date(toStr);
    if (isNaN(endDate.getTime())) {
      return { error: 'Invalid to date' };
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(toStr)) {
      endDate.setUTCHours(23, 59, 59, 999);
    } else {
      endDate.setHours(23, 59, 59, 999);
    }
    dateFilter.$lte = endDate;
  }

  return { dateFilter, fromDate, endDate };
}

// GET /api/transactions — merged income + expense ledger sorted by date asc
router.get('/', async (req, res) => {
  try {
    const schoolId = new mongoose.Types.ObjectId(req.schoolId);
    const { from, to } = req.query;

    const { dateFilter, error } = parseDateRange(from, to);
    if (error) {
      return res.status(400).json({ success: false, error });
    }

    const incomeMatch = { school_id: schoolId };
    const expenseMatch = { school_id: schoolId, type: 'expense' };
    const manualIncomeMatch = { school_id: schoolId, type: 'income' };
    if (Object.keys(dateFilter).length > 0) {
      incomeMatch.date = dateFilter;
      expenseMatch.date = dateFilter;
      manualIncomeMatch.date = dateFilter;
    }

    const [incomeRecords, expenseRecords, manualIncomeRecords] = await Promise.all([
      Income.find(incomeMatch)
        .populate('student_id', 'name')
        .sort({ date: 1, createdAt: 1 })
        .lean(),
      Transaction.find(expenseMatch).sort({ date: 1, createdAt: 1 }).lean(),
      Transaction.find(manualIncomeMatch).sort({ date: 1, createdAt: 1 }).lean(),
    ]);

    // Map fee income records to LedgerRow shape
    const incomeRows = incomeRecords.map((r) => {
      const studentName =
        r.student_id && typeof r.student_id === 'object' && r.student_id.name
          ? r.student_id.name
          : null;
      const studentId =
        r.student_id && typeof r.student_id === 'object' && r.student_id._id
          ? r.student_id._id.toString()
          : undefined;
      const catLabel = INCOME_CATEGORY_LABELS[r.category] || r.category;
      return {
        _id: r._id.toString(),
        type: 'income',
        source: 'fee',
        title: studentName ? `${studentName} - ${catLabel}` : catLabel,
        category: catLabel,
        amount: r.amount,
        date: r.date,
        note: r.note || '',
        ...(studentId ? { student_id: studentId } : {}),
      };
    });

    // Map manual income records to LedgerRow shape
    const manualIncomeRows = manualIncomeRecords.map((r) => ({
      _id: r._id.toString(),
      type: 'income',
      source: 'manual_income',
      title: r.title || r.category || 'Income',
      category: r.category || '',
      amount: r.amount,
      date: r.date,
      note: r.note || '',
      ...(r.updated_by ? { isEdited: true } : {}),
    }));

    // Map expense records to LedgerRow shape
    const expenseRows = expenseRecords.map((r) => ({
      _id: r._id.toString(),
      type: 'expense',
      source: 'expense',
      title: r.title || r.category || 'Expense',
      category: r.category || '',
      amount: r.amount,
      date: r.date,
      note: r.note || '',
      ...(r.updated_by ? { isEdited: true } : {}),
    }));

    // Merge and sort by date ascending, then by createdAt
    const merged = [...incomeRows, ...manualIncomeRows, ...expenseRows].sort(
      (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
    );

    res.json({ success: true, data: merged });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/transactions/summary — aggregated totals, previous period comparison, and category breakdowns
router.get('/summary', async (req, res) => {
  try {
    const schoolId = new mongoose.Types.ObjectId(req.schoolId);
    const { from, to } = req.query;

    const { dateFilter, fromDate, endDate, error } = parseDateRange(from, to);
    if (error) {
      return res.status(400).json({ success: false, error });
    }

    const incomeMatch = { school_id: schoolId };
    const txMatch = { school_id: schoolId };
    if (Object.keys(dateFilter).length > 0) {
      incomeMatch.date = dateFilter;
      txMatch.date = dateFilter;
    }

    const [feeByCategory, txByTypeAndCategory] = await Promise.all([
      Income.aggregate([
        { $match: incomeMatch },
        { $group: { _id: '$category', amount: { $sum: '$amount' } } },
      ]),
      Transaction.aggregate([
        { $match: txMatch },
        {
          $group: {
            _id: { type: '$type', category: '$category' },
            amount: { $sum: '$amount' },
          },
        },
      ]),
    ]);

    const incomeCatMap = new Map();
    const expenseCatMap = new Map();
    let totalIncome = 0;
    let totalExpense = 0;

    for (const item of feeByCategory) {
      const label = INCOME_CATEGORY_LABELS[item._id] || item._id || 'Other';
      const amt = item.amount || 0;
      totalIncome += amt;
      incomeCatMap.set(label, (incomeCatMap.get(label) || 0) + amt);
    }

    for (const item of txByTypeAndCategory) {
      const type = item._id?.type;
      const label = item._id?.category || 'Other';
      const amt = item.amount || 0;
      if (type === 'income') {
        totalIncome += amt;
        incomeCatMap.set(label, (incomeCatMap.get(label) || 0) + amt);
      } else if (type === 'expense') {
        totalExpense += amt;
        expenseCatMap.set(label, (expenseCatMap.get(label) || 0) + amt);
      }
    }

    const incomeByCategory = Array.from(incomeCatMap.entries())
      .map(([category, amount]) => ({ category, amount }))
      .sort((a, b) => b.amount - a.amount);

    const expenseByCategory = Array.from(expenseCatMap.entries())
      .map(([category, amount]) => ({ category, amount }))
      .sort((a, b) => b.amount - a.amount);

    let previousPeriod = null;
    if (fromDate && endDate && endDate.getTime() >= fromDate.getTime()) {
      const durationMs = endDate.getTime() - fromDate.getTime();
      const prevEnd = new Date(fromDate.getTime() - 1);
      const prevStart = new Date(prevEnd.getTime() - durationMs);
      const prevDateFilter = { $gte: prevStart, $lte: prevEnd };

      const [prevFeeAgg, prevTxAgg] = await Promise.all([
        Income.aggregate([
          { $match: { school_id: schoolId, date: prevDateFilter } },
          { $group: { _id: null, total: { $sum: '$amount' } } },
        ]),
        Transaction.aggregate([
          { $match: { school_id: schoolId, date: prevDateFilter } },
          { $group: { _id: '$type', total: { $sum: '$amount' } } },
        ]),
      ]);

      let prevIncome = prevFeeAgg[0]?.total || 0;
      let prevExpense = 0;
      for (const row of prevTxAgg) {
        if (row._id === 'income') prevIncome += row.total || 0;
        if (row._id === 'expense') prevExpense += row.total || 0;
      }

      previousPeriod = {
        from: prevStart.toISOString(),
        to: prevEnd.toISOString(),
        totalIncome: prevIncome,
        totalExpense: prevExpense,
        netBalance: prevIncome - prevExpense,
      };
    }

    res.json({
      success: true,
      data: {
        totalIncome,
        totalExpense,
        netBalance: totalIncome - totalExpense,
        incomeByCategory,
        expenseByCategory,
        previousPeriod,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/transactions/expense — add a new expense
router.post('/expense', requireFeature('incomeExpenseTracking'), async (req, res) => {
  try {
    const schoolId = new mongoose.Types.ObjectId(req.schoolId);
    const { date, title, category, amount, note } = req.body;

    if (!date || !title || !String(title).trim() || !category || amount == null) {
      return res.status(400).json({ success: false, error: 'date, title, category, and amount are required' });
    }
    if (!category || typeof category !== 'string' || !category.trim()) {
      return res.status(400).json({ success: false, error: 'category is required' });
    }
    const numAmount = Number(amount);
    if (isNaN(numAmount) || numAmount <= 0) {
      return res.status(400).json({ success: false, error: 'amount must be a positive number' });
    }
    const parsedDate = new Date(date);
    if (isNaN(parsedDate.getTime())) {
      return res.status(400).json({ success: false, error: 'Invalid date' });
    }

    const tx = await Transaction.create({
      school_id: schoolId,
      type: 'expense',
      title: String(title).trim(),
      category: String(category).trim(),
      amount: numAmount,
      date: parsedDate,
      note: note ? String(note).trim() : '',
    });

    res.status(201).json({
      success: true,
      data: {
        _id: tx._id.toString(),
        type: 'expense',
        source: 'expense',
        title: tx.title,
        category: tx.category,
        amount: tx.amount,
        date: tx.date,
        note: tx.note,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// PUT /api/transactions/expense/:id — update an existing expense
router.put('/expense/:id', requireFeature('incomeExpenseTracking'), async (req, res) => {
  try {
    const schoolId = new mongoose.Types.ObjectId(req.schoolId);
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ success: false, error: 'Invalid id' });
    }

    const { date, title, category, amount, note } = req.body;
    if (!date || !title || !String(title).trim() || !category || amount == null) {
      return res.status(400).json({ success: false, error: 'date, title, category, and amount are required' });
    }
    if (!category || typeof category !== 'string' || !category.trim()) {
      return res.status(400).json({ success: false, error: 'category is required' });
    }
    const numAmount = Number(amount);
    if (isNaN(numAmount) || numAmount <= 0) {
      return res.status(400).json({ success: false, error: 'amount must be a positive number' });
    }
    const parsedDate = new Date(date);
    if (isNaN(parsedDate.getTime())) {
      return res.status(400).json({ success: false, error: 'Invalid date' });
    }

    const tx = await Transaction.findOne({
      _id: new mongoose.Types.ObjectId(id),
      school_id: schoolId,
      type: 'expense',
    });

    if (!tx) {
      return res.status(404).json({ success: false, error: 'Expense not found' });
    }
    if (tx.related_fee_id) {
      return res.status(400).json({ success: false, error: 'Fee-linked records cannot be edited' });
    }

    tx.title = String(title).trim();
    tx.category = String(category).trim();
    tx.amount = numAmount;
    tx.date = parsedDate;
    tx.note = note != null ? String(note).trim() : '';
    if (req.user?._id) tx.updated_by = req.user._id;
    await tx.save();

    res.json({
      success: true,
      data: {
        _id: tx._id.toString(),
        type: 'expense',
        source: 'expense',
        title: tx.title,
        category: tx.category,
        amount: tx.amount,
        date: tx.date,
        note: tx.note,
        isEdited: true,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// DELETE /api/transactions/expense/:id — delete an expense
router.delete('/expense/:id', requireFeature('incomeExpenseTracking'), async (req, res) => {
  try {
    const schoolId = new mongoose.Types.ObjectId(req.schoolId);
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ success: false, error: 'Invalid id' });
    }

    const tx = await Transaction.findOneAndDelete({
      _id: new mongoose.Types.ObjectId(id),
      school_id: schoolId,
      type: 'expense',
    });

    if (!tx) {
      return res.status(404).json({ success: false, error: 'Expense not found' });
    }

    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/transactions/income — add a manual income entry
router.post('/income', requireFeature('incomeExpenseTracking'), async (req, res) => {
  try {
    const schoolId = new mongoose.Types.ObjectId(req.schoolId);
    const { date, title, category, amount, note } = req.body;

    if (!date || !title || !String(title).trim() || !category || amount == null) {
      return res.status(400).json({ success: false, error: 'date, title, category, and amount are required' });
    }
    if (!category || typeof category !== 'string' || !category.trim()) {
      return res.status(400).json({ success: false, error: 'category is required' });
    }
    const numAmount = Number(amount);
    if (isNaN(numAmount) || numAmount <= 0) {
      return res.status(400).json({ success: false, error: 'amount must be a positive number' });
    }
    const parsedDate = new Date(date);
    if (isNaN(parsedDate.getTime())) {
      return res.status(400).json({ success: false, error: 'Invalid date' });
    }

    const tx = await Transaction.create({
      school_id: schoolId,
      type: 'income',
      title: String(title).trim(),
      category: String(category).trim(),
      amount: numAmount,
      date: parsedDate,
      note: note ? String(note).trim() : '',
    });

    res.status(201).json({
      success: true,
      data: {
        _id: tx._id.toString(),
        type: 'income',
        source: 'manual_income',
        title: tx.title,
        category: tx.category,
        amount: tx.amount,
        date: tx.date,
        note: tx.note,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// PUT /api/transactions/income/:id — update a manual income entry
router.put('/income/:id', requireFeature('incomeExpenseTracking'), async (req, res) => {
  try {
    const schoolId = new mongoose.Types.ObjectId(req.schoolId);
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ success: false, error: 'Invalid id' });
    }

    const { date, title, category, amount, note } = req.body;
    if (!date || !title || !String(title).trim() || !category || amount == null) {
      return res.status(400).json({ success: false, error: 'date, title, category, and amount are required' });
    }
    if (!category || typeof category !== 'string' || !category.trim()) {
      return res.status(400).json({ success: false, error: 'category is required' });
    }
    const numAmount = Number(amount);
    if (isNaN(numAmount) || numAmount <= 0) {
      return res.status(400).json({ success: false, error: 'amount must be a positive number' });
    }
    const parsedDate = new Date(date);
    if (isNaN(parsedDate.getTime())) {
      return res.status(400).json({ success: false, error: 'Invalid date' });
    }

    const objId = new mongoose.Types.ObjectId(id);
    const tx = await Transaction.findOne({
      _id: objId,
      school_id: schoolId,
      type: 'income',
    });

    if (!tx) {
      // Check if it is a fee-sourced income record in Income collection
      const feeInc = await Income.findOne({ _id: objId, school_id: schoolId }).lean();
      if (feeInc) {
        return res.status(400).json({ success: false, error: 'Fee-linked records cannot be edited' });
      }
      return res.status(404).json({ success: false, error: 'Manual income not found' });
    }

    if (tx.related_fee_id) {
      return res.status(400).json({ success: false, error: 'Fee-linked records cannot be edited' });
    }

    tx.title = String(title).trim();
    tx.category = String(category).trim();
    tx.amount = numAmount;
    tx.date = parsedDate;
    tx.note = note != null ? String(note).trim() : '';
    if (req.user?._id) tx.updated_by = req.user._id;
    await tx.save();

    res.json({
      success: true,
      data: {
        _id: tx._id.toString(),
        type: 'income',
        source: 'manual_income',
        title: tx.title,
        category: tx.category,
        amount: tx.amount,
        date: tx.date,
        note: tx.note,
        isEdited: true,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// DELETE /api/transactions/income/:id — delete a manual income entry
router.delete('/income/:id', requireFeature('incomeExpenseTracking'), async (req, res) => {
  try {
    const schoolId = new mongoose.Types.ObjectId(req.schoolId);
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ success: false, error: 'Invalid id' });
    }

    const tx = await Transaction.findOneAndDelete({
      _id: new mongoose.Types.ObjectId(id),
      school_id: schoolId,
      type: 'income',
    });

    if (!tx) {
      return res.status(404).json({ success: false, error: 'Manual income not found' });
    }

    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
