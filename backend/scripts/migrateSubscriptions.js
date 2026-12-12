/**
 * Idempotent production migration script for Subscription, Settings & Tenant Limitations.
 *
 * Safely backfills existing SubscriptionPlan and School documents with new fields
 * (`pricing`, `limits`, expanded `features`, `settingDefaults`, `subscription_status`,
 * `billing_cycle`, `subscription_started_at`, `custom_limits.maxStaff`) WITHOUT
 * overwriting any values already customized in production.
 *
 * Usage:
 *   node scripts/migrateSubscriptions.js --dry-run
 *   node scripts/migrateSubscriptions.js
 */
'use strict';

require('dotenv').config();
const mongoose = require('mongoose');
const SubscriptionPlan = require('../src/models/SubscriptionPlan');
const School = require('../src/models/School');

const DRY_RUN = process.argv.includes('--dry-run');

// Recommended defaults for new feature flags per standard slug when not yet set on existing plans
const PLAN_FEATURE_BACKFILL = {
  free: {
    customFeeCategories: false,
    examsAndResults: false,
    homeworkModule: false,
    schoolNotices: false,
    admitCardsAndIds: false,
    autoSmsAlerts: false,
    bulkStudentImport: false,
    customBranding: false,
    customStudentId: false,
  },
  standard: {
    customFeeCategories: true,
    examsAndResults: true,
    homeworkModule: true,
    schoolNotices: true,
    admitCardsAndIds: true,
    autoSmsAlerts: false,
    bulkStudentImport: true,
    customBranding: true,
    customStudentId: false,
  },
  pro: {
    customFeeCategories: true,
    examsAndResults: true,
    homeworkModule: true,
    schoolNotices: true,
    admitCardsAndIds: true,
    autoSmsAlerts: true,
    bulkStudentImport: true,
    customBranding: true,
    customStudentId: true,
  },
};

const PLAN_LIMIT_BACKFILL = {
  free: {
    maxTeachers: 0,
    maxClasses: 8,
    maxExamsPerSession: 2,
    maxBulkImportRows: 0,
    maxPhotoUploadsMb: 25,
    maxMonthlySmsSends: 0,
  },
  standard: {
    maxTeachers: 10,
    maxClasses: 20,
    maxExamsPerSession: 10,
    maxBulkImportRows: 100,
    maxPhotoUploadsMb: 250,
    maxMonthlySmsSends: 2000,
  },
  pro: {
    maxTeachers: -1,
    maxClasses: -1,
    maxExamsPerSession: -1,
    maxBulkImportRows: -1,
    maxPhotoUploadsMb: -1,
    maxMonthlySmsSends: -1,
  },
};

const PLAN_SETTING_DEFAULTS = {
  free: {
    autoSmsOnAbsent: false,
    autoSmsOnFeeGenerate: false,
    autoSmsOnPayment: false,
    guardianShowFees: false,
    guardianShowAttendance: false,
    guardianShowResults: false,
    guardianShowHomework: false,
    invoiceShowLogo: false,
    allowPartialPayments: true,
    attendanceEditWindowDays: 3,
  },
  standard: {
    autoSmsOnAbsent: false,
    autoSmsOnFeeGenerate: false,
    autoSmsOnPayment: false,
    guardianShowFees: true,
    guardianShowAttendance: true,
    guardianShowResults: true,
    guardianShowHomework: true,
    invoiceShowLogo: true,
    allowPartialPayments: true,
    attendanceEditWindowDays: 14,
  },
  pro: {
    autoSmsOnAbsent: true,
    autoSmsOnFeeGenerate: true,
    autoSmsOnPayment: true,
    guardianShowFees: true,
    guardianShowAttendance: true,
    guardianShowResults: true,
    guardianShowHomework: true,
    invoiceShowLogo: true,
    allowPartialPayments: true,
    attendanceEditWindowDays: -1,
  },
};

