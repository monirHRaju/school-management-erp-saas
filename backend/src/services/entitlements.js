'use strict';

const mongoose = require('mongoose');
const School = require('../models/School');
const SubscriptionPlan = require('../models/SubscriptionPlan');
const Student = require('../models/Student');
const User = require('../models/User');
const AcademicClass = require('../models/AcademicClass');
const Exam = require('../models/Exam');
const SmsLog = require('../models/SmsLog');
const {
  FEATURE_KEYS,
  LIMIT_KEYS,
  FALLBACK_LIMITS,
  FALLBACK_FEATURES,
  SETTING_DEFINITIONS,
  SETTING_KEYS,
} = require('../config/subscriptionConfig');

const DAY_MS = 24 * 60 * 60 * 1000;

// Short-TTL in-memory cache for resolved tenant entitlements (disabled by default in test env)
const entitlementCache = new Map();

function getCacheTtlMs() {
  if (process.env.ENTITLEMENT_CACHE_TTL_MS != null) {
    const parsed = Number(process.env.ENTITLEMENT_CACHE_TTL_MS);
    if (!Number.isNaN(parsed) && parsed >= 0) return parsed;
  }
  return process.env.NODE_ENV === 'test' ? 0 : 30_000;
}

function invalidateSchoolCache(schoolId) {
  if (!schoolId) return;
  entitlementCache.delete(String(schoolId));
}

function invalidateAllCaches() {
  entitlementCache.clear();
}

function normalizeFeatureMap(raw) {
  const result = {};
  if (!raw) return result;
  if (raw instanceof Map) {
    for (const [k, v] of raw.entries()) {
      if (typeof v === 'boolean') result[k] = v;
    }
    return result;
  }
  if (typeof raw === 'object') {
    for (const [k, v] of Object.entries(raw)) {
      if (typeof v === 'boolean') result[k] = v;
    }
  }
  return result;
}

function pickLimit(...values) {
  for (const val of values) {
    if (val !== null && val !== undefined && val !== '') {
      const num = Number(val);
      if (!Number.isNaN(num)) return num;
    }
  }
  return null;
}

/**
 * Resolve tenant subscription lifecycle status, expiry, grace period, and read-only/blocked flags.
 */
function resolveLifecycle(school, plan, now = new Date()) {
  if (!school) {
    return {
      status: 'expired',
      isSuspended: false,
      isExpired: true,
      isInGracePeriod: false,
      isReadOnly: true,
      isBlocked: true,
      daysLeft: 0,
      graceDaysLeft: 0,
      expiryDate: null,
      graceEndsAt: null,
      suspensionReason: '',
    };
  }

  if (school.subscription_status === 'suspended') {
    return {
      status: 'suspended',
      isSuspended: true,
      isExpired: false,
      isInGracePeriod: false,
      isReadOnly: false,
      isBlocked: true,
      daysLeft: null,
      graceDaysLeft: null,
      expiryDate: school.subscription_expiry || null,
      graceEndsAt: school.grace_period_ends_at || null,
      suspensionReason: school.suspension_reason || '',
    };
  }

  if (school.subscription_expiry) {
    const expiry = new Date(school.subscription_expiry);
    if (now <= expiry) {
      const status = school.subscription_status === 'trial' ? 'trial' : 'active';
      return {
        status,
        isSuspended: false,
        isExpired: false,
        isInGracePeriod: false,
        isReadOnly: false,
        isBlocked: false,
        daysLeft: Math.max(0, Math.ceil((expiry.getTime() - now.getTime()) / DAY_MS)),
        graceDaysLeft: null,
        expiryDate: expiry,
        graceEndsAt: school.grace_period_ends_at || null,
        suspensionReason: '',
      };
    }

    // Past subscription_expiry — check grace period
    const gracePeriodDays = plan?.gracePeriodDays != null ? Number(plan.gracePeriodDays) : 7;
    let graceEnd = null;
    if (school.grace_period_ends_at) {
      graceEnd = new Date(school.grace_period_ends_at);
    } else if (gracePeriodDays > 0) {
      graceEnd = new Date(expiry.getTime() + gracePeriodDays * DAY_MS);
    }

    if (graceEnd && now <= graceEnd) {
      return {
        status: 'grace_period',
        isSuspended: false,
        isExpired: true,
        isInGracePeriod: true,
        isReadOnly: false,
        isBlocked: false,
        daysLeft: 0,
        graceDaysLeft: Math.max(1, Math.ceil((graceEnd.getTime() - now.getTime()) / DAY_MS)),
        expiryDate: expiry,
        graceEndsAt: graceEnd,
        suspensionReason: '',
      };
    }

    return {
      status: 'expired',
      isSuspended: false,
      isExpired: true,
      isInGracePeriod: false,
      isReadOnly: true,
      isBlocked: false,
      daysLeft: 0,
      graceDaysLeft: 0,
      expiryDate: expiry,
      graceEndsAt: graceEnd,
      suspensionReason: '',
    };
  }

  // No subscription_expiry set
  if (school.subscription_status === 'expired') {
    return {
      status: 'expired',
      isSuspended: false,
      isExpired: true,
      isInGracePeriod: false,
      isReadOnly: true,
      isBlocked: false,
      daysLeft: 0,
      graceDaysLeft: 0,
      expiryDate: null,
      graceEndsAt: null,
      suspensionReason: '',
    };
  }

  return {
    status: school.subscription_status === 'trial' ? 'trial' : 'active',
    isSuspended: false,
    isExpired: false,
    isInGracePeriod: false,
    isReadOnly: false,
    isBlocked: false,
    daysLeft: null,
    graceDaysLeft: null,
    expiryDate: null,
    graceEndsAt: null,
    suspensionReason: '',
  };
}

