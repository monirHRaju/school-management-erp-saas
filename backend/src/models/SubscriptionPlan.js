'use strict';

const mongoose = require('mongoose');

const subscriptionPlanSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    description: { type: String, trim: true, default: '' },
    badgeText: { type: String, trim: true, default: '' },

    // Legacy top-level price & currency (kept synced with pricing.monthly / pricing.currency)
    price: { type: Number, required: true, default: 0 },
    currency: { type: String, default: 'BDT' },
    pricing: {
      monthly: { type: Number, default: 0 },
      yearly: { type: Number, default: 0 },
      currency: { type: String, default: 'BDT' },
    },

    trialDays: { type: Number, default: 0 },
    gracePeriodDays: { type: Number, default: 7 },
    monthlyBonusSms: { type: Number, default: 0 },

    // Legacy top-level limits (kept synced with limits.maxStudents / limits.maxStaff)
    maxStudents: { type: Number, default: 50 }, // -1 = unlimited
    maxAdmins: { type: Number, default: 1 },    // -1 = unlimited

    // Expanded resource quotas (-1 = unlimited, null for maxGuardians = follow maxStudents)
    limits: {
      maxStudents:        { type: Number, default: 50 },
      maxStaff:           { type: Number, default: 1 },
      maxTeachers:        { type: Number, default: -1 },
      maxGuardians:       { type: Number, default: null },
      maxClasses:         { type: Number, default: -1 },
      maxExamsPerSession: { type: Number, default: -1 },
      maxBulkImportRows:  { type: Number, default: -1 },
      maxPhotoUploadsMb:  { type: Number, default: -1 },
      maxMonthlySmsSends: { type: Number, default: -1 },
    },

    features: {
      // Finance & Fees
      bulkFeeGeneration:     { type: Boolean, default: false },
      incomeExpenseTracking: { type: Boolean, default: false },
      autoIncomeTracking:    { type: Boolean, default: false },
      customFeeCategories:   { type: Boolean, default: false },

      // Academics & Communication
      examsAndResults:       { type: Boolean, default: false },
      homeworkModule:        { type: Boolean, default: false },
      schoolNotices:         { type: Boolean, default: false },
      admitCardsAndIds:      { type: Boolean, default: false },

      // Users & Portals
      multipleRoles:         { type: Boolean, default: false }, // teacher, accountant roles
      guardianAccess:        { type: Boolean, default: false },

      // Messaging & Reports
      smsNotifications:      { type: Boolean, default: false },
      autoSmsAlerts:         { type: Boolean, default: false },
      exportReports:         { type: Boolean, default: false },
      bulkStudentImport:     { type: Boolean, default: false },

      // Branding & Customization
      customBranding:        { type: Boolean, default: false },
      customStudentId:       { type: Boolean, default: false },
      website:               { type: Boolean, default: false },
    },

    // Plan-level default settings & numeric caps for subscription-wise tenant settings
    settingDefaults: {
      autoSmsOnAbsent:          { type: Boolean, default: false },
      autoSmsOnFeeGenerate:     { type: Boolean, default: false },
      autoSmsOnPayment:         { type: Boolean, default: false },
      guardianShowFees:         { type: Boolean, default: true },
      guardianShowAttendance:   { type: Boolean, default: true },
      guardianShowResults:      { type: Boolean, default: false },
      guardianShowHomework:     { type: Boolean, default: false },
      invoiceShowLogo:          { type: Boolean, default: false },
      allowPartialPayments:     { type: Boolean, default: true },
      attendanceEditWindowDays: { type: Number, default: 7 }, // -1 = unlimited
    },

    isActive: { type: Boolean, default: true },
    isPublic: { type: Boolean, default: true }, // hide private/enterprise plans from public pricing
    mostPopular: { type: Boolean, default: false },
    order: { type: Number, default: 0 }, // display ordering (ascending)
  },
  { timestamps: true }
);

// Keep legacy top-level fields and nested pricing/limits fields in sync on save
subscriptionPlanSchema.pre('validate', function syncLegacyFields(next) {
  if (!this.pricing) this.pricing = {};
  const monthlyDirect = this.isDirectModified('pricing.monthly') || this.isDirectModified('pricing');
  const priceDirect = this.isDirectModified('price');
  if (monthlyDirect && !priceDirect && this.pricing.monthly != null) {
    this.price = this.pricing.monthly;
  } else if (priceDirect || this.pricing.monthly == null) {
    this.pricing.monthly = this.price ?? 0;
  }

  const currencyNestedDirect = this.isDirectModified('pricing.currency') || (this.isDirectModified('pricing') && this.pricing.currency);
  const currencyDirect = this.isDirectModified('currency');
  if (currencyNestedDirect && !currencyDirect) {
    this.currency = this.pricing.currency;
  } else if (currencyDirect || !this.pricing.currency) {
    this.pricing.currency = this.currency || 'BDT';
  }
  if (this.pricing.yearly == null) {
    this.pricing.yearly = (this.pricing.monthly || 0) * 10;
  }

  if (!this.limits) this.limits = {};
  const studentsNestedDirect = this.isDirectModified('limits.maxStudents') || (this.isDirectModified('limits') && this.limits.maxStudents != null);
  const studentsDirect = this.isDirectModified('maxStudents');
  if (studentsNestedDirect && !studentsDirect) {
    this.maxStudents = this.limits.maxStudents;
  } else if (studentsDirect || this.limits.maxStudents == null) {
    this.limits.maxStudents = this.maxStudents ?? 50;
  }

  const staffNestedDirect = this.isDirectModified('limits.maxStaff') || (this.isDirectModified('limits') && this.limits.maxStaff != null);
  const adminsDirect = this.isDirectModified('maxAdmins');
  if (staffNestedDirect && !adminsDirect) {
    this.maxAdmins = this.limits.maxStaff;
  } else if (adminsDirect || this.limits.maxStaff == null) {
    this.limits.maxStaff = this.maxAdmins ?? 1;
  }

  next();
});

module.exports = mongoose.model('SubscriptionPlan', subscriptionPlanSchema);
