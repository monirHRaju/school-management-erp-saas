const express = require('express');
const mongoose = require('mongoose');
const router = express.Router();
const Exam = require('../models/Exam');
const authMiddleware = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');
const { requireActiveTenant, requireFeature, checkQuota } = require('../middleware/planGate');

router.use(authMiddleware);
router.use(requireActiveTenant());
router.use(requireFeature('examsAndResults'));

const canRead = requireRole('admin', 'staff', 'teacher');
const canWrite = requireRole('admin', 'staff');

// GET /api/exams
router.get('/', canRead, async (req, res) => {
  try {
    const { session, class: cls, status, q } = req.query;
    const filter = { school_id: req.user.school_id };
    if (session) filter.session = session;
    if (cls) filter.class = cls;
    if (status) filter.status = status;
    if (q) filter.name = { $regex: q, $options: 'i' };

    const exams = await Exam.find(filter).sort({ createdAt: -1 });
    res.json({ success: true, data: exams });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/exams
router.post('/', canWrite, async (req, res) => {
  try {
    const { name, session, class: cls, term, examDate, status } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ success: false, message: 'Exam name is required' });
    }
    const quota = await checkQuota(req.schoolId, 'examsPerSession', 1);
    if (!quota.allowed) {
      return res.status(403).json({
        success: false,
        code: quota.code,
        metric: quota.metric,
        error: quota.error,
        message: quota.error,
      });
    }
    const exam = await Exam.create({
      school_id: req.user.school_id,
      name: name.trim(),
      session: session || '',
      class: cls || '',
      term: term || '',
      examDate: examDate || null,
      status: status || 'active',
    });
    res.status(201).json({ success: true, data: exam });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// PATCH /api/exams/:id
router.patch('/:id', canWrite, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid exam id' });
    }
    const exam = await Exam.findOne({ _id: req.params.id, school_id: req.user.school_id });
    if (!exam) return res.status(404).json({ success: false, message: 'Exam not found' });

    const fields = ['name', 'session', 'term', 'examDate', 'status'];
    fields.forEach((f) => {
      if (req.body[f] !== undefined) exam[f] = req.body[f];
    });
    if (req.body.class !== undefined) exam.class = req.body.class;
    if (req.body.name) exam.name = req.body.name.trim();

    await exam.save();
    res.json({ success: true, data: exam });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// DELETE /api/exams/:id
router.delete('/:id', requireRole('admin'), async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid exam id' });
    }
    const exam = await Exam.findOneAndDelete({ _id: req.params.id, school_id: req.user.school_id });
    if (!exam) return res.status(404).json({ success: false, message: 'Exam not found' });
    res.json({ success: true, message: 'Exam deleted' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