/**
 * Merge plan limits with school custom_limits overrides (single source of truth).
 * Keeps legacy `maxAdmins` aligned with `maxStaff`.
 */
function resolveEffectiveLimits(school, plan) {
  const custom = school?.custom_limits || {};
  const planLimits = plan?.limits || {};

  const maxStudents = pickLimit(
    custom.maxStudents,
    planLimits.maxStudents,
    plan?.maxStudents,
    FALLBACK_LIMITS.maxStudents
  );

  const customStaff = custom.maxStaff != null ? custom.maxStaff : custom.maxAdmins;
  const maxStaff = pickLimit(
    customStaff,
    planLimits.maxStaff,
    plan?.maxAdmins,
    FALLBACK_LIMITS.maxStaff
  );

  const maxTeachers = pickLimit(
    custom.maxTeachers,
    planLimits.maxTeachers,
    FALLBACK_LIMITS.maxTeachers
  );

  const maxGuardians = pickLimit(
    custom.maxGuardians,
    planLimits.maxGuardians,
    maxStudents
  );

  const maxClasses = pickLimit(
    custom.maxClasses,
    planLimits.maxClasses,
    FALLBACK_LIMITS.maxClasses
  );

  const maxExamsPerSession = pickLimit(
    custom.maxExamsPerSession,
    planLimits.maxExamsPerSession,
    FALLBACK_LIMITS.maxExamsPerSession
  );

  const maxBulkImportRows = pickLimit(
    custom.maxBulkImportRows,
    planLimits.maxBulkImportRows,
    FALLBACK_LIMITS.maxBulkImportRows
  );

  const maxPhotoUploadsMb = pickLimit(
    custom.maxPhotoUploadsMb,
    planLimits.maxPhotoUploadsMb,
    FALLBACK_LIMITS.maxPhotoUploadsMb
  );

  const maxMonthlySmsSends = pickLimit(
    custom.maxMonthlySmsSends,
    planLimits.maxMonthlySmsSends,
    FALLBACK_LIMITS.maxMonthlySmsSends
  );

  const overriddenLimits = [];
  for (const key of LIMIT_KEYS) {
    if (key === 'maxStaff') {
      if (custom.maxStaff != null || custom.maxAdmins != null) overriddenLimits.push('maxStaff');
    } else if (custom[key] != null) {
      overriddenLimits.push(key);
    }
  }

  return {
    limits: {
      maxStudents,
      maxStaff,
      maxAdmins: maxStaff, // legacy alias
      maxTeachers,
      maxGuardians,
      maxClasses,
      maxExamsPerSession,
      maxBulkImportRows,
      maxPhotoUploadsMb,
      maxMonthlySmsSends,
    },
    overriddenLimits,
  };
}

/**
 * Merge plan features with per-school custom_features overrides.
 */
function resolveEffectiveFeatures(school, plan) {
  const planFeatures = plan?.features || {};
  const customFeatures = normalizeFeatureMap(school?.custom_features);

  const features = {};
  const overriddenFeatures = [];

  for (const key of FEATURE_KEYS) {
    if (Object.prototype.hasOwnProperty.call(customFeatures, key)) {
      features[key] = Boolean(customFeatures[key]);
      overriddenFeatures.push(key);
    } else if (planFeatures[key] !== undefined) {
      features[key] = Boolean(planFeatures[key]);
    } else {
      features[key] = Boolean(FALLBACK_FEATURES[key]);
    }
  }

  return { features, overriddenFeatures, customFeatures };
}

