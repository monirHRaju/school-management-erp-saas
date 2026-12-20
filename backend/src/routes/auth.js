const express = require('express');
const crypto = require('crypto');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const School = require('../models/School');
const User = require('../models/User');
const authMiddleware = require('../middleware/auth');
const { normalizePhone } = require('../services/guardianService');
const { sendSMS } = require('../services/sms');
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
    const { email, phone, password, schoolId } = req.body;
    if ((!email && !phone) || !password) {
      return res.status(400).json({
        success: false,
        error: 'Missing required fields: (email or phone) and password',
      });
    }

    let user;
    let school;

    if (phone) {
      const normalized = normalizePhone(phone);
      if (!normalized) {
        return res.status(400).json({ success: false, error: 'Invalid phone number format' });
      }
      const query = { phone: normalized };
      if (schoolId) {
        if (!mongoose.isValidObjectId(schoolId)) {
          return res.status(400).json({ success: false, error: 'Invalid schoolId' });
        }
        query.school_id = new mongoose.Types.ObjectId(schoolId);
      }

      const candidates = await User.find(query)
        .select('+passwordHash')
        .populate('school_id', 'name slug plan_slug subscription_status suspension_reason');

      const passwordMatches = [];
      for (const cand of candidates) {
        if (await bcrypt.compare(password, cand.passwordHash)) {
          passwordMatches.push(cand);
        }
      }

      if (passwordMatches.length === 0) {
        return res.status(401).json({ success: false, error: 'Invalid credentials' });
      }

      const activeMatches = passwordMatches.filter((u) => u.status !== 'inactive');
      if (activeMatches.length === 0) {
        return res.status(401).json({ success: false, error: 'Account is inactive. Contact your admin.' });
      }

      if (activeMatches.length > 1) {
        return res.status(409).json({
          success: false,
          code: 'MULTIPLE_SCHOOLS',
          error: 'Multiple schools found for this phone number. Please select your school.',
          schools: activeMatches
            .filter((m) => m.school_id)
            .map((m) => ({
              schoolId: m.school_id._id,
              name: m.school_id.name,
              slug: m.school_id.slug,
            })),
        });
      }

      user = activeMatches[0];
      school = user.school_id;
    } else {
      user = await User.findOne({ email: email.trim().toLowerCase() }).select('+passwordHash');
      if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
        return res.status(401).json({ success: false, error: 'Invalid credentials' });
      }
      if (user.status === 'inactive') {
        return res.status(401).json({ success: false, error: 'Account is inactive. Contact your admin.' });
      }
      school = await School.findById(user.school_id);
    }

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

    // Backfill mustChangePassword if legacy guardian is still using phone number as password
    let needsPasswordChange = Boolean(user.mustChangePassword);
    if (!needsPasswordChange && user.role === 'guardian' && user.phone && password === user.phone) {
      needsPasswordChange = true;
      await User.updateOne({ _id: user._id }, { $set: { mustChangePassword: true } }).catch(() => {});
    }

    const token = jwt.sign(
      { userId: user._id.toString(), schoolId: school._id.toString() },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
    );
    const userObj = user.toObject();
    delete userObj.passwordHash;
    userObj.school_id = school._id;
    userObj.mustChangePassword = needsPasswordChange;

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

