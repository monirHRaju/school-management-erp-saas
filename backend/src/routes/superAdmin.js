const express = require('express');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const SuperAdmin = require('../models/SuperAdmin');
const School = require('../models/School');
const User = require('../models/User');
const Student = require('../models/Student');
const Fee = require('../models/Fee');
const FeePayment = require('../models/FeePayment');
const Income = require('../models/Income');
const Transaction = require('../models/Transaction');
const Attendance = require('../models/Attendance');
const Exam = require('../models/Exam');
const ExamResult = require('../models/ExamResult');
const GradeScale = require('../models/GradeScale');
const ResultSettings = require('../models/ResultSettings');
const Homework = require('../models/Homework');
const Holiday = require('../models/Holiday');
const SchoolNotice = require('../models/SchoolNotice');
const SmsLog = require('../models/SmsLog');
const AcademicConfig = require('../models/AcademicConfig');
const AcademicClass = require('../models/AcademicClass');
const AcademicSession = require('../models/AcademicSession');
const AcademicSection = require('../models/AcademicSection');
const AcademicSubject = require('../models/AcademicSubject');
const AcademicShift = require('../models/AcademicShift');
const AcademicGroup = require('../models/AcademicGroup');
const SubscriptionPlan = require('../models/SubscriptionPlan');
const SmsOrder = require('../models/SmsOrder');
const Notice = require('../models/Notice');
const superAdminAuth = require('../middleware/superAdminAuth');
const { invalidateSchoolCache, invalidateAllCaches } = require('../services/entitlements');
const { LIMIT_KEYS } = require('../config/subscriptionConfig');

const router = express.Router();

const SA_SECRET = () => process.env.JWT_SUPER_ADMIN_SECRET || process.env.JWT_SECRET;