async function migratePlans() {
  const plans = await SubscriptionPlan.find().lean();
  let updated = 0;

  for (const plan of plans) {
    const slug = (plan.slug || 'free').toLowerCase();
    const setObj = {};

    // Pricing backfill
    if (!plan.pricing || plan.pricing.monthly == null) {
      const monthly = plan.price ?? 0;
      setObj['pricing.monthly'] = monthly;
      setObj['pricing.yearly'] = plan.pricing?.yearly ?? monthly * 10;
      setObj['pricing.currency'] = plan.pricing?.currency || plan.currency || 'BDT';
    }

    if (plan.gracePeriodDays == null) {
      setObj.gracePeriodDays = slug === 'pro' ? 14 : 7;
    }
    if (plan.monthlyBonusSms == null) {
      setObj.monthlyBonusSms = slug === 'pro' ? 300 : slug === 'standard' ? 100 : 0;
    }
    if (plan.isPublic == null) {
      setObj.isPublic = true;
    }

    // Limits backfill (preserve existing top-level maxStudents / maxAdmins)
    const limDefaults = PLAN_LIMIT_BACKFILL[slug] || PLAN_LIMIT_BACKFILL.standard;
    if (plan.limits?.maxStudents == null) setObj['limits.maxStudents'] = plan.maxStudents ?? 50;
    if (plan.limits?.maxStaff == null) setObj['limits.maxStaff'] = plan.maxAdmins ?? 1;
    for (const [k, v] of Object.entries(limDefaults)) {
      if (plan.limits?.[k] == null) {
        setObj[`limits.${k}`] = v;
      }
    }

    // Feature backfill (only set keys currently missing/undefined)
    const featDefaults = PLAN_FEATURE_BACKFILL[slug] || PLAN_FEATURE_BACKFILL.standard;
    for (const [k, v] of Object.entries(featDefaults)) {
      if (plan.features?.[k] === undefined) {
        setObj[`features.${k}`] = v;
      }
    }

    // Setting defaults backfill
    const settingDefaults = PLAN_SETTING_DEFAULTS[slug] || PLAN_SETTING_DEFAULTS.standard;
    for (const [k, v] of Object.entries(settingDefaults)) {
      if (plan.settingDefaults?.[k] === undefined) {
        setObj[`settingDefaults.${k}`] = v;
      }
    }

    if (Object.keys(setObj).length > 0) {
      updated += 1;
      console.log(`[Plan] ${DRY_RUN ? '(dry-run) ' : ''}Backfilling '${plan.slug}':`, Object.keys(setObj).join(', '));
      if (!DRY_RUN) {
        await SubscriptionPlan.updateOne({ _id: plan._id }, { $set: setObj });
      }
    }
  }

  console.log(`Plans checked: ${plans.length}, updated: ${updated}`);
}

async function migrateSchools() {
  const schools = await School.find().lean();
  let updated = 0;

  for (const school of schools) {
    const setObj = {};

    // Normalize legacy subscription_plan field if present and plan_slug is missing
    if (!school.plan_slug) {
      setObj.plan_slug = (school.subscription_plan || 'free').toLowerCase();
    }
    if (!school.billing_cycle) {
      setObj.billing_cycle = 'monthly';
    }
    if (!school.subscription_status) {
      setObj.subscription_status = 'active';
    }
    if (!school.subscription_started_at) {
      setObj.subscription_started_at = school.createdAt || new Date();
    }
    // Mirror legacy custom_limits.maxAdmins into custom_limits.maxStaff if unset
    if (school.custom_limits?.maxAdmins != null && school.custom_limits?.maxStaff == null) {
      setObj['custom_limits.maxStaff'] = school.custom_limits.maxAdmins;
    }

    if (Object.keys(setObj).length > 0) {
      updated += 1;
      console.log(`[School] ${DRY_RUN ? '(dry-run) ' : ''}Backfilling '${school.slug}':`, Object.keys(setObj).join(', '));
      if (!DRY_RUN) {
        await School.updateOne({ _id: school._id }, { $set: setObj });
      }
    }
  }

  console.log(`Schools checked: ${schools.length}, updated: ${updated}`);
}

async function run() {
  const MONGO_URI = process.env.MONGODB_URI || process.env.MONGO_URI || 'mongodb://localhost:27017/school_management';
  await mongoose.connect(MONGO_URI);
  console.log(`Connected to MongoDB${DRY_RUN ? ' (DRY RUN MODE)' : ''}`);

  await migratePlans();
  await migrateSchools();

  console.log('\nMigration complete.');
  await mongoose.disconnect();
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
