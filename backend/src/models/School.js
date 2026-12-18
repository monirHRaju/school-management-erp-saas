'use strict';

const mongoose = require('mongoose');
const { SUBSCRIPTION_STATUSES, BILLING_CYCLES } = require('../config/subscriptionConfig');

const schoolSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    nameBn: { type: String, trim: true },
    slug: { type: String, required: true, unique: true, trim: true, lowercase: true },
    contact: { type: String, trim: true },
    address: { type: String, trim: true },

    // Subscription identity & lifecycle
    // plan_slug references SubscriptionPlan.slug (e.g. 'free', 'standard', 'pro')
    plan_slug: { type: String, default: 'free', lowercase: true, trim: true },
    billing_cycle: { type: String, enum: BILLING_CYCLES, default: 'monthly' },
    subscription_status: { type: String, enum: SUBSCRIPTION_STATUSES, default: 'active' },
    subscription_started_at: { type: Date },
    subscription_expiry: { type: Date },
    grace_period_ends_at: { type: Date },
    suspension_reason: { type: String, trim: true, default: '' },

    // Custom per-school limits set by super admin (overrides plan defaults when non-null)
    custom_limits: {
      maxStudents:        { type: Number, default: null },
      maxAdmins:          { type: Number, default: null }, // legacy alias for maxStaff
      maxStaff:           { type: Number, default: null },
      maxTeachers:        { type: Number, default: null },
      maxGuardians:       { type: Number, default: null },
      maxClasses:         { type: Number, default: null },
      maxExamsPerSession: { type: Number, default: null },
      maxBulkImportRows:  { type: Number, default: null },
      maxPhotoUploadsMb:  { type: Number, default: null },
      maxMonthlySmsSends: { type: Number, default: null },
    },

    // Custom per-school feature overrides set by super admin (absent key => inherit from plan)
    custom_features: {
      type: Map,
      of: Boolean,
      default: () => new Map(),
    },

    sms_balance: { type: Number, default: 0 },
    logoUrl: { type: String, trim: true },

    // Public school website domain metadata (primary subdomain uses `slug`)
    website: {
      customDomain: { type: String, trim: true, lowercase: true, default: '' },
    },

    // Subscription-wise tenant operational settings (validated/masked by EntitlementService)
    settings: { type: mongoose.Schema.Types.Mixed, default: {} },

    feeCategories: {
      type: [String],
      default: ['Student Fee', 'Exam Fee', 'Book Fee', 'Stationery', 'Library Fee', 'Sports Fee', 'Transport Fee', 'Admission Fee', 'Fine', 'Other'],
    },
    expenseCategories: {
      type: [String],
      default: ['Teachers Salary', 'Rents', 'Hospitality', 'Printing', 'Stationary', 'Furniture', 'Repair', 'Entertainment', 'Advertisement', 'Other'],
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('School', schoolSchema);
