/**
 * Seed subscription plans into MongoDB.
 * Run: node scripts/seedPlans.js
 * Options: --fresh  → drops existing plans before seeding
 */
require('dotenv').config();
const mongoose = require('mongoose');
const SubscriptionPlan = require('../src/models/SubscriptionPlan');

const plans = [
  {
    name: 'Free',
    slug: 'free',
    description: 'Essential student, fee, and attendance management for small schools.',
    badgeText: '',
    price: 0,
    currency: 'BDT',
    pricing: { monthly: 0, yearly: 0, currency: 'BDT' },
    trialDays: 0,
    gracePeriodDays: 7,
    monthlyBonusSms: 0,
    maxStudents: 50,
    maxAdmins: 1,
    limits: {
      maxStudents: 50,
      maxStaff: 1,
      maxTeachers: 0,
      maxGuardians: 50,
      maxClasses: 8,
      maxExamsPerSession: 2,
      maxBulkImportRows: 0,
      maxPhotoUploadsMb: 25,
      maxMonthlySmsSends: 0,
    },
    features: {
      bulkFeeGeneration: false,
      incomeExpenseTracking: false,
      autoIncomeTracking: false,
      customFeeCategories: false,
      examsAndResults: false,
      homeworkModule: false,
      schoolNotices: false,
      admitCardsAndIds: false,
      multipleRoles: false,
      guardianAccess: false,
      smsNotifications: false,
      autoSmsAlerts: false,
      exportReports: false,
      bulkStudentImport: false,
      customBranding: false,
      customStudentId: false,
      website: false,
    },
    settingDefaults: {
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
    isActive: true,
    isPublic: true,
    mostPopular: false,
    order: 0,
  },
  {
    name: 'Standard',
    slug: 'standard',
    description: 'Complete school operations including exams, results, guardian portal, and SMS.',
    badgeText: 'Best Value',
    price: 700,
    currency: 'BDT',
    pricing: { monthly: 700, yearly: 7000, currency: 'BDT' },
    trialDays: 0,
    gracePeriodDays: 7,
    monthlyBonusSms: 100,
    maxStudents: 250,
    maxAdmins: 3,
    limits: {
      maxStudents: 250,
      maxStaff: 3,
      maxTeachers: 10,
      maxGuardians: 250,
      maxClasses: 20,
      maxExamsPerSession: 10,
      maxBulkImportRows: 100,
      maxPhotoUploadsMb: 250,
      maxMonthlySmsSends: 2000,
    },
    features: {
      bulkFeeGeneration: true,
      incomeExpenseTracking: true,
      autoIncomeTracking: true,
      customFeeCategories: true,
      examsAndResults: true,
      homeworkModule: true,
      schoolNotices: true,
      admitCardsAndIds: true,
      multipleRoles: true,
      guardianAccess: true,
      smsNotifications: true,
      autoSmsAlerts: false,
      exportReports: false,
      bulkStudentImport: true,
      customBranding: true,
      customStudentId: false,
      website: false,
    },
    settingDefaults: {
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
    isActive: true,
    isPublic: true,
    mostPopular: true,
    order: 1,
  },
  {
    name: 'Pro',
    slug: 'pro',
    description: 'Unlimited staff, automated SMS alerts, full report exports, and priority scale.',
    badgeText: 'Full Power',
    price: 1200,
    currency: 'BDT',
    pricing: { monthly: 1200, yearly: 12000, currency: 'BDT' },
    trialDays: 0,
    gracePeriodDays: 14,
    monthlyBonusSms: 300,
    maxStudents: 800,
    maxAdmins: -1, // unlimited
    limits: {
      maxStudents: 800,
      maxStaff: -1,
      maxTeachers: -1,
      maxGuardians: -1,
      maxClasses: -1,
      maxExamsPerSession: -1,
      maxBulkImportRows: -1,
      maxPhotoUploadsMb: -1,
      maxMonthlySmsSends: -1,
    },
    features: {
      bulkFeeGeneration: true,
      incomeExpenseTracking: true,
      autoIncomeTracking: true,
      customFeeCategories: true,
      examsAndResults: true,
      homeworkModule: true,
      schoolNotices: true,
      admitCardsAndIds: true,
      multipleRoles: true,
      guardianAccess: true,
      smsNotifications: true,
      autoSmsAlerts: true,
      exportReports: true,
      bulkStudentImport: true,
      customBranding: true,
      customStudentId: true,
      website: true,
    },
    settingDefaults: {
      autoSmsOnAbsent: true,
      autoSmsOnFeeGenerate: true,
      autoSmsOnPayment: true,
      guardianShowFees: true,
      guardianShowAttendance: true,
      guardianShowResults: true,
      guardianShowHomework: true,
      invoiceShowLogo: true,
      allowPartialPayments: true,
      attendanceEditWindowDays: -1, // unlimited
    },
    isActive: true,
    isPublic: true,
    mostPopular: false,
    order: 2,
  },
];

async function run() {
  const MONGO_URI = process.env.MONGODB_URI || process.env.MONGO_URI || 'mongodb://localhost:27017/school_management';
  await mongoose.connect(MONGO_URI);
  console.log('Connected to MongoDB');

  if (process.argv.includes('--fresh')) {
    await SubscriptionPlan.deleteMany({});
    console.log('Existing plans removed.');
  }

  for (const plan of plans) {
    await SubscriptionPlan.updateOne(
      { slug: plan.slug },
      { $set: plan },
      { upsert: true }
    );
    console.log(`✓ Upserted plan: ${plan.name} (৳${plan.price}/mo | ৳${plan.pricing.yearly}/yr)`);
  }

  console.log('\nDone! 3 plans seeded.');
  await mongoose.disconnect();
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
