'use strict';

const express = require('express');
const School = require('../models/School');
const authMiddleware = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');
const { requireActiveTenant, requireFeature, hasFeature } = require('../middleware/planGate');
const { getTenantEntitlements, invalidateSchoolCache } = require('../services/entitlements');
const { SETTING_DEFINITIONS, SETTING_KEYS } = require('../config/subscriptionConfig');
const { deleteR2ImageByUrl } = require('../utils/r2Storage');

const router = express.Router();
router.use(authMiddleware);
router.use(requireActiveTenant());

// GET /api/settings — return school profile for current school
router.get('/', async (req, res) => {
  try {
    const school = await School.findById(req.schoolId)
      .select('name nameBn slug contact address logoUrl')
      .lean();
    if (!school) return res.status(404).json({ success: false, error: 'School not found' });
    res.json({ success: true, data: school });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// PATCH /api/settings — update school profile (admin only)
router.patch('/', requireRole('admin'), async (req, res) => {
  try {
    const { name, nameBn, contact, address, logoUrl } = req.body;
    const update = {};
    if (name !== undefined && name.trim()) update.name = name.trim();
    if (nameBn !== undefined) update.nameBn = nameBn ? nameBn.trim() : '';
    if (contact !== undefined) update.contact = contact ? contact.trim() : '';
    if (address !== undefined) update.address = address ? address.trim() : '';

    let oldLogoUrl = null;
    if (logoUrl !== undefined) {
      const nextLogo = logoUrl ? logoUrl.trim() : '';
      const current = await School.findById(req.schoolId).select('logoUrl').lean();
      oldLogoUrl = current?.logoUrl || null;
      if (nextLogo) {
        if (!current || current.logoUrl !== nextLogo) {
          const canBrand = await hasFeature(req.schoolId, 'customBranding');
          if (!canBrand) {
            return res.status(403).json({
              success: false,
              code: 'PLAN_FEATURE_REQUIRED',
              feature: 'customBranding',
              error: 'Custom school logo & branding requires a higher subscription plan. Please upgrade.',
            });
          }
        }
      }
      update.logoUrl = nextLogo;
    }

    const school = await School.findByIdAndUpdate(
      req.schoolId,
      { $set: update },
      { new: true, runValidators: true }
    ).select('name nameBn slug contact address logoUrl').lean();

    if (!school) return res.status(404).json({ success: false, error: 'School not found' });
    if (oldLogoUrl && update.logoUrl !== undefined && oldLogoUrl !== update.logoUrl) {
      await deleteR2ImageByUrl(oldLogoUrl);
    }
    invalidateSchoolCache(req.schoolId);
    res.json({ success: true, data: school });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/settings/preferences — subscription-wise tenant operational settings (admin only)
router.get('/preferences', requireRole('admin'), async (req, res) => {
  try {
    const [school, ent] = await Promise.all([
      School.findById(req.schoolId).select('settings plan_slug').lean(),
      getTenantEntitlements(req.schoolId),
    ]);
    if (!school || !ent) return res.status(404).json({ success: false, error: 'School not found' });

    res.json({
      success: true,
      data: {
        plan_slug: ent.plan_slug,
        rawSettings: (school.settings && typeof school.settings === 'object') ? school.settings : {},
        effectiveSettings: ent.effectiveSettings,
        settingLocks: ent.settingLocks,
        definitions: SETTING_DEFINITIONS,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// PATCH /api/settings/preferences — update subscription-wise tenant settings with plan validation (admin only)
router.patch('/preferences', requireRole('admin'), async (req, res) => {
  try {
    const body = req.body || {};
    const ent = await getTenantEntitlements(req.schoolId);
    if (!ent) return res.status(404).json({ success: false, error: 'School not found' });

    const school = await School.findById(req.schoolId).select('settings').lean();
    if (!school) return res.status(404).json({ success: false, error: 'School not found' });

    const nextSettings = {
      ...((school.settings && typeof school.settings === 'object') ? school.settings : {}),
    };

    let updatedCount = 0;

    for (const key of SETTING_KEYS) {
      if (body[key] === undefined) continue;

      const def = SETTING_DEFINITIONS[key];
      const lock = ent.settingLocks[key] || { locked: false };
      let val = body[key];

      // Type coercion & validation
      if (def.type === 'boolean') {
        if (typeof val !== 'boolean') {
          return res.status(400).json({ success: false, error: `${key} must be a boolean` });
        }
      } else if (def.type === 'number') {
        const num = Number(val);
        if (Number.isNaN(num)) {
          return res.status(400).json({ success: false, error: `${key} must be a number` });
        }
        if (def.min !== undefined && num < def.min) {
          return res.status(400).json({ success: false, error: `${key} must be at least ${def.min}` });
        }
        if (def.max !== undefined && num > def.max) {
          return res.status(400).json({ success: false, error: `${key} must be at most ${def.max}` });
        }
        val = num;
      } else if (def.type === 'string') {
        val = String(val).trim();
        if (def.enum && !def.enum.includes(val)) {
          return res.status(400).json({
            success: false,
            error: `${key} must be one of: ${def.enum.join(', ')}`,
          });
        }
        if (def.maxLength && val.length > def.maxLength) {
          return res.status(400).json({
            success: false,
            error: `${key} must not exceed ${def.maxLength} characters`,
          });
        }
      }

      // Check feature lock: disallow enabling or customizing locked settings
      if (lock.locked && val !== def.lockedValue) {
        return res.status(403).json({
          success: false,
          code: 'PLAN_FEATURE_REQUIRED',
          setting: key,
          feature: lock.requiredFeatures?.[0] || null,
          requiredFeatures: lock.requiredFeatures || [],
          error: `Setting '${key}' is not available on your current plan. Please upgrade to enable it.`,
        });
      }

      // Check plan numeric cap (e.g. attendanceEditWindowDays)
      if (def.type === 'number' && lock.maxAllowed != null && lock.maxAllowed !== -1) {
        if (val === -1 || val > lock.maxAllowed) {
          return res.status(403).json({
            success: false,
            code: 'SETTING_CAP_EXCEEDED',
            setting: key,
            maxAllowed: lock.maxAllowed,
            error: `Setting '${key}' cannot exceed ${lock.maxAllowed} on your current plan. Please upgrade for a higher limit.`,
          });
        }
      }

      nextSettings[key] = val;
      updatedCount += 1;
    }

    if (updatedCount === 0) {
      return res.status(400).json({ success: false, error: 'No valid setting keys provided' });
    }

    await School.findByIdAndUpdate(
      req.schoolId,
      { $set: { settings: nextSettings } },
      { new: true }
    );
    invalidateSchoolCache(req.schoolId);

    const freshEnt = await getTenantEntitlements(req.schoolId);
    res.json({
      success: true,
      data: {
        rawSettings: nextSettings,
        effectiveSettings: freshEnt.effectiveSettings,
        settingLocks: freshEnt.settingLocks,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/settings/categories — return fee and expense categories for this school
router.get('/categories', async (req, res) => {
  try {
    const school = await School.findById(req.schoolId)
      .select('feeCategories expenseCategories')
      .lean();
    if (!school) return res.status(404).json({ success: false, error: 'School not found' });
    res.json({
      success: true,
      data: {
        feeCategories: school.feeCategories?.length ? school.feeCategories : [
          'Student Fee', 'Exam Fee', 'Book Fee', 'Stationery', 'Library Fee', 'Sports Fee',
          'Transport Fee', 'Admission Fee', 'Fine', 'Other',
        ],
        expenseCategories: school.expenseCategories?.length ? school.expenseCategories : [
          'Teachers Salary', 'Rents', 'Hospitality', 'Printing', 'Stationary',
          'Furniture', 'Repair', 'Entertainment', 'Advertisement', 'Other',
        ],
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// PUT /api/settings/categories — update fee and expense categories (admin only, plan-gated)
router.put('/categories', requireRole('admin'), requireFeature('customFeeCategories'), async (req, res) => {
  try {
    const { feeCategories, expenseCategories } = req.body;
    const update = {};
    if (Array.isArray(feeCategories)) {
      update.feeCategories = feeCategories.map((c) => String(c).trim()).filter(Boolean);
    }
    if (Array.isArray(expenseCategories)) {
      update.expenseCategories = expenseCategories.map((c) => String(c).trim()).filter(Boolean);
    }
    if (Object.keys(update).length === 0) {
      return res.status(400).json({ success: false, error: 'feeCategories or expenseCategories required' });
    }
    const school = await School.findByIdAndUpdate(
      req.schoolId,
      { $set: update },
      { new: true, runValidators: false }
    ).select('feeCategories expenseCategories').lean();
    if (!school) return res.status(404).json({ success: false, error: 'School not found' });
    res.json({ success: true, data: { feeCategories: school.feeCategories, expenseCategories: school.expenseCategories } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
