'use strict';

const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const sharp = require('sharp');
const {
  PutObjectCommand,
  DeleteObjectCommand,
  ListObjectsV2Command,
} = require('@aws-sdk/client-s3');
const School = require('../src/models/School');
const { invalidateSchoolCache } = require('../src/services/entitlements');
const { setS3ClientForTests } = require('../src/utils/r2Storage');
const {
  setupTestEnvironment,
  teardownTestEnvironment,
  api,
  createTestSchoolAndAdmin,
} = require('./helpers');

describe('Cloudflare R2 Image Storage, Quota & Orphan Cleanup', () => {
  const savedEnv = {};
  const R2_ENV_KEYS = [
    'R2_ACCOUNT_ID',
    'R2_ACCESS_KEY_ID',
    'R2_SECRET_ACCESS_KEY',
    'R2_BUCKET_NAME',
    'R2_PUBLIC_URL',
  ];

  // In-memory mock R2 bucket: Map<key, Buffer>
  const bucketObjects = new Map();
  const deletedKeys = [];

  const mockS3Client = {
    async send(command) {
      if (command instanceof PutObjectCommand) {
        const { Key, Body } = command.input;
        bucketObjects.set(Key, Buffer.from(Body));
        return {};
      }
      if (command instanceof DeleteObjectCommand) {
        const { Key } = command.input;
        deletedKeys.push(Key);
        bucketObjects.delete(Key);
        return {};
      }
      if (command instanceof ListObjectsV2Command) {
        const { Prefix = '' } = command.input;
        const Contents = [];
        for (const [key, buf] of bucketObjects.entries()) {
          if (key.startsWith(Prefix)) {
            Contents.push({ Key: key, Size: buf.length });
          }
        }
        return { Contents, IsTruncated: false };
      }
      throw new Error(`Unexpected S3 command in test: ${command.constructor.name}`);
    },
  };

  let samplePngDataUrl = '';

  before(async () => {
    for (const k of R2_ENV_KEYS) {
      savedEnv[k] = process.env[k];
    }

    await setupTestEnvironment();

    const pngBuf = await sharp({
      create: {
        width: 800,
        height: 600,
        channels: 4,
        background: { r: 50, g: 120, b: 220, alpha: 0.9 },
      },
    })
      .png()
      .toBuffer();

    samplePngDataUrl = `data:image/png;base64,${pngBuf.toString('base64')}`;
  });

  beforeEach(() => {
    process.env.R2_ACCOUNT_ID = 'test-account-id';
    process.env.R2_ACCESS_KEY_ID = 'test-access-key';
    process.env.R2_SECRET_ACCESS_KEY = 'test-secret-key';
    process.env.R2_BUCKET_NAME = 'school-erp-test-bucket';
    process.env.R2_PUBLIC_URL = 'https://media.test-school.com';
    setS3ClientForTests(mockS3Client);
    bucketObjects.clear();
    deletedKeys.length = 0;
  });

  after(async () => {
    setS3ClientForTests(null);
    for (const k of R2_ENV_KEYS) {
      if (savedEnv[k] === undefined) delete process.env[k];
      else process.env[k] = savedEnv[k];
    }
    await teardownTestEnvironment();
  });

  it('converts uploaded student photos to resized WebP in R2 and rejects non-image payloads', async () => {
    const tenant = await createTestSchoolAndAdmin('R2StudentPhoto');

    // Reject SVG / non-raster payloads
    const fakeSvg = `data:image/svg+xml;base64,${Buffer.from('<svg><script>alert(1)</script></svg>').toString('base64')}`;
    const badRes = await api('POST', '/api/students/photo', { image: fakeSvg }, tenant.token);
    assert.equal(badRes.status, 400);
    assert.equal(bucketObjects.size, 0);

    // Valid PNG -> resized WebP in schools/<schoolId>/students/<uuid>.webp
    const okRes = await api('POST', '/api/students/photo', { image: samplePngDataUrl }, tenant.token);
    assert.equal(okRes.status, 200);
    assert.equal(okRes.body.success, true);

    const { url, publicId } = okRes.body.data;
    assert.ok(url.startsWith(`https://media.test-school.com/schools/${tenant.schoolId}/students/`));
    assert.ok(url.endsWith('.webp'));
    assert.equal(url, `https://media.test-school.com/${publicId}`);
    assert.equal(bucketObjects.size, 1);

    // Verify stored bytes are genuine WebP resized within 600x600
    const storedBuf = bucketObjects.get(publicId);
    const meta = await sharp(storedBuf).metadata();
    assert.equal(meta.format, 'webp');
    assert.ok(meta.width <= 600 && meta.height <= 600);
  });

  it('gates logo uploads behind customBranding feature and stores under logos/ prefix', async () => {
    const tenant = await createTestSchoolAndAdmin('R2LogoSchool');

    // Downgrade to free plan (customBranding: false)
    await School.findByIdAndUpdate(tenant.schoolId, { $set: { plan_slug: 'free' } });
    invalidateSchoolCache(tenant.schoolId);

    const blocked = await api(
      'POST',
      '/api/students/photo',
      { image: samplePngDataUrl, type: 'logo' },
      tenant.token
    );
    assert.equal(blocked.status, 403);
    assert.equal(blocked.body.code, 'PLAN_FEATURE_REQUIRED');
    assert.equal(blocked.body.feature, 'customBranding');

    // Upgrade back to pro plan (customBranding: true)
    await School.findByIdAndUpdate(tenant.schoolId, { $set: { plan_slug: 'pro' } });
    invalidateSchoolCache(tenant.schoolId);

    const allowed = await api(
      'POST',
      '/api/students/photo',
      { image: samplePngDataUrl, type: 'logo' },
      tenant.token
    );
    assert.equal(allowed.status, 200);
    assert.ok(allowed.body.data.publicId.startsWith(`schools/${tenant.schoolId}/logos/`));
  });

  it('enforces maxPhotoUploadsMb quota per school', async () => {
    const tenant = await createTestSchoolAndAdmin('R2QuotaSchool');

    // Pre-populate 2 MB in mock R2 bucket under this school's prefix and set limit to 1 MB
    bucketObjects.set(
      `schools/${tenant.schoolId}/students/existing.webp`,
      Buffer.alloc(2 * 1024 * 1024, 1)
    );
    await School.findByIdAndUpdate(tenant.schoolId, {
      $set: { 'custom_limits.maxPhotoUploadsMb': 1 },
    });
    invalidateSchoolCache(tenant.schoolId);

    const res = await api('POST', '/api/students/photo', { image: samplePngDataUrl }, tenant.token);
    assert.equal(res.status, 403);
    assert.equal(res.body.code, 'QUOTA_EXCEEDED');
    assert.equal(res.body.metric, 'photoUploadsMb');
  });

  it('cleans up old R2 objects when updating or deleting profile, student, and school logo', async () => {
    const tenant = await createTestSchoolAndAdmin('R2CleanupSchool');

    // 1. Profile photo upload + replacement
    const prof1 = await api('PATCH', '/api/profile', { photoBase64: samplePngDataUrl }, tenant.token);
    assert.equal(prof1.status, 200);
    const firstProfileUrl = prof1.body.data.photoUrl;
    const firstProfileKey = firstProfileUrl.replace('https://media.test-school.com/', '');
    assert.ok(bucketObjects.has(firstProfileKey));

    const prof2 = await api('PATCH', '/api/profile', { photoBase64: samplePngDataUrl }, tenant.token);
    assert.equal(prof2.status, 200);
    assert.notEqual(prof2.body.data.photoUrl, firstProfileUrl);
    assert.equal(bucketObjects.has(firstProfileKey), false, 'Old profile R2 object should be deleted');

    // 2. Student photo replacement + student deletion
    const up1 = await api('POST', '/api/students/photo', { image: samplePngDataUrl }, tenant.token);
    const up2 = await api('POST', '/api/students/photo', { image: samplePngDataUrl }, tenant.token);
    const key1 = up1.body.data.publicId;
    const key2 = up2.body.data.publicId;

    const createdStudent = await api(
      'POST',
      '/api/students',
      { name: 'Photo Student', class: 'Six', photoUrl: up1.body.data.url },
      tenant.token
    );
    assert.equal(createdStudent.status, 201);
    const studentId = createdStudent.body.data._id;

    // Replace photoUrl -> key1 deleted, key2 kept
    const updatedStudent = await api(
      'PATCH',
      `/api/students/${studentId}`,
      { photoUrl: up2.body.data.url },
      tenant.token
    );
    assert.equal(updatedStudent.status, 200);
    assert.equal(bucketObjects.has(key1), false, 'Replaced student photo should be deleted from R2');
    assert.equal(bucketObjects.has(key2), true);

    // Delete student -> key2 deleted
    const delStudent = await api('DELETE', `/api/students/${studentId}`, null, tenant.token);
    assert.equal(delStudent.status, 200);
    assert.equal(bucketObjects.has(key2), false, 'Deleted student photo should be deleted from R2');

    // 3. School logo replacement (and ignoring legacy Cloudinary URLs)
    await api(
      'PATCH',
      '/api/settings',
      { name: 'Cleanup School', logoUrl: 'https://res.cloudinary.com/demo/image/upload/old.png' },
      tenant.token
    );
    const logoUpload = await api(
      'POST',
      '/api/students/photo',
      { image: samplePngDataUrl, type: 'logo' },
      tenant.token
    );
    const logoKey = logoUpload.body.data.publicId;

    await api('PATCH', '/api/settings', { logoUrl: logoUpload.body.data.url }, tenant.token);
    assert.equal(bucketObjects.has(logoKey), true);

    // Clearing logoUrl deletes logoKey from R2
    await api('PATCH', '/api/settings', { logoUrl: '' }, tenant.token);
    assert.equal(bucketObjects.has(logoKey), false, 'Cleared school logo should be deleted from R2');

    // 4. School website upload + slide deletion cleanup
    const webUpload = await api(
      'POST',
      '/api/website/upload',
      { image: samplePngDataUrl, folder: 'slides' },
      tenant.token
    );
    assert.equal(webUpload.status, 200);
    const slideKey = webUpload.body.data.publicId;
    assert.ok(slideKey.startsWith(`schools/${tenant.schoolId}/website/slides/`));
    assert.equal(bucketObjects.has(slideKey), true);

    const slideCreated = await api(
      'POST',
      '/api/website/slides',
      { imageUrl: webUpload.body.data.url, title: 'Hero Banner' },
      tenant.token
    );
    assert.equal(slideCreated.status, 201);

    const slideDeleted = await api(
      'DELETE',
      `/api/website/slides/${slideCreated.body.data._id}`,
      null,
      tenant.token
    );
    assert.equal(slideDeleted.status, 200);
    assert.equal(bucketObjects.has(slideKey), false, 'Deleted website slide image should be removed from R2');
  });
});