/**
 * Compute effective subscription-wise settings by combining:
 * 1. Saved school.settings values (or plan.settingDefaults / global defaults)
 * 2. Plan/override feature locks (masks disallowed settings without destroying saved config)
 * 3. Numeric caps from plan.settingDefaults (e.g. attendanceEditWindowDays)
 */
function resolveEffectiveSettings(school, plan, effectiveFeatures) {
  const saved = (school?.settings && typeof school.settings === 'object') ? school.settings : {};
  const planDefaults = (plan?.settingDefaults && typeof plan.settingDefaults === 'object') ? plan.settingDefaults : {};

  const effectiveSettings = {};
  const settingLocks = {};

  for (const key of SETTING_KEYS) {
    const def = SETTING_DEFINITIONS[key];
    const missingFeatures = (def.requiredFeatures || []).filter((f) => !effectiveFeatures[f]);
    const isLocked = missingFeatures.length > 0;

    if (isLocked) {
      effectiveSettings[key] = def.lockedValue;
      settingLocks[key] = {
        locked: true,
        requiredFeatures: missingFeatures,
      };
      continue;
    }

    // Determine base value: saved school setting -> plan default -> registry default
    let value = saved[key] !== undefined && saved[key] !== null
      ? saved[key]
      : (planDefaults[key] !== undefined && planDefaults[key] !== null ? planDefaults[key] : def.defaultValue);

    if (def.type === 'boolean') {
      value = Boolean(value);
    } else if (def.type === 'string') {
      value = String(value);
      if (def.enum && !def.enum.includes(value)) value = def.defaultValue;
      if (def.maxLength && value.length > def.maxLength) value = value.slice(0, def.maxLength);
    } else if (def.type === 'number') {
      const num = Number(value);
      value = Number.isNaN(num) ? def.defaultValue : num;

      // Apply plan numeric cap if defined (where -1 means unlimited)
      if (def.planCapKey && planDefaults[def.planCapKey] != null) {
        const cap = Number(planDefaults[def.planCapKey]);
        if (!Number.isNaN(cap) && cap !== -1) {
          if (value === -1 || value > cap) {
            value = cap;
          }
        }
        settingLocks[key] = {
          locked: false,
          maxAllowed: cap,
        };
        effectiveSettings[key] = value;
        continue;
      }
    }

    effectiveSettings[key] = value;
    settingLocks[key] = { locked: false };
  }

  return { effectiveSettings, settingLocks };
}

/**
 * Compute live tenant usage metrics consistent with quota enforcement rules.
 */
async function getTenantUsage(schoolId) {
  const oid = new mongoose.Types.ObjectId(schoolId);
  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

  const [
    activeStudents,
    totalStudents,
    staff,
    teachers,
    guardians,
    classes,
    exams,
    smsAgg,
  ] = await Promise.all([
    Student.countDocuments({ school_id: oid, status: 'active' }),
    Student.countDocuments({ school_id: oid }),
    User.countDocuments({
      school_id: oid,
      role: { $in: ['admin', 'staff', 'accountant'] },
      status: { $ne: 'inactive' },
    }),
    User.countDocuments({
      school_id: oid,
      role: 'teacher',
      status: { $ne: 'inactive' },
    }),
    User.countDocuments({
      school_id: oid,
      role: 'guardian',
      status: { $ne: 'inactive' },
    }),
    AcademicClass.countDocuments({ school_id: oid }),
    Exam.countDocuments({ school_id: oid }),
    SmsLog.aggregate([
      { $match: { school_id: oid, createdAt: { $gte: monthStart } } },
      { $group: { _id: null, total: { $sum: '$sent' } } },
    ]),
  ]);

  const monthlySmsSent = smsAgg[0]?.total || 0;

  return {
    students: activeStudents,
    totalStudents,
    staff,
    teachers,
    guardians,
    classes,
    exams,
    monthlySmsSent,
  };
}