// POST /api/auth/forgot-password/request — send SMS OTP to registered phone
router.post('/forgot-password/request', async (req, res) => {
  try {
    const { phone, schoolId } = req.body || {};
    const normalized = normalizePhone(phone);
    if (!normalized) {
      return res.status(400).json({ success: false, error: 'Valid Bangladeshi phone number is required' });
    }

    const query = { phone: normalized, status: { $ne: 'inactive' } };
    if (schoolId) {
      if (!mongoose.isValidObjectId(schoolId)) {
        return res.status(400).json({ success: false, error: 'Invalid schoolId' });
      }
      query.school_id = new mongoose.Types.ObjectId(schoolId);
    }

    const matches = await User.find(query).populate('school_id', 'name slug');
    if (matches.length === 0) {
      return res.status(404).json({ success: false, error: 'No active account found with this phone number' });
    }
    if (matches.length > 1) {
      return res.status(409).json({
        success: false,
        code: 'MULTIPLE_SCHOOLS',
        error: 'Multiple schools found for this phone number. Please select your school.',
        schools: matches
          .filter((m) => m.school_id)
          .map((m) => ({
            schoolId: m.school_id._id,
            name: m.school_id.name,
            slug: m.school_id.slug,
          })),
      });
    }

    const user = matches[0];
    const otp = String(crypto.randomInt(100000, 1000000));
    const resetOtpHash = await bcrypt.hash(otp, 8);
    const resetOtpExpiry = new Date(Date.now() + 10 * 60 * 1000);

    await User.updateOne(
      { _id: user._id },
      { $set: { resetOtpHash, resetOtpExpiry, resetOtpAttempts: 0 } }
    );

    const schoolName = user.school_id?.name || 'School';
    const smsRes = await sendSMS(
      normalized,
      `${schoolName} পাসওয়ার্ড রিসেট OTP: ${otp}। এটি ১০ মিনিটের জন্য বৈধ।`
    );

    if (process.env.SMS_TOKEN && !smsRes.success) {
      return res.status(502).json({ success: false, error: 'Failed to send OTP SMS. Please try again later.' });
    }

    res.json({
      success: true,
      message: 'OTP sent to your registered phone number.',
      smsSent: Boolean(smsRes.success),
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/auth/forgot-password/reset — verify OTP and set new password
router.post('/forgot-password/reset', async (req, res) => {
  try {
    const { phone, otp, newPassword, schoolId } = req.body || {};
    const normalized = normalizePhone(phone);
    if (!normalized) {
      return res.status(400).json({ success: false, error: 'Valid phone number is required' });
    }
    if (!otp || !String(otp).trim()) {
      return res.status(400).json({ success: false, error: 'OTP is required' });
    }
    if (!newPassword || String(newPassword).length < 6) {
      return res.status(400).json({ success: false, error: 'New password must be at least 6 characters' });
    }

    const query = { phone: normalized, status: { $ne: 'inactive' } };
    if (schoolId) {
      if (!mongoose.isValidObjectId(schoolId)) {
        return res.status(400).json({ success: false, error: 'Invalid schoolId' });
      }
      query.school_id = new mongoose.Types.ObjectId(schoolId);
    }

    const matches = await User.find(query).select('+resetOtpHash +resetOtpExpiry +resetOtpAttempts');
    if (matches.length === 0) {
      return res.status(404).json({ success: false, error: 'Account not found' });
    }
    if (matches.length > 1) {
      return res.status(409).json({
        success: false,
        code: 'MULTIPLE_SCHOOLS',
        error: 'Multiple schools found for this phone number. Please select your school.',
      });
    }

    const user = matches[0];
    if (!user.resetOtpHash || !user.resetOtpExpiry) {
      return res.status(400).json({ success: false, error: 'No active OTP request. Please request a new OTP.' });
    }
    if (new Date() > user.resetOtpExpiry) {
      return res.status(400).json({ success: false, error: 'OTP has expired. Please request a new one.' });
    }
    if ((user.resetOtpAttempts || 0) >= 5) {
      await User.updateOne(
        { _id: user._id },
        { $unset: { resetOtpHash: 1, resetOtpExpiry: 1 }, $set: { resetOtpAttempts: 0 } }
      );
      return res.status(429).json({ success: false, error: 'Too many invalid OTP attempts. Please request a new OTP.' });
    }

    const otpValid = await bcrypt.compare(String(otp).trim(), user.resetOtpHash);
    if (!otpValid) {
      await User.updateOne({ _id: user._id }, { $inc: { resetOtpAttempts: 1 } });
      return res.status(400).json({ success: false, error: 'Invalid OTP' });
    }

    user.passwordHash = String(newPassword); // pre-save hook hashes it
    user.mustChangePassword = false;
    user.resetOtpHash = undefined;
    user.resetOtpExpiry = undefined;
    user.resetOtpAttempts = 0;
    await user.save();

    res.json({ success: true, message: 'Password reset successfully. You can now log in.' });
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