// POST /api/super-admin/login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ success: false, error: 'Email and password required' });
    }
    const admin = await SuperAdmin.findOne({ email: email.trim().toLowerCase() }).select('+passwordHash');
    if (!admin || !(await bcrypt.compare(password, admin.passwordHash))) {
      return res.status(401).json({ success: false, error: 'Invalid credentials' });
    }
    const token = jwt.sign(
      { superAdminId: admin._id.toString(), role: 'super_admin' },
      SA_SECRET(),
      { expiresIn: '8h' }
    );
    const adminObj = admin.toObject();
    delete adminObj.passwordHash;
    res.json({ success: true, data: { token, admin: adminObj } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/super-admin/me
router.get('/me', superAdminAuth, (req, res) => {
  res.json({ success: true, data: { admin: req.superAdmin } });
});

// GET /api/super-admin/stats — overview numbers
router.get('/stats', superAdminAuth, async (req, res) => {
  try {
    const [totalSchools, totalStudents, totalUsers] = await Promise.all([
      School.countDocuments(),
      Student.countDocuments(),
      User.countDocuments(),
    ]);

    const now = new Date();
    const [planBreakdown, statusBreakdown] = await Promise.all([
      School.aggregate([
        { $group: { _id: { $ifNull: ['$plan_slug', 'free'] }, count: { $sum: 1 } } },
      ]),
      School.aggregate([
        { $group: { _id: { $ifNull: ['$subscription_status', 'active'] }, count: { $sum: 1 } } },
      ]),
    ]);
    const planMap = Object.fromEntries(planBreakdown.map((p) => [p._id, p.count]));
    const statusMap = Object.fromEntries(statusBreakdown.map((s) => [s._id, s.count]));

    // Recently registered schools (last 30 days)
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    const newSchools = await School.countDocuments({ createdAt: { $gte: thirtyDaysAgo } });

    res.json({
      success: true,
      data: {
        totalSchools,
        totalStudents,
        totalUsers,
        newSchoolsLast30Days: newSchools,
        planBreakdown: planMap,
        statusBreakdown: statusMap,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/super-admin/schools — list all schools with basic info
router.get('/schools', superAdminAuth, async (req, res) => {
  try {
    const { page = 1, limit = 20, search = '' } = req.query;
    const pageNum = Math.max(1, parseInt(page) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit) || 20));

    const match = search
      ? { $or: [{ name: { $regex: search, $options: 'i' } }, { slug: { $regex: search, $options: 'i' } }] }
      : {};

    const total = await School.countDocuments(match);
    const schools = await School.find(match)
      .sort({ createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum)
      .lean();

    // Attach user and student counts per school
    const schoolIds = schools.map((s) => s._id);
    const [userCounts, studentCounts] = await Promise.all([
      User.aggregate([
        { $match: { school_id: { $in: schoolIds } } },
        { $group: { _id: '$school_id', count: { $sum: 1 } } },
      ]),
      Student.aggregate([
        { $match: { school_id: { $in: schoolIds } } },
        { $group: { _id: '$school_id', count: { $sum: 1 } } },
      ]),
    ]);

    const userMap = Object.fromEntries(userCounts.map((u) => [u._id.toString(), u.count]));
    const studentMap = Object.fromEntries(studentCounts.map((s) => [s._id.toString(), s.count]));

    const enriched = schools.map((s) => ({
      ...s,
      userCount: userMap[s._id.toString()] || 0,
      studentCount: studentMap[s._id.toString()] || 0,
    }));

    res.json({
      success: true,
      data: enriched,
      total,
      page: pageNum,
      totalPages: Math.ceil(total / limitNum),
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/super-admin/schools/:id — school detail with users
router.get('/schools/:id', superAdminAuth, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, error: 'Invalid school id' });
    }
    const school = await School.findById(req.params.id).lean();
    if (!school) return res.status(404).json({ success: false, error: 'School not found' });

    const [users, studentCount] = await Promise.all([
      User.find({ school_id: school._id }).select('-passwordHash').lean(),
      Student.countDocuments({ school_id: school._id }),
    ]);

    res.json({ success: true, data: { school, users, studentCount } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// PUT /api/super-admin/schools/:id — update subscription plan / expiry / name / contact
router.put('/schools/:id', superAdminAuth, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, error: 'Invalid school id' });
    }
    const { name, contact, plan_slug, subscription_expiry, settings } = req.body;
    const update = {};
    if (name !== undefined) update.name = name;
    if (contact !== undefined) update.contact = contact;
    if (plan_slug !== undefined) update.plan_slug = plan_slug;
    if (subscription_expiry !== undefined) update.subscription_expiry = subscription_expiry;
    if (settings !== undefined) update.settings = settings;

    const school = await School.findByIdAndUpdate(req.params.id, update, { new: true, runValidators: true });
    if (!school) return res.status(404).json({ success: false, error: 'School not found' });
    invalidateSchoolCache(req.params.id);
    res.json({ success: true, data: school });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/super-admin/schools/:id/reset-password — reset a user's password
router.post('/schools/:id/reset-password', superAdminAuth, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, error: 'Invalid school id' });
    }
    const { userId, newPassword } = req.body;
    if (!userId || !newPassword) {
      return res.status(400).json({ success: false, error: 'userId and newPassword required' });
    }
    if (newPassword.length < 6) {
      return res.status(400).json({ success: false, error: 'Password must be at least 6 characters' });
    }
    const user = await User.findOne({ _id: userId, school_id: req.params.id }).select('+passwordHash');
    if (!user) return res.status(404).json({ success: false, error: 'User not found in this school' });

    user.passwordHash = newPassword; // pre-save hook will hash it
    await user.save();
    res.json({ success: true, message: 'Password reset successfully' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/super-admin/schools — create a new school + admin user
router.post('/schools', superAdminAuth, async (req, res) => {
  try {
    const { schoolName, slug, contact, plan_slug, subscription_plan, subscription_expiry, adminName, adminEmail, adminPassword } = req.body;
    if (!schoolName || !slug || !adminName || !adminEmail || !adminPassword) {
      return res.status(400).json({ success: false, error: 'schoolName, slug, adminName, adminEmail, adminPassword required' });
    }
    const existing = await School.findOne({ slug: slug.trim().toLowerCase() });
    if (existing) return res.status(400).json({ success: false, error: 'Slug already taken' });

    const school = await School.create({
      name: schoolName.trim(),
      slug: slug.trim().toLowerCase(),
      contact: contact?.trim(),
      plan_slug: (plan_slug || subscription_plan || 'free').toLowerCase(),
      subscription_status: 'active',
      subscription_started_at: new Date(),
      subscription_expiry: subscription_expiry || undefined,
    });

    const user = await User.create({
      school_id: school._id,
      email: adminEmail.trim().toLowerCase(),
      passwordHash: adminPassword,
      name: adminName.trim(),
      role: 'admin',
    });

    const userObj = user.toObject();
    delete userObj.passwordHash;
    res.status(201).json({ success: true, data: { school, admin: userObj } });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(400).json({ success: false, error: 'Email already registered for this school' });
    }
    res.status(500).json({ success: false, error: err.message });
  }
});

// DELETE /api/super-admin/schools/:id — permanently delete school and all data
router.delete('/schools/:id', superAdminAuth, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, error: 'Invalid school id' });
    }
    const school = await School.findById(req.params.id);
    if (!school) return res.status(404).json({ success: false, error: 'School not found' });

    const sid = school._id;
    await Promise.all([
      User.deleteMany({ school_id: sid }),
      Student.deleteMany({ school_id: sid }),
      Fee.deleteMany({ school_id: sid }),
      FeePayment.deleteMany({ school_id: sid }),
      Income.deleteMany({ school_id: sid }),
      Transaction.deleteMany({ school_id: sid }),
      Attendance.deleteMany({ school_id: sid }),
      Exam.deleteMany({ school_id: sid }),
      ExamResult.deleteMany({ school_id: sid }),
      GradeScale.deleteMany({ school_id: sid }),
      ResultSettings.deleteMany({ school_id: sid }),
      Homework.deleteMany({ school_id: sid }),
      Holiday.deleteMany({ school_id: sid }),
      SchoolNotice.deleteMany({ school_id: sid }),
      SmsLog.deleteMany({ school_id: sid }),
      SmsOrder.deleteMany({ school_id: sid }),
      AcademicConfig.deleteMany({ school_id: sid }),
      AcademicClass.deleteMany({ school_id: sid }),
      AcademicSession.deleteMany({ school_id: sid }),
      AcademicSection.deleteMany({ school_id: sid }),
      AcademicSubject.deleteMany({ school_id: sid }),
      AcademicShift.deleteMany({ school_id: sid }),
      AcademicGroup.deleteMany({ school_id: sid }),
      Notice.deleteMany({ target: sid.toString() }),
      School.findByIdAndDelete(sid),
    ]);
    invalidateSchoolCache(sid);

    res.json({ success: true, message: 'School and all associated data deleted' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// PUT /api/super-admin/me/password — change own password
router.put('/me/password', superAdminAuth, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ success: false, error: 'currentPassword and newPassword required' });
    }
    if (newPassword.length < 8) {
      return res.status(400).json({ success: false, error: 'New password must be at least 8 characters' });
    }
    const admin = await SuperAdmin.findById(req.superAdmin._id).select('+passwordHash');
    if (!(await bcrypt.compare(currentPassword, admin.passwordHash))) {
      return res.status(401).json({ success: false, error: 'Current password is incorrect' });
    }
    admin.passwordHash = newPassword;
    await admin.save();
    res.json({ success: true, message: 'Password changed successfully' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ─── Subscription Plans ─────────────────────────────────────────────────────

// GET /api/super-admin/plans — list all plans
router.get('/plans', superAdminAuth, async (req, res) => {
  try {
    const plans = await SubscriptionPlan.find().sort({ order: 1 }).lean();
    res.json({ success: true, data: plans });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/super-admin/plans — create a plan
router.post('/plans', superAdminAuth, async (req, res) => {
  try {
    const {
      name,
      slug,
      description,
      badgeText,
      price,
      currency,
      pricing,
      trialDays,
      gracePeriodDays,
      monthlyBonusSms,
      maxStudents,
      maxAdmins,
      limits,
      features,
      settingDefaults,
      isActive,
      isPublic,
      order,
      mostPopular,
    } = req.body;
    if (!name || !slug) {
      return res.status(400).json({ success: false, error: 'name and slug are required' });
    }
    const monthlyPrice = pricing?.monthly ?? price ?? 0;
    const resolvedCurrency = pricing?.currency || currency || 'BDT';
    const resolvedMaxStudents = limits?.maxStudents ?? maxStudents ?? 50;
    const resolvedMaxStaff = limits?.maxStaff ?? maxAdmins ?? 1;

    const plan = await SubscriptionPlan.create({
      name,
      slug,
      description: description ?? '',
      badgeText: badgeText ?? '',
      price: monthlyPrice,
      currency: resolvedCurrency,
      pricing: {
        monthly: monthlyPrice,
        yearly: pricing?.yearly ?? monthlyPrice * 10,
        currency: resolvedCurrency,
      },
      trialDays: trialDays ?? 0,
      gracePeriodDays: gracePeriodDays ?? 7,
      monthlyBonusSms: monthlyBonusSms ?? 0,
      maxStudents: resolvedMaxStudents,
      maxAdmins: resolvedMaxStaff,
      limits: {
        ...(limits || {}),
        maxStudents: resolvedMaxStudents,
        maxStaff: resolvedMaxStaff,
      },
      features,
      settingDefaults,
      isActive: isActive ?? true,
      isPublic: isPublic ?? true,
      order: order ?? 0,
      mostPopular: mostPopular ?? false,
    });
    invalidateAllCaches();
    res.status(201).json({ success: true, data: plan });
  } catch (err) {
    if (err.code === 11000) return res.status(400).json({ success: false, error: 'Plan slug already exists' });
    res.status(500).json({ success: false, error: err.message });
  }
});

// PUT /api/super-admin/plans/:id — update a plan
router.put('/plans/:id', superAdminAuth, async (req, res) => {
  try {
    const {
      name,
      description,
      badgeText,
      price,
      currency,
      pricing,
      trialDays,
      gracePeriodDays,
      monthlyBonusSms,
      maxStudents,
      maxAdmins,
      limits,
      features,
      settingDefaults,
      isActive,
      isPublic,
      order,
      mostPopular,
    } = req.body;
    const existing = await SubscriptionPlan.findById(req.params.id);
    if (!existing) return res.status(404).json({ success: false, error: 'Plan not found' });

    if (name !== undefined) existing.name = name;
    if (description !== undefined) existing.description = description;
    if (badgeText !== undefined) existing.badgeText = badgeText;
    if (trialDays !== undefined) existing.trialDays = Number(trialDays);
    if (gracePeriodDays !== undefined) existing.gracePeriodDays = Number(gracePeriodDays);
    if (monthlyBonusSms !== undefined) existing.monthlyBonusSms = Number(monthlyBonusSms);
    if (isActive !== undefined) existing.isActive = isActive;
    if (isPublic !== undefined) existing.isPublic = isPublic;
    if (order !== undefined) existing.order = Number(order);
    if (mostPopular !== undefined) existing.mostPopular = mostPopular;

    if (pricing !== undefined) {
      existing.pricing = { ...(existing.pricing?.toObject?.() || existing.pricing || {}), ...pricing };
      if (pricing.monthly !== undefined) existing.price = Number(pricing.monthly);
      if (pricing.currency !== undefined) existing.currency = pricing.currency;
    } else {
      if (price !== undefined) {
        existing.price = Number(price);
        existing.pricing.monthly = Number(price);
      }
      if (currency !== undefined) {
        existing.currency = currency;
        existing.pricing.currency = currency;
      }
    }

    if (limits !== undefined) {
      existing.limits = { ...(existing.limits?.toObject?.() || existing.limits || {}), ...limits };
      if (limits.maxStudents !== undefined) existing.maxStudents = Number(limits.maxStudents);
      if (limits.maxStaff !== undefined) existing.maxAdmins = Number(limits.maxStaff);
    } else {
      if (maxStudents !== undefined) {
        existing.maxStudents = Number(maxStudents);
        existing.limits.maxStudents = Number(maxStudents);
      }
      if (maxAdmins !== undefined) {
        existing.maxAdmins = Number(maxAdmins);
        existing.limits.maxStaff = Number(maxAdmins);
      }
    }

    if (features !== undefined) {
      existing.features = { ...(existing.features?.toObject?.() || existing.features || {}), ...features };
    }
    if (settingDefaults !== undefined) {
      existing.settingDefaults = { ...(existing.settingDefaults?.toObject?.() || existing.settingDefaults || {}), ...settingDefaults };
    }

    const plan = await existing.save();
    invalidateAllCaches();
    res.json({ success: true, data: plan });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// DELETE /api/super-admin/plans/:id — delete a plan
router.delete('/plans/:id', superAdminAuth, async (req, res) => {
  try {
    const plan = await SubscriptionPlan.findByIdAndDelete(req.params.id);
    if (!plan) return res.status(404).json({ success: false, error: 'Plan not found' });
    invalidateAllCaches();
    res.json({ success: true, message: 'Plan deleted' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// PUT /api/super-admin/schools/:id/plan — update school's subscription plan
router.put('/schools/:id/plan', superAdminAuth, async (req, res) => {
  try {
    const { plan_slug, subscription_expiry, billing_cycle, subscription_status, grace_period_ends_at } = req.body;
    if (!plan_slug) return res.status(400).json({ success: false, error: 'plan_slug required' });

    const plan = await SubscriptionPlan.findOne({ slug: plan_slug.toLowerCase() });
    if (!plan) return res.status(404).json({ success: false, error: 'Plan not found' });

    const update = {
      plan_slug: plan.slug,
      subscription_expiry: subscription_expiry || null,
    };
    if (billing_cycle !== undefined) update.billing_cycle = billing_cycle;
    if (subscription_status !== undefined) update.subscription_status = subscription_status;
    if (grace_period_ends_at !== undefined) update.grace_period_ends_at = grace_period_ends_at || null;

    const school = await School.findByIdAndUpdate(req.params.id, update, { new: true, runValidators: true });
    if (!school) return res.status(404).json({ success: false, error: 'School not found' });
    invalidateSchoolCache(req.params.id);
    res.json({ success: true, data: school });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// PUT /api/super-admin/schools/:id/limits — manually override school's usage limits
router.put('/schools/:id/limits', superAdminAuth, async (req, res) => {
  try {
    const body = req.body || {};
    const custom_limits = {};

    for (const key of LIMIT_KEYS) {
      if (body[key] !== undefined) {
        custom_limits[key] = body[key] === null || body[key] === '' ? null : Number(body[key]);
      }
    }
    // Keep legacy maxAdmins aligned with maxStaff
    if (body.maxAdmins !== undefined && body.maxStaff === undefined) {
      const val = body.maxAdmins === null || body.maxAdmins === '' ? null : Number(body.maxAdmins);
      custom_limits.maxAdmins = val;
      custom_limits.maxStaff = val;
    } else if (body.maxStaff !== undefined) {
      custom_limits.maxAdmins = custom_limits.maxStaff;
    }

    const school = await School.findByIdAndUpdate(req.params.id, { $set: { custom_limits } }, { new: true });
    if (!school) return res.status(404).json({ success: false, error: 'School not found' });
    invalidateSchoolCache(req.params.id);
    res.json({ success: true, data: school });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ─── SMS Orders ─────────────────────────────────────────────────────────────

// GET /api/super-admin/sms-orders — list all orders (filterable by status)
router.get('/sms-orders', superAdminAuth, async (req, res) => {
  try {
    const { status, page = 1, limit = 20 } = req.query;
    const pageNum = Math.max(1, parseInt(page) || 1);
    const limitNum = Math.min(50, Math.max(1, parseInt(limit) || 20));

    const filter = {};
    if (status && ['pending', 'approved', 'rejected'].includes(status)) filter.status = status;

    const total = await SmsOrder.countDocuments(filter);
    const orders = await SmsOrder.find(filter)
      .sort({ createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum)
      .lean();

    // Attach school names
    const schoolIds = [...new Set(orders.map((o) => o.school_id.toString()))];
    const schools = await School.find({ _id: { $in: schoolIds } }).select('name slug').lean();
    const schoolMap = Object.fromEntries(schools.map((s) => [s._id.toString(), s]));

    const enriched = orders.map((o) => ({
      ...o,
      school: schoolMap[o.school_id.toString()] || null,
    }));

    res.json({ success: true, data: enriched, total, page: pageNum, totalPages: Math.ceil(total / limitNum) });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// PUT /api/super-admin/sms-orders/:id/approve (atomic pending -> approved transition)
router.put('/sms-orders/:id/approve', superAdminAuth, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, error: 'Invalid order id' });
    }

    const order = await SmsOrder.findOneAndUpdate(
      { _id: req.params.id, status: 'pending' },
      { $set: { status: 'approved' } },
      { new: true }
    );

    if (!order) {
      const existing = await SmsOrder.findById(req.params.id).select('status').lean();
      if (!existing) return res.status(404).json({ success: false, error: 'Order not found' });
      return res.status(400).json({ success: false, error: `Order is already ${existing.status}` });
    }

    await School.findByIdAndUpdate(order.school_id, { $inc: { sms_balance: order.sms_count } });
    invalidateSchoolCache(order.school_id);

    await Notice.create({
      title: 'SMS ব্যালেন্স যোগ হয়েছে',
      message: `${order.sms_count} SMS ব্যালেন্স যোগ করা হয়েছে (ম্যানুয়াল পেমেন্ট অনুমোদিত)। অর্ডার আইডি: ${order._id}`,
      target: order.school_id.toString(),
      type: 'auto',
      from: 'system',
    });

    res.json({ success: true, data: order });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// PUT /api/super-admin/sms-orders/:id/reject (atomic pending -> rejected transition)
router.put('/sms-orders/:id/reject', superAdminAuth, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, error: 'Invalid order id' });
    }

    const { reason } = req.body;
    const order = await SmsOrder.findOneAndUpdate(
      { _id: req.params.id, status: 'pending' },
      { $set: { status: 'rejected', reject_reason: reason || null } },
      { new: true }
    );

    if (!order) {
      const existing = await SmsOrder.findById(req.params.id).select('status').lean();
      if (!existing) return res.status(404).json({ success: false, error: 'Order not found' });
      return res.status(400).json({ success: false, error: `Order is already ${existing.status}` });
    }

    await Notice.create({
      title: 'SMS অর্ডার প্রত্যাখ্যাত',
      message: `আপনার ${order.sms_count} SMS অর্ডার প্রত্যাখ্যান করা হয়েছে।${reason ? ` কারণ: ${reason}` : ''}`,
      target: order.school_id.toString(),
      type: 'auto',
      from: 'system',
    });

    res.json({ success: true, data: order });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/super-admin/schools/:id/sms-balance — manually add SMS balance
router.post('/schools/:id/sms-balance', superAdminAuth, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, error: 'Invalid school id' });
    }
    const { count } = req.body;
    const smsCount = parseInt(count);
    if (!smsCount || smsCount <= 0) {
      return res.status(400).json({ success: false, error: 'count must be a positive number' });
    }

    const school = await School.findByIdAndUpdate(
      req.params.id,
      { $inc: { sms_balance: smsCount } },
      { new: true }
    );
    if (!school) return res.status(404).json({ success: false, error: 'School not found' });
    invalidateSchoolCache(req.params.id);

    await Notice.create({
      title: 'SMS ব্যালেন্স যোগ হয়েছে',
      message: `${smsCount} SMS ব্যালেন্স সুপার অ্যাডমিন দ্বারা যোগ করা হয়েছে।`,
      target: school._id.toString(),
      type: 'auto',
      from: 'system',
    });

    res.json({ success: true, data: { sms_balance: school.sms_balance } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ─── Notices ────────────────────────────────────────────────────────────────

// GET /api/super-admin/notices — all notices
router.get('/notices', superAdminAuth, async (req, res) => {
  try {
    const { page = 1, limit = 20 } = req.query;
    const pageNum = Math.max(1, parseInt(page) || 1);
    const limitNum = Math.min(50, Math.max(1, parseInt(limit) || 20));

    const total = await Notice.countDocuments();
    const notices = await Notice.find()
      .sort({ createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum)
      .lean();

    res.json({ success: true, data: notices, total, page: pageNum, totalPages: Math.ceil(total / limitNum) });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/super-admin/notices — create manual notice
router.post('/notices', superAdminAuth, async (req, res) => {
  try {
    const { title, message, target } = req.body;
    if (!title || !message) {
      return res.status(400).json({ success: false, error: 'title and message are required' });
    }

    const notice = await Notice.create({
      title,
      message,
      target: target || 'all',
      type: 'manual',
      from: 'super_admin',
    });

    res.status(201).json({ success: true, data: notice });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// DELETE /api/super-admin/notices/:id
router.delete('/notices/:id', superAdminAuth, async (req, res) => {
  try {
    const notice = await Notice.findByIdAndDelete(req.params.id);
    if (!notice) return res.status(404).json({ success: false, error: 'Notice not found' });
    res.json({ success: true, message: 'Notice deleted' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
