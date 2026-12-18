/**
 * Idempotent migration script to copy existing Cloudinary images (`res.cloudinary.com`)
 * across Student.photoUrl, User.photoUrl, and School.logoUrl into Cloudflare R2
 * (converting to optimized WebP via Sharp) and rewrite the MongoDB URLs.
 *
 * Usage (from `backend/`):
 *   node scripts/migrateCloudinaryToR2.js --dry-run
 *   node scripts/migrateCloudinaryToR2.js
 */
'use strict';

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const mongoose = require('mongoose');
const Student = require('../src/models/Student');
const User = require('../src/models/User');
const School = require('../src/models/School');
const SiteSlide = require('../src/models/SiteSlide');
const SitePerson = require('../src/models/SitePerson');
const SitePost = require('../src/models/SitePost');
const SiteGalleryItem = require('../src/models/SiteGalleryItem');
const SitePage = require('../src/models/SitePage');
const {
  isR2Configured,
  transformToWebp,
  uploadWebpBufferToR2,
} = require('../src/utils/r2Storage');

const DRY_RUN = process.argv.includes('--dry-run');
const CLOUDINARY_REGEX = /res\.cloudinary\.com/i;

async function migrateCollection({
  label,
  Model,
  urlField,
  getSchoolId,
  category,
  subfolder = '',
  maxWidth,
  maxHeight,
  quality,
}) {
  const docs = await Model.find({ [urlField]: CLOUDINARY_REGEX })
    .select(`_id school_id ${urlField}`)
    .lean();

  console.log(`\n[${label}] Found ${docs.length} record(s) with Cloudinary URLs.`);

  let migrated = 0;
  let failed = 0;

  for (const doc of docs) {
    const sourceUrl = doc[urlField];
    const schoolId = getSchoolId(doc);
    if (!schoolId) {
      console.warn(`  [SKIP] ${label} ${doc._id} has no schoolId (${sourceUrl})`);
      failed += 1;
      continue;
    }

    if (DRY_RUN) {
      console.log(`  [DRY-RUN] Would migrate ${label} ${doc._id} (school=${schoolId}): ${sourceUrl}`);
      migrated += 1;
      continue;
    }

    try {
      const response = await fetch(sourceUrl);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} fetching ${sourceUrl}`);
      }
      const arrayBuf = await response.arrayBuffer();
      const inputBuffer = Buffer.from(arrayBuf);

      const webpBuffer = await transformToWebp(inputBuffer, {
        maxWidth,
        maxHeight,
        quality,
      });

      const uploaded = await uploadWebpBufferToR2(webpBuffer, {
        schoolId: String(schoolId),
        category,
        subfolder,
        skipQuotaCheck: true,
      });

      await Model.updateOne({ _id: doc._id }, { $set: { [urlField]: uploaded.url } });
      console.log(`  [OK] ${label} ${doc._id} -> ${uploaded.url} (${uploaded.bytes} bytes)`);
      migrated += 1;
    } catch (err) {
      console.error(`  [FAIL] ${label} ${doc._id}: ${err.message}`);
      failed += 1;
    }
  }

  return { found: docs.length, migrated, failed };
}

async function run() {
  if (!process.env.MONGODB_URI) {
    console.error('Error: MONGODB_URI is not set in backend/.env');
    process.exit(1);
  }

  if (!DRY_RUN && !isR2Configured()) {
    console.error('Error: Cloudflare R2 environment variables (R2_*) are not fully configured.');
    process.exit(1);
  }

  console.log(DRY_RUN ? '=== CLOUDINARY -> R2 MIGRATION (DRY RUN) ===' : '=== CLOUDINARY -> R2 MIGRATION ===');
  await mongoose.connect(process.env.MONGODB_URI);

  try {
    const studentStats = await migrateCollection({
      label: 'Student',
      Model: Student,
      urlField: 'photoUrl',
      getSchoolId: (doc) => doc.school_id,
      category: 'students',
      maxWidth: 600,
      maxHeight: 600,
      quality: 78,
    });

    const userStats = await migrateCollection({
      label: 'User',
      Model: User,
      urlField: 'photoUrl',
      getSchoolId: (doc) => doc.school_id,
      category: 'profiles',
      maxWidth: 400,
      maxHeight: 400,
      quality: 78,
    });

    const schoolStats = await migrateCollection({
      label: 'School',
      Model: School,
      urlField: 'logoUrl',
      getSchoolId: (doc) => doc._id,
      category: 'logos',
      maxWidth: 400,
      maxHeight: 400,
      quality: 85,
    });

    const websiteTargets = [
      { label: 'SiteSlide', Model: SiteSlide, urlField: 'imageUrl', subfolder: 'slides' },
      { label: 'SitePerson', Model: SitePerson, urlField: 'photoUrl', subfolder: 'people' },
      { label: 'SitePost', Model: SitePost, urlField: 'coverImageUrl', subfolder: 'posts' },
      { label: 'SiteGalleryItem', Model: SiteGalleryItem, urlField: 'imageUrl', subfolder: 'gallery' },
      { label: 'SitePage', Model: SitePage, urlField: 'coverImageUrl', subfolder: 'pages' },
    ];
    let websiteFound = 0;
    let websiteMigrated = 0;
    let websiteFailed = 0;
    for (const target of websiteTargets) {
      const stats = await migrateCollection({
        ...target,
        getSchoolId: (doc) => doc.school_id,
        category: 'website',
        maxWidth: 1600,
        maxHeight: 1200,
        quality: 82,
      });
      websiteFound += stats.found;
      websiteMigrated += stats.migrated;
      websiteFailed += stats.failed;
    }

    console.log('\n=== SUMMARY ===');
    console.log(`Students : ${studentStats.migrated}/${studentStats.found} migrated (${studentStats.failed} failed)`);
    console.log(`Users    : ${userStats.migrated}/${userStats.found} migrated (${userStats.failed} failed)`);
    console.log(`Schools  : ${schoolStats.migrated}/${schoolStats.found} migrated (${schoolStats.failed} failed)`);
    console.log(`Website  : ${websiteMigrated}/${websiteFound} migrated (${websiteFailed} failed)`);
  } finally {
    await mongoose.disconnect();
  }
}

run().catch((err) => {
  console.error('Migration aborted with error:', err);
  process.exit(1);
});
