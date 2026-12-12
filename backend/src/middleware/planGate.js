'use strict';

const {
  getTenantEntitlements,
  hasFeature,
  checkQuota,
} = require('../services/entitlements');

const READ_ONLY_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Middleware: enforce tenant lifecycle state (suspended / expired).
 * - Suspended tenants are always blocked (read + write) with 403 TENANT_SUSPENDED.
 * - Expired tenants (past grace period):
 *     - When allowReadOnlyOnExpiry is true (default), GET/HEAD/OPTIONS succeed while writes return 403 SUBSCRIPTION_EXPIRED.
 *     - When allowReadOnlyOnExpiry is false, all methods return 403 SUBSCRIPTION_EXPIRED.
 * - Active, trial, and grace_period tenants pass through (attaching req.entitlements).
 */
function requireActiveTenant({ allowReadOnlyOnExpiry = true } = {}) {
  return (req, res, next) => {
    getTenantEntitlements(req.schoolId)
      .then((ent) => {
        if (!ent) {
          return res.status(404).json({ success: false, error: 'School not found' });
        }
        req.entitlements = ent;

        if (ent.isSuspended) {
          return res.status(403).json({
            success: false,
            code: 'TENANT_SUSPENDED',
            error: ent.suspensionReason
              ? `School account is suspended: ${ent.suspensionReason}`
              : 'School account is suspended. Please contact support.',
          });
        }

        if (ent.isReadOnly) {
          if (allowReadOnlyOnExpiry && READ_ONLY_METHODS.has(req.method)) {
            res.setHeader('X-Subscription-ReadOnly', 'true');
            return next();
          }
          return res.status(403).json({
            success: false,
            code: 'SUBSCRIPTION_EXPIRED',
            error: 'Subscription expired. Please renew your plan to continue.',
          });
        }

        return next();
      })
      .catch(next);
  };
}

/**
 * Middleware: block if tenant is suspended, expired (past grace period),
 * or lacks `featureKey` in its effective features (plan + per-school overrides).
 */
function requireFeature(featureKey) {
  return (req, res, next) => {
    getTenantEntitlements(req.schoolId)
      .then((ent) => {
        if (!ent) {
          return res.status(404).json({ success: false, error: 'School not found' });
        }
        req.entitlements = ent;

        if (ent.isSuspended) {
          return res.status(403).json({
            success: false,
            code: 'TENANT_SUSPENDED',
            error: ent.suspensionReason
              ? `School account is suspended: ${ent.suspensionReason}`
              : 'School account is suspended. Please contact support.',
          });
        }

        if (ent.isReadOnly) {
          return res.status(403).json({
            success: false,
            code: 'SUBSCRIPTION_EXPIRED',
            error: 'Subscription expired. Please contact your administrator to renew.',
          });
        }

        if (!ent.features[featureKey]) {
          return res.status(403).json({
            success: false,
            error: 'This feature is not available on your current plan. Please upgrade to access it.',
            code: 'PLAN_FEATURE_REQUIRED',
            feature: featureKey,
            currentPlan: ent.plan_slug,
          });
        }

        return next();
      })
      .catch(next);
  };
}

// Backward-compatible quota helper wrappers delegating to unified EntitlementService
function checkStudentLimit(schoolId, addCount = 1) {
  return checkQuota(schoolId, 'students', addCount);
}

function checkStaffLimit(schoolId, addCount = 1) {
  return checkQuota(schoolId, 'staff', addCount);
}

function checkTeacherLimit(schoolId, addCount = 1) {
  return checkQuota(schoolId, 'teachers', addCount);
}

function checkGuardianLimit(schoolId, addCount = 1) {
  return checkQuota(schoolId, 'guardians', addCount);
}

module.exports = {
  requireActiveTenant,
  requireFeature,
  checkQuota,
  checkStudentLimit,
  checkStaffLimit,
  checkTeacherLimit,
  checkGuardianLimit,
  hasFeature,
};