async function loadRawTenantAndPlan(schoolId) {
  const key = String(schoolId);
  const ttl = getCacheTtlMs();

  if (ttl > 0) {
    const cached = entitlementCache.get(key);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.value;
    }
  }

  const school = await School.findById(schoolId).lean();
  if (!school) return { school: null, plan: null };

  const planSlug = (school.plan_slug || 'free').toLowerCase();
  let plan = await SubscriptionPlan.findOne({ slug: planSlug }).lean();
  if (!plan && planSlug !== 'free') {
    plan = await SubscriptionPlan.findOne({ slug: 'free' }).lean();
  }

  const value = { school, plan };
  if (ttl > 0) {
    entitlementCache.set(key, { value, expiresAt: Date.now() + ttl });
  }
  return value;
}

function formatUsageBucket(used, max) {
  return {
    used,
    max,
    unlimited: max === -1,
    remaining: max === -1 ? null : Math.max(0, max - used),
  };
}

/**
 * Return the full resolved entitlement snapshot for a tenant.
 */
async function getTenantEntitlements(schoolId, options = {}) {
  const { includeUsage = false, now = new Date() } = options;
  const { school, plan } = await loadRawTenantAndPlan(schoolId);
  if (!school) return null;

  const lifecycle = resolveLifecycle(school, plan, now);
  const { limits, overriddenLimits } = resolveEffectiveLimits(school, plan);
  const { features, overriddenFeatures, customFeatures } = resolveEffectiveFeatures(school, plan);
  const { effectiveSettings, settingLocks } = resolveEffectiveSettings(school, plan, features);

  const snapshot = {
    schoolId: String(school._id),
    plan_slug: school.plan_slug || 'free',
    billing_cycle: school.billing_cycle || 'monthly',
    subscription_started_at: school.subscription_started_at || null,
    subscription_expiry: school.subscription_expiry || null,
    grace_period_ends_at: lifecycle.graceEndsAt,
    sms_balance: school.sms_balance || 0,

    // Lifecycle flags
    status: lifecycle.status,
    isSuspended: lifecycle.isSuspended,
    isExpired: lifecycle.isExpired,
    isInGracePeriod: lifecycle.isInGracePeriod,
    isReadOnly: lifecycle.isReadOnly,
    isBlocked: lifecycle.isBlocked,
    daysLeft: lifecycle.daysLeft,
    graceDaysLeft: lifecycle.graceDaysLeft,
    suspensionReason: lifecycle.suspensionReason,

    // Plan metadata
    plan: plan || null,

    // Resolved entitlements
    limits,
    overriddenLimits,
    custom_limits: school.custom_limits || {},
    features,
    overriddenFeatures,
    custom_features: customFeatures,
    effectiveSettings,
    settingLocks,
  };

  if (includeUsage) {
    const rawUsage = await getTenantUsage(schoolId);
    snapshot.usage = {
      students: formatUsageBucket(rawUsage.students, limits.maxStudents),
      totalStudents: rawUsage.totalStudents,
      staff: formatUsageBucket(rawUsage.staff, limits.maxStaff),
      admins: formatUsageBucket(rawUsage.staff, limits.maxStaff), // legacy alias
      teachers: formatUsageBucket(rawUsage.teachers, limits.maxTeachers),
      guardians: formatUsageBucket(rawUsage.guardians, limits.maxGuardians),
      classes: formatUsageBucket(rawUsage.classes, limits.maxClasses),
      exams: formatUsageBucket(rawUsage.exams, limits.maxExamsPerSession),
      monthlySmsSent: formatUsageBucket(rawUsage.monthlySmsSent, limits.maxMonthlySmsSends),
    };
  }

  return snapshot;
}

/**
 * Returns true if the school is allowed to use `featureKey` right now.
 * Suspended or expired (past grace period) schools return false.
 */
async function hasFeature(schoolId, featureKey) {
  const ent = await getTenantEntitlements(schoolId);
  if (!ent) return false;
  if (ent.isBlocked || ent.isReadOnly) return false;
  return Boolean(ent.features[featureKey]);
}

