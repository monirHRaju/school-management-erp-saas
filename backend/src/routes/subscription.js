'use strict';

const express = require('express');
const mongoose = require('mongoose');
const authMiddleware = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');
const SubscriptionPlan = require('../models/SubscriptionPlan');
const SubscriptionOrder = require('../models/SubscriptionOrder');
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

// GET /api/subscription/public-plans — unauthenticated catalog of active public plans for landing & registration
router.get('/public-plans', async (_req, res) => {
  try {
    const plans = await SubscriptionPlan.find({
      isActive: true,
      isPublic: { $ne: false },
    })
      .select('name slug description badgeText price currency pricing monthlyBonusSms maxStudents maxAdmins limits features mostPopular order')
      .sort({ order: 1 })
      .lean();
    res.json({ success: true, data: plans });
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

// POST /api/subscription/orders — submit manual plan upgrade or renewal request (admin only)
router.post('/orders', authMiddleware, requireRole('admin'), async (req, res) => {
  try {
    const {
      plan_slug,
      billing_cycle = 'monthly',
      duration_months = 1,
      payment_method = 'bkash',
      sender_last4,
      manual_trxid,
      note = '',
    } = req.body || {};

    if (!plan_slug || typeof plan_slug !== 'string') {
      return res.status(400).json({ success: false, error: 'plan_slug is required' });
    }

    const cycle = ['monthly', 'yearly'].includes(billing_cycle) ? billing_cycle : 'monthly';
    const method = ['bkash', 'nagad', 'rocket', 'bank', 'manual'].includes(payment_method)
      ? payment_method
      : 'bkash';

    const plan = await SubscriptionPlan.findOne({
      slug: plan_slug.trim().toLowerCase(),
      isActive: true,
      isPublic: { $ne: false },
    }).lean();

    if (!plan) {
      return res.status(404).json({ success: false, error: 'Selected plan not found or inactive' });
    }

    const monthlyPrice = plan.pricing?.monthly ?? plan.price ?? 0;
    const yearlyPrice = plan.pricing?.yearly ?? (monthlyPrice * 10);

    let resolvedMonths;
    let computedAmount;
    if (cycle === 'yearly') {
      const years = Math.max(1, Math.min(3, parseInt(duration_months, 10) >= 12 ? Math.round(parseInt(duration_months, 10) / 12) : 1));
      resolvedMonths = years * 12;
      computedAmount = yearlyPrice * years;
    } else {
      resolvedMonths = Math.max(1, Math.min(24, parseInt(duration_months, 10) || 1));
      computedAmount = monthlyPrice * resolvedMonths;
    }

    if (computedAmount <= 0) {
      return res.status(400).json({
        success: false,
        error: 'Free plan does not require a payment order.',
      });
    }

    const cleanLast4 = sender_last4 ? String(sender_last4).trim() : '';
    const cleanTrxId = manual_trxid ? String(manual_trxid).trim() : '';

    if (!cleanLast4 || !cleanTrxId) {
      return res.status(400).json({
        success: false,
        error: 'Sender last 4 digits and Transaction ID (TrxID) are required.',
      });
    }
    if (!/^\d{4}$/.test(cleanLast4)) {
      return res.status(400).json({
        success: false,
        error: 'Sender last 4 digits must be exactly 4 numeric digits.',
      });
    }

    // Reject duplicate TrxID if an order is already pending or approved (allow re-submission if rejected)
    const escapedTrx = cleanTrxId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const duplicate = await SubscriptionOrder.findOne({
      manual_trxid: new RegExp(`^${escapedTrx}$`, 'i'),
      status: { $in: ['pending', 'approved'] },
    }).lean();

    if (duplicate) {
      return res.status(400).json({
        success: false,
        error: 'This Transaction ID (TrxID) has already been submitted.',
      });
    }

    const order = await SubscriptionOrder.create({
      school_id: new mongoose.Types.ObjectId(req.schoolId),
      requested_plan_slug: plan.slug,
      plan_name: plan.name,
      billing_cycle: cycle,
      duration_months: resolvedMonths,
      amount: computedAmount,
      currency: plan.pricing?.currency || plan.currency || 'BDT',
      payment_method: method,
      sender_last4: cleanLast4,
      manual_trxid: cleanTrxId,
      note: String(note || '').trim().slice(0, 300),
      status: 'pending',
    });

    res.status(201).json({ success: true, data: order });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /api/subscription/orders — billing & upgrade request history for current school (admin only)
router.get('/orders', authMiddleware, requireRole('admin'), async (req, res) => {
  try {
    const { page = 1, limit = 15 } = req.query;
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 15));

    const filter = { school_id: new mongoose.Types.ObjectId(req.schoolId) };
    const [total, orders] = await Promise.all([
      SubscriptionOrder.countDocuments(filter),
      SubscriptionOrder.find(filter)
        .sort({ createdAt: -1 })
        .skip((pageNum - 1) * limitNum)
        .limit(limitNum)
        .lean(),
    ]);

    res.json({
      success: true,
      data: orders,
      total,
      page: pageNum,
      totalPages: Math.ceil(total / limitNum),
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
