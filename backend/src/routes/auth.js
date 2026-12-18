const express = require('express');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const School = require('../models/School');
const User = require('../models/User');
const authMiddleware = require('../middleware/auth');
const { normalizePhone } = require('../services/guardianService');
const { getTenantEntitlements } = require('../services/entitlements');
const { validateSchoolSlug } = require('../utils/reservedSlugs');

const router = express.Router();

// POST /api/auth/register — create school + admin user
// Public registration always starts on the default 'free' plan (never trusts client-supplied plan)
router.post('/register', async (req, res) => {
  try {
    const { schoolName, slug, contact, name, email, password, phone } = req.body;
    if (!schoolName || !slug || !name || !email || !password) {
      return res.status(400).json({
        success: false,
        error: 'Missing required fields: schoolName, slug, name, email, password',
      });
    }
    const slugCheck = validateSchoolSlug(slug);
    if (!slugCheck.valid) {
      return res.status(400).json({ success: false, error: slugCheck.error });
    }
    const existingSchool = await School.findOne({ slug: slugCheck.slug });
    if (existingSchool) {
      return res.status(400).json({ success: false, error: 'School slug already taken' });
    }
    const school = await School.create({
      name: schoolName.trim(),
      slug: slugCheck.slug,
      contact: contact ? contact.trim() : undefined,
      plan_slug: 'free',
      subscription_status: 'active',
      subscription_started_at: new Date(),
    });
    const user = await User.create({
      school_id: school._id,
      email: email.trim().toLowerCase(),
      passwordHash: password,
      name: name.trim(),
      phone: phone ? phone.trim() : undefined,
      role: 'admin',
    });
    const token = jwt.sign(
      { userId: user._id.toString(), schoolId: school._id.toString() },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
    );
    const userObj = user.toObject();
    delete userObj.passwordHash;
    res.status(201).json({
      success: true,
      data: {
        token,
        user: userObj,
        school: {
          _id: school._id,
          name: school.name,
          slug: school.slug,
          plan_slug: school.plan_slug,
          subscription_status: school.subscription_status,
        },
      },
    });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(400).json({ success: false, error: 'Email already in use' });
    }
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/auth/login — login with email+password or phone+password
router.post('/login', async (req, res) => {
  try {
    const { email, phone, password } = req.body;
    if ((!email && !phone) || !password) {
      return res.status(400).json({
        success: false,
        error: 'Missing required fields: (email or phone) and password',
      });
    }

    let user;
    if (phone) {
      // Phone-based login (guardians and any user with phone)
      const normalized = normalizePhone(phone);
      if (!normalized) {
        return res.status(400).json({ success: false, error: 'Invalid phone number format' });
      }
      user = await User.findOne({ phone: normalized }).select('+passwordHash');
    } else {
      user = await User.findOne({ email: email.trim().toLowerCase() }).select('+passwordHash');
    }

    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      return res.status(401).json({ success: false, error: 'Invalid credentials' });
    }
    if (user.status === 'inactive') {
      return res.status(401).json({ success: false, error: 'Account is inactive. Contact your admin.' });
    }
    const school = await School.findById(user.school_id);
    if (!school) {
      return res.status(401).json({ success: false, error: 'School not found' });
    }
    if (school.subscription_status === 'suspended') {
      return res.status(403).json({
        success: false,
        code: 'TENANT_SUSPENDED',
        error: school.suspension_reason
          ? `School account is suspended: ${school.suspension_reason}`
          : 'School account is suspended. Please contact support.',
      });
    }
    const token = jwt.sign(
      { userId: user._id.toString(), schoolId: school._id.toString() },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
    );
    const userObj = user.toObject();
    delete userObj.passwordHash;
    res.json({
      success: true,
      data: {
        token,
        user: userObj,
        school: {
          _id: school._id,
          name: school.name,
          slug: school.slug,
          plan_slug: school.plan_slug || 'free',
          subscription_status: school.subscription_status || 'active',
        },
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/auth/me — current user + school + resolved entitlements (protected)
router.get('/me', authMiddleware, async (req, res) => {
  try {
    const [school, ent] = await Promise.all([
      School.findById(req.schoolId).select('name slug plan_slug subscription_status').lean(),
      getTenantEntitlements(req.schoolId),
    ]);
    res.json({
      success: true,
      data: {
        user: req.user,
        school: school || { _id: req.schoolId },
        entitlements: ent
          ? {
              plan_slug: ent.plan_slug,
              plan_name: ent.plan?.name || ent.plan_slug,
              billing_cycle: ent.billing_cycle,
              status: ent.status,
              isSuspended: ent.isSuspended,
              isExpired: ent.isExpired,
              isInGracePeriod: ent.isInGracePeriod,
              isReadOnly: ent.isReadOnly,
              daysLeft: ent.daysLeft,
              graceDaysLeft: ent.graceDaysLeft,
              subscription_expiry: ent.subscription_expiry,
              grace_period_ends_at: ent.grace_period_ends_at,
              limits: ent.limits,
              features: ent.features,
              effectiveSettings: ent.effectiveSettings,
              settingLocks: ent.settingLocks,
            }
          : null,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