const QUOTA_METRIC_CONFIG = {
  students: {
    limitKey: 'maxStudents',
    label: 'Active student',
    countFn: (oid) => Student.countDocuments({ school_id: oid, status: 'active' }),
  },
  staff: {
    limitKey: 'maxStaff',
    label: 'Staff account',
    countFn: (oid) => User.countDocuments({
      school_id: oid,
      role: { $in: ['admin', 'staff', 'accountant'] },
      status: { $ne: 'inactive' },
    }),
  },
  admins: {
    limitKey: 'maxStaff',
    label: 'Staff account',
    countFn: (oid) => User.countDocuments({
      school_id: oid,
      role: { $in: ['admin', 'staff', 'accountant'] },
      status: { $ne: 'inactive' },
    }),
  },
  teachers: {
    limitKey: 'maxTeachers',
    label: 'Teacher account',
    countFn: (oid) => User.countDocuments({
      school_id: oid,
      role: 'teacher',
      status: { $ne: 'inactive' },
    }),
  },
  guardians: {
    limitKey: 'maxGuardians',
    label: 'Guardian account',
    countFn: (oid) => User.countDocuments({
      school_id: oid,
      role: 'guardian',
      status: { $ne: 'inactive' },
    }),
  },
  classes: {
    limitKey: 'maxClasses',
    label: 'Academic class',
    countFn: (oid) => AcademicClass.countDocuments({ school_id: oid }),
  },
  examsPerSession: {
    limitKey: 'maxExamsPerSession',
    label: 'Exam',
    countFn: (oid) => Exam.countDocuments({ school_id: oid }),
  },
  monthlySmsSends: {
    limitKey: 'maxMonthlySmsSends',
    label: 'Monthly SMS',
    countFn: async (oid) => {
      const now = new Date();
      const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
      const agg = await SmsLog.aggregate([
        { $match: { school_id: oid, createdAt: { $gte: monthStart } } },
        { $group: { _id: null, total: { $sum: '$sent' } } },
      ]);
      return agg[0]?.total || 0;
    },
  },
  bulkImportRows: {
    limitKey: 'maxBulkImportRows',
    label: 'Bulk import row',
    isPerRequestCap: true,
  },
};

/**
 * Check whether adding `delta` units of `metric` is allowed under the school's effective quota.
 */
async function checkQuota(schoolId, metric, delta = 1) {
  const ent = await getTenantEntitlements(schoolId);
  if (!ent) {
    return { allowed: false, code: 'SCHOOL_NOT_FOUND', error: 'School not found' };
  }
  if (ent.isSuspended) {
    return {
      allowed: false,
      code: 'TENANT_SUSPENDED',
      error: ent.suspensionReason
        ? `School account is suspended: ${ent.suspensionReason}`
        : 'School account is suspended. Please contact support.',
    };
  }
  if (ent.isReadOnly) {
    return {
      allowed: false,
      code: 'SUBSCRIPTION_EXPIRED',
      error: 'Subscription expired. Please renew your plan to perform this action.',
    };
  }

  const cfg = QUOTA_METRIC_CONFIG[metric];
  if (!cfg) {
    return { allowed: true, metric };
  }

  const max = ent.limits[cfg.limitKey];
  if (max === -1 || max == null) {
    return { allowed: true, metric, max: -1, unlimited: true };
  }

  if (cfg.isPerRequestCap) {
    if (max === 0 || delta > max) {
      return {
        allowed: false,
        code: 'QUOTA_EXCEEDED',
        metric,
        used: delta,
        max,
        remaining: max,
        error: max === 0
          ? `${cfg.label} is not available on your current plan. Please upgrade.`
          : `Cannot process ${delta} rows. Maximum allowed per import is ${max}. Upgrade your plan for larger imports.`,
      };
    }
    return { allowed: true, metric, used: delta, max, remaining: max - delta, unlimited: false };
  }

  const oid = new mongoose.Types.ObjectId(schoolId);
  const used = await cfg.countFn(oid);
  const remaining = Math.max(0, max - used);

  if (max === 0 || used >= max) {
    return {
      allowed: false,
      code: 'QUOTA_EXCEEDED',
      metric,
      used,
      max,
      remaining: 0,
      error: `${cfg.label} limit reached (${used}/${max}). Upgrade your plan to add more.`,
    };
  }

  if (delta > remaining) {
    return {
      allowed: false,
      code: 'QUOTA_EXCEEDED',
      metric,
      used,
      max,
      remaining,
      error: `Cannot add ${delta} ${cfg.label.toLowerCase()}(s). Only ${remaining} slot(s) remaining (${used}/${max}). Upgrade your plan or reduce the count.`,
    };
  }

  return { allowed: true, metric, used, max, remaining, unlimited: false };
}

module.exports = {
  getTenantEntitlements,
  getTenantUsage,
  hasFeature,
  checkQuota,
  resolveLifecycle,
  resolveEffectiveLimits,
  resolveEffectiveFeatures,
  resolveEffectiveSettings,
  invalidateSchoolCache,
  invalidateAllCaches,
};
