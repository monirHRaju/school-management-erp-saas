'use strict';

/**
 * Canonical registry of subscription features, resource quotas, and
 * subscription-gated tenant settings.
 *
 * Keeping these definitions in one place guarantees consistency across
 * Mongoose schemas, EntitlementService, planGate middleware, routes, and seeders.
 */

const FEATURE_KEYS = Object.freeze([
  // Finance & Fees
  'bulkFeeGeneration',
  'incomeExpenseTracking',
  'autoIncomeTracking',
  'customFeeCategories',
  // Academics & Communication
  'examsAndResults',
  'homeworkModule',
  'schoolNotices',
  'admitCardsAndIds',
  // Users & Portals
  'multipleRoles',
  'guardianAccess',
  // Messaging & Reports
  'smsNotifications',
  'autoSmsAlerts',
  'exportReports',
  'bulkStudentImport',
  // Branding & Customization
  'customBranding',
  'customStudentId',
  'website',
]);

const LIMIT_KEYS = Object.freeze([
  'maxStudents',
  'maxStaff',
  'maxTeachers',
  'maxGuardians',
  'maxClasses',
  'maxExamsPerSession',
  'maxBulkImportRows',
  'maxPhotoUploadsMb',
  'maxMonthlySmsSends',
]);

/**
 * Safe fallback limits when a school's plan document cannot be found.
 * Matches the default Free tier baseline.
 */
const FALLBACK_LIMITS = Object.freeze({
  maxStudents: 50,
  maxStaff: 1,
  maxTeachers: 0,
  maxGuardians: null, // null => follows effective maxStudents
  maxClasses: 10,
  maxExamsPerSession: 4,
  maxBulkImportRows: 0,
  maxPhotoUploadsMb: 25,
  maxMonthlySmsSends: 0,
});

const FALLBACK_FEATURES = Object.freeze(
  FEATURE_KEYS.reduce((acc, key) => {
    acc[key] = false;
    return acc;
  }, {})
);

/**
 * Subscription-wise tenant settings registry.
 * Each setting defines:
 * - type: 'boolean' | 'number' | 'string'
 * - defaultValue: fallback value when unset
 * - lockedValue: effective value forced when requiredFeatures are not entitled
 * - requiredFeatures: array of feature keys that MUST all be enabled
 * - planCapKey: optional key in plan.settingDefaults that caps numeric values (-1 = unlimited)
 * - enum: optional allowed string values
 */
const SETTING_DEFINITIONS = Object.freeze({
  // Auto-SMS triggers
  autoSmsOnAbsent: {
    type: 'boolean',
    defaultValue: false,
    lockedValue: false,
    requiredFeatures: ['smsNotifications', 'autoSmsAlerts'],
  },
  autoSmsOnFeeGenerate: {
    type: 'boolean',
    defaultValue: false,
    lockedValue: false,
    requiredFeatures: ['smsNotifications', 'autoSmsAlerts'],
  },
  autoSmsOnPayment: {
    type: 'boolean',
    defaultValue: false,
    lockedValue: false,
    requiredFeatures: ['smsNotifications', 'autoSmsAlerts'],
  },

  // Guardian portal visibility
  guardianShowFees: {
    type: 'boolean',
    defaultValue: true,
    lockedValue: false,
    requiredFeatures: ['guardianAccess'],
  },
  guardianShowAttendance: {
    type: 'boolean',
    defaultValue: true,
    lockedValue: false,
    requiredFeatures: ['guardianAccess'],
  },
  guardianShowResults: {
    type: 'boolean',
    defaultValue: false,
    lockedValue: false,
    requiredFeatures: ['guardianAccess', 'examsAndResults'],
  },
  guardianShowHomework: {
    type: 'boolean',
    defaultValue: false,
    lockedValue: false,
    requiredFeatures: ['guardianAccess', 'homeworkModule'],
  },

  // Finance & Receipts
  allowPartialPayments: {
    type: 'boolean',
    defaultValue: true,
    lockedValue: true,
    requiredFeatures: [],
  },
  autoIncomeOnFeePayment: {
    type: 'boolean',
    defaultValue: true,
    lockedValue: false,
    requiredFeatures: ['autoIncomeTracking'],
  },
  invoiceShowLogo: {
    type: 'boolean',
    defaultValue: false,
    lockedValue: false,
    requiredFeatures: ['customBranding'],
  },
  invoiceFooterText: {
    type: 'string',
    defaultValue: '',
    lockedValue: '',
    maxLength: 200,
    requiredFeatures: ['customBranding'],
  },

  // Academic & Attendance Policy
  attendanceEditWindowDays: {
    type: 'number',
    defaultValue: 7,
    min: -1,
    max: 365,
    requiredFeatures: [],
    planCapKey: 'attendanceEditWindowDays',
  },
  defaultLanguage: {
    type: 'string',
    defaultValue: 'bn',
    enum: ['bn', 'en'],
    requiredFeatures: [],
  },
});

const SETTING_KEYS = Object.freeze(Object.keys(SETTING_DEFINITIONS));

const SUBSCRIPTION_STATUSES = Object.freeze([
  'trial',
  'active',
  'grace_period',
  'expired',
  'suspended',
]);

const BILLING_CYCLES = Object.freeze(['monthly', 'yearly', 'lifetime']);

module.exports = {
  FEATURE_KEYS,
  LIMIT_KEYS,
  FALLBACK_LIMITS,
  FALLBACK_FEATURES,
  SETTING_DEFINITIONS,
  SETTING_KEYS,
  SUBSCRIPTION_STATUSES,
  BILLING_CYCLES,
};
