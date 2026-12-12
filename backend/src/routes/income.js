const express = require('express');
const mongoose = require('mongoose');
const Income = require('../models/Income');
const authMiddleware = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');
const { requireActiveTenant } = require('../middleware/planGate');

const router = express.Router();
router.use(authMiddleware);
router.use(requireActiveTenant());
router.use(requireRole('admin', 'staff', 'accountant'));

const { INCOME_CATEGORIES } = require('../models/Income');

// GET /api/income — list income records for reports (filter by from, to, category, student_id, page, limit)
router.get('/', async (req, res) => {
  try {
    const schoolId = new mongoose.Types.ObjectId(req.schoolId);
    const { from, to, category, student_id: studentIdParam, page = 1, limit = 50 } = req.query;

    const match = { school_id: schoolId };

    if (from && typeof from === 'string' && from.trim()) {
      const fromDate = new Date(from.trim());
      if (isNaN(fromDate.getTime())) {
        return res.status(400).json({ success: false, error: 'Invalid from date' });
      }
      match.date = match.date || {};
      match.date.$gte = fromDate;
    }
    if (to && typeof to === 'string' && to.trim()) {
      const toStr = to.trim();
      const toDate = new Date(toStr);
      if (isNaN(toDate.getTime())) {
        return res.status(400).json({ success: false, error: 'Invalid to date' });
      }
      if (/^\d{4}-\d{2}-\d{2}$/.test(toStr)) {
        toDate.setUTCHours(23, 59, 59, 999);
      }
      match.date = match.date || {};
      match.date.$lte = toDate;
    }
    if (category && INCOME_CATEGORIES.includes(category)) {
      match.category = category;
    }
    if (studentIdParam) {
      if (!mongoose.isValidObjectId(studentIdParam)) {
        return res.status(400).json({ success: false, error: 'Invalid student_id' });
      }
      match.student_id = new mongoose.Types.ObjectId(studentIdParam);
    }

    const pageNum = Math.max(1, parseInt(String(page), 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(String(limit), 10) || 50));
    const skip = (pageNum - 1) * limitNum;

    const [data, total] = await Promise.all([
      Income.find(match)
        .populate('student_id', 'name class section rollNo')
        .populate('created_by', 'name')
        .sort({ date: -1, createdAt: -1 })
        .skip(skip)
        .limit(limitNum)
        .lean(),
      Income.countDocuments(match),
    ]);

    res.json({ success: true, data, total });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
