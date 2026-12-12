'use strict';

const express = require('express');
const authMiddleware = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');
const SubscriptionPlan = require('../models/SubscriptionPlan');
const { getTenantEntitlements } = require('../services/entitlements');

const router = express.Router();

// GET /api/subscription/entitlements — resolved plan, features, limits, lifecycle & settings for ANY authenticated role
router.get('/entitlements', authMiddleware, async (req, res) => {
  try {
    const includeUsage = req.query.includeUsage === 'true' && req.user.role === 'admin';
    const ent = await getTenantEntitlements(req.schoolId, { includeUsage });
    if (!ent) return res.status(404).json({ success: false, error: 'School not found' });

    res.json({
      success: true,
      data: {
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
        suspensionReason: ent.suspensionReason,
        limits: ent.limits,
        overriddenLimits: ent.overriddenLimits,
        features: ent.features,
        overriddenFeatures: ent.overriddenFeatures,
        effectiveSettings: ent.effectiveSettings,
        settingLocks: ent.settingLocks,
        ...(includeUsage ? { usage: ent.usage } : {}),
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/subscription/plan — current plan info, effective limits, features, lifecycle (admin only)
router.get('/plan', authMiddleware, requireRole('admin'), async (req, res) => {
  try {
    const ent = await getTenantEntitlements(req.schoolId);
    if (!ent) return res.status(404).json({ success: false, error: 'School not found' });

    res.json({
      success: true,
      data: {
        plan: ent.plan,
        plan_slug: ent.plan_slug,
        billing_cycle: ent.billing_cycle,
        status: ent.status,
        isSuspended: ent.isSuspended,
        isExpired: ent.isExpired,
        isInGracePeriod: ent.isInGracePeriod,
        isReadOnly: ent.isReadOnly,
        daysLeft: ent.daysLeft,
        graceDaysLeft: ent.graceDaysLeft,
        subscription_started_at: ent.subscription_started_at,
        subscription_expiry: ent.subscription_expiry,
        grace_period_ends_at: ent.grace_period_ends_at,
        custom_limits: ent.custom_limits,
        effective_limits: ent.limits,
        overridden_limits: ent.overriddenLimits,
        custom_features: ent.custom_features,
        effective_features: ent.features,
        overridden_features: ent.overriddenFeatures,
        effective_settings: ent.effectiveSettings,
        setting_locks: ent.settingLocks,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/subscription/usage — consistent usage stats matching enforcement rules (admin only)
router.get('/usage', authMiddleware, requireRole('admin'), async (req, res) => {
  try {
    const ent = await getTenantEntitlements(req.schoolId, { includeUsage: true });
    if (!ent) return res.status(404).json({ success: false, error: 'School not found' });

    res.json({
      success: true,
      data: ent.usage,
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/subscription/plans — all active public plans (for upgrade comparison)
router.get('/plans', authMiddleware, requireRole('admin'), async (req, res) => {
  try {
    const plans = await SubscriptionPlan.find({
      isActive: true,
      isPublic: { $ne: false },
    })
      .sort({ order: 1 })
      .lean();
    res.json({ success: true, data: plans });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
