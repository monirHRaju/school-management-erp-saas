'use strict';

process.env.NODE_ENV = 'test';

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

// Never hit the real SMS gateway or live Cloudflare R2 bucket during automated tests unless explicitly stubbed
process.env.SMS_TOKEN = '';
process.env.R2_ACCOUNT_ID = '';

const mongoose = require('mongoose');
const app = require('../src/app');
const SubscriptionPlan = require('../src/models/SubscriptionPlan');
const School = require('../src/models/School');
const { invalidateAllCaches, invalidateSchoolCache } = require('../src/services/entitlements');

let server = null;
let baseUrl = '';

function getTestMongoUri() {
  if (process.env.MONGODB_URI_TEST) {
    return process.env.MONGODB_URI_TEST;
  }
  const raw = process.env.MONGODB_URI;
  if (!raw) {
    throw new Error('MONGODB_URI is not set in environment');
  }
  const parsed = new URL(raw);
  parsed.pathname = '/db_school_mgmt_erp_test';
  return parsed.toString();
}

async function clearTestDatabase() {
  if (!mongoose.connection.name || !mongoose.connection.name.endsWith('_test')) {
    throw new Error(`Refusing to clear non-test database: ${mongoose.connection.name}`);
  }
  const collections = Object.values(mongoose.connection.collections);
  await Promise.all(collections.map((col) => col.deleteMany({})));
}

async function setupTestEnvironment() {
  const testUri = getTestMongoUri();
  const parsed = new URL(testUri);
  if (!parsed.pathname.endsWith('_test')) {
    throw new Error(`Refusing to run tests on non-test database: ${parsed.pathname}`);
  }

  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(testUri);
  }
  await clearTestDatabase();
  invalidateAllCaches();

  // Seed a Pro plan with all features enabled for testing gated routes
  await SubscriptionPlan.findOneAndUpdate(
    { slug: 'pro' },
    {
      name: 'Pro Plan',
      slug: 'pro',
      price: 999,
      pricing: { monthly: 999, yearly: 9990, currency: 'BDT' },
      gracePeriodDays: 7,
      maxStudents: -1,
      maxAdmins: -1,
      limits: {
        maxStudents: -1,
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
        smsNotifications: false,
        autoSmsAlerts: false,
        incomeExpenseTracking: true,
        customFeeCategories: true,
        examsAndResults: true,
        homeworkModule: true,
        schoolNotices: true,
        admitCardsAndIds: true,
        multipleRoles: true,
        guardianAccess: true,
        exportReports: true,
        bulkStudentImport: true,
        autoIncomeTracking: true,
        customBranding: true,
        customStudentId: true,
        website: true,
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
        attendanceEditWindowDays: -1,
      },
    },
    { upsert: true }
  );

  await SubscriptionPlan.findOneAndUpdate(
    { slug: 'free' },
    {
      name: 'Free Plan',
      slug: 'free',
      price: 0,
      pricing: { monthly: 0, yearly: 0, currency: 'BDT' },
      gracePeriodDays: 7,
      maxStudents: 50,
      maxAdmins: 2,
      limits: {
        maxStudents: 50,
        maxStaff: 2,
        maxTeachers: 0,
        maxGuardians: 50,
        maxClasses: 8,
        maxExamsPerSession: 2,
        maxBulkImportRows: 0,
        maxPhotoUploadsMb: 25,
        maxMonthlySmsSends: 0,
      },
      features: {
        bulkFeeGeneration: true,
        smsNotifications: false,
        autoSmsAlerts: false,
        incomeExpenseTracking: true,
        customFeeCategories: false,
        examsAndResults: false,
        homeworkModule: false,
        schoolNotices: false,
        admitCardsAndIds: false,
        multipleRoles: true,
        guardianAccess: false,
        exportReports: false,
        bulkStudentImport: false,
        autoIncomeTracking: true,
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
    },
    { upsert: true }
  );

  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });

  return { baseUrl };
}

async function teardownTestEnvironment() {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
    server = null;
  }
  if (mongoose.connection.readyState !== 0) {
    await clearTestDatabase();
    await mongoose.disconnect();
  }
}

async function api(method, endpoint, body = null, token = null, extraHeaders = {}) {
  const headers = { 'Content-Type': 'application/json', ...extraHeaders };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${endpoint}`, {
    method,
    headers,
    body: body !== null ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, body: data, headers: res.headers };
}

let schoolCounter = 0;
async function createTestSchoolAndAdmin(label = 'School') {
  schoolCounter += 1;
  const suffix = `${Date.now()}_${schoolCounter}`;
  const email = `admin_${suffix}@test.local`;
  const password = 'Password123!';
  const slug = `school-${suffix}`;

  const reg = await api('POST', '/api/auth/register', {
    schoolName: `${label} ${suffix}`,
    slug,
    name: `Admin ${label}`,
    email,
    password,
  });

  if (reg.status !== 201) {
    throw new Error(`Failed to register test school: ${JSON.stringify(reg.body)}`);
  }

  const token = reg.body.data.token;
  const schoolId = reg.body.data.school._id;

  // Ensure school is on 'pro' plan so all features work
  await School.findByIdAndUpdate(schoolId, { $set: { plan_slug: 'pro' } });
  invalidateSchoolCache(schoolId);

  return { token, schoolId, user: reg.body.data.user, school: reg.body.data.school };
}

module.exports = {
  setupTestEnvironment,
  teardownTestEnvironment,
  api,
  createTestSchoolAndAdmin,
};
