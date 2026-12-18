'use strict';

const crypto = require('crypto');
const sharp = require('sharp');
const {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
  ListObjectsV2Command,
} = require('@aws-sdk/client-s3');
const { getTenantEntitlements } = require('../services/entitlements');

const ALLOWED_CATEGORIES = new Set(['students', 'profiles', 'logos', 'website']);

class StorageError extends Error {
  constructor(message, { statusCode = 500, code, metric } = {}) {
    super(message);
    this.name = 'StorageError';
    this.statusCode = statusCode;
    if (code) this.code = code;
    if (metric) this.metric = metric;
  }
}

let cachedClient = null;
let cachedClientKey = '';
let testClientOverride = null;

function getR2Config() {
  const accountId = (process.env.R2_ACCOUNT_ID || '').trim();
  const accessKeyId = (process.env.R2_ACCESS_KEY_ID || '').trim();
  const secretAccessKey = (process.env.R2_SECRET_ACCESS_KEY || '').trim();
  const bucketName = (process.env.R2_BUCKET_NAME || '').trim();
  const publicUrl = (process.env.R2_PUBLIC_URL || '').trim().replace(/\/+$/, '');

  return {
    accountId,
    accessKeyId,
    secretAccessKey,
    bucketName,
    publicUrl,
    isConfigured: Boolean(
      accountId && accessKeyId && secretAccessKey && bucketName && publicUrl
    ),
  };
}

function isR2Configured() {
  return getR2Config().isConfigured;
}

function getS3Client() {
  if (testClientOverride) {
    return testClientOverride;
  }

  const cfg = getR2Config();
  if (!cfg.isConfigured) {
    throw new StorageError(
      'Cloudflare R2 storage is not configured on the server (missing R2_* environment variables)',
      { statusCode: 500, code: 'STORAGE_NOT_CONFIGURED' }
    );
  }

  const cacheKey = `${cfg.accountId}:${cfg.accessKeyId}:${cfg.secretAccessKey}`;
  if (!cachedClient || cachedClientKey !== cacheKey) {
    cachedClient = new S3Client({
      region: 'auto',
      endpoint: `https://${cfg.accountId}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: cfg.accessKeyId,
        secretAccessKey: cfg.secretAccessKey,
      },
    });
    cachedClientKey = cacheKey;
  }

  return cachedClient;
}

function setS3ClientForTests(client) {
  testClientOverride = client || null;
}

/**
 * Inspect magic bytes to verify the buffer is JPEG, PNG, or WebP.
 */
function detectImageFormat(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) {
    return null;
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'png';
  }

  // WebP: "RIFF" .... "WEBP"
  if (
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'webp';
  }

  return null;
}

/**
 * Decode and validate a base64 data URL or raw base64 image string.
 */
function decodeBase64Image(base64Input, maxInputBytes) {
  if (!base64Input || typeof base64Input !== 'string') {
    throw new StorageError('Image is required', { statusCode: 400 });
  }

  const trimmed = base64Input.trim();
  let base64Part = trimmed;

  if (trimmed.startsWith('data:')) {
    const commaIdx = trimmed.indexOf(',');
    if (commaIdx === -1) {
      throw new StorageError('Invalid image data URL', { statusCode: 400 });
    }
    const header = trimmed.slice(5, commaIdx).toLowerCase();
    if (!header.startsWith('image/jpeg') && !header.startsWith('image/jpg') && !header.startsWith('image/png') && !header.startsWith('image/webp')) {
      throw new StorageError('Only JPEG, PNG, and WebP images are supported', { statusCode: 400 });
    }
    base64Part = trimmed.slice(commaIdx + 1);
  } else if (trimmed.includes(',')) {
    base64Part = trimmed.split(',')[1];
  }

  const byteLength = Buffer.byteLength(base64Part, 'base64');
  if (byteLength === 0) {
    throw new StorageError('Image payload is empty', { statusCode: 400 });
  }

  if (maxInputBytes && byteLength > maxInputBytes) {
    const kb = Math.round(maxInputBytes / 1024);
    const label = kb >= 1024 ? `${Math.round((maxInputBytes / (1024 * 1024)) * 10) / 10}MB` : `${kb}KB`;
    throw new StorageError(`Image size must not exceed ${label}`, { statusCode: 400 });
  }

  const buffer = Buffer.from(base64Part, 'base64');
  const format = detectImageFormat(buffer);
  if (!format) {
    throw new StorageError('Invalid or unsupported image format. Please upload JPEG, PNG, or WebP.', {
      statusCode: 400,
    });
  }

  return buffer;
}

/**
 * Resize image within bounding box, auto-orient EXIF, strip metadata, and convert to WebP.
 */
async function transformToWebp(buffer, { maxWidth = 600, maxHeight = 600, quality = 78 } = {}) {
  try {
    return await sharp(buffer, { failOn: 'error', limitInputPixels: 40_000_000 })
      .rotate()
      .resize({
        width: maxWidth,
        height: maxHeight,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .webp({ quality, effort: 4 })
      .toBuffer();
  } catch (_err) {
    throw new StorageError('Failed to process image. The file may be corrupted.', {
      statusCode: 400,
    });
  }
}

/**
 * Sum total bytes stored under `schools/<schoolId>/` in R2.
 */
async function getSchoolR2UsageBytes(schoolId) {
  const cfg = getR2Config();
  const client = getS3Client();
  const safeSchoolId = String(schoolId).replace(/[^a-zA-Z0-9_-]/g, '');
  if (!safeSchoolId) return 0;

  const prefix = `schools/${safeSchoolId}/`;
  let totalBytes = 0;
  let continuationToken;

  do {
    const res = await client.send(
      new ListObjectsV2Command({
        Bucket: cfg.bucketName,
        Prefix: prefix,
        ContinuationToken: continuationToken,
      })
    );
    const contents = res?.Contents || [];
    for (const obj of contents) {
      if (typeof obj.Size === 'number' && obj.Size > 0) {
        totalBytes += obj.Size;
      }
    }
    continuationToken = res?.IsTruncated ? res.NextContinuationToken : undefined;
  } while (continuationToken);

  return totalBytes;
}

/**
 * Enforce the tenant's `maxPhotoUploadsMb` subscription limit before uploading new bytes.
 */
async function checkSchoolPhotoQuota(schoolId, incomingBytes) {
  if (!schoolId) return;
  const ent = await getTenantEntitlements(schoolId);
  if (!ent) return;

  const maxMb = ent.limits?.maxPhotoUploadsMb;
  if (maxMb == null || maxMb === -1) {
    return;
  }

  if (maxMb <= 0) {
    throw new StorageError(
      'Photo uploads are not available on your current plan. Please upgrade.',
      { statusCode: 403, code: 'QUOTA_EXCEEDED', metric: 'photoUploadsMb' }
    );
  }

  const maxBytes = maxMb * 1024 * 1024;
  const usedBytes = await getSchoolR2UsageBytes(schoolId);
  if (usedBytes + incomingBytes > maxBytes) {
    const usedMb = (usedBytes / (1024 * 1024)).toFixed(1);
    throw new StorageError(
      `Photo storage limit reached (${usedMb} MB / ${maxMb} MB). Upgrade your plan for more storage.`,
      { statusCode: 403, code: 'QUOTA_EXCEEDED', metric: 'photoUploadsMb' }
    );
  }
}

/**
 * Upload an already-encoded WebP buffer to Cloudflare R2.
 */
async function uploadWebpBufferToR2(
  webpBuffer,
  { schoolId, category = 'students', subfolder = '', skipQuotaCheck = false } = {}
) {
  const cfg = getR2Config();
  if (!cfg.isConfigured) {
    throw new StorageError(
      'Cloudflare R2 storage is not configured on the server (missing R2_* environment variables)',
      { statusCode: 500, code: 'STORAGE_NOT_CONFIGURED' }
    );
  }

  const safeSchoolId = String(schoolId || '').replace(/[^a-zA-Z0-9_-]/g, '');
  if (!safeSchoolId) {
    throw new StorageError('Valid schoolId is required for upload', { statusCode: 400 });
  }

  const safeCategory = ALLOWED_CATEGORIES.has(category) ? category : 'students';
  const cleanSubfolder = subfolder
    ? String(subfolder).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 30)
    : '';

  if (!skipQuotaCheck) {
    await checkSchoolPhotoQuota(safeSchoolId, webpBuffer.length);
  }

  const prefixPath = cleanSubfolder
    ? `schools/${safeSchoolId}/${safeCategory}/${cleanSubfolder}`
    : `schools/${safeSchoolId}/${safeCategory}`;
  const key = `${prefixPath}/${crypto.randomUUID()}.webp`;
  const client = getS3Client();

  await client.send(
    new PutObjectCommand({
      Bucket: cfg.bucketName,
      Key: key,
      Body: webpBuffer,
      ContentType: 'image/webp',
      CacheControl: 'public, max-age=31536000, immutable',
    })
  );

  return {
    url: `${cfg.publicUrl}/${key}`,
    key,
    bytes: webpBuffer.length,
  };
}

/**
 * Validate, compress to WebP via Sharp, check quota, and upload a base64 image to Cloudflare R2.
 */
async function uploadBase64Image(
  base64Input,
  {
    schoolId,
    category = 'students',
    subfolder = '',
    maxWidth = 600,
    maxHeight = 600,
    maxInputBytes = 500 * 1024,
    quality = 78,
    skipQuotaCheck = false,
  } = {}
) {
  const cfg = getR2Config();
  // Validate input first so bad payloads return 400 even before touching network
  const rawBuffer = decodeBase64Image(base64Input, maxInputBytes);

  if (!cfg.isConfigured) {
    throw new StorageError(
      'Cloudflare R2 storage is not configured on the server (missing R2_* environment variables)',
      { statusCode: 500, code: 'STORAGE_NOT_CONFIGURED' }
    );
  }

  const webpBuffer = await transformToWebp(rawBuffer, { maxWidth, maxHeight, quality });
  return uploadWebpBufferToR2(webpBuffer, { schoolId, category, subfolder, skipQuotaCheck });
}

/**
 * Extract R2 object key from a public URL if it belongs to our configured R2_PUBLIC_URL.
 */
function extractR2KeyFromUrl(imageUrl) {
  if (!imageUrl || typeof imageUrl !== 'string') return null;
  const cfg = getR2Config();
  if (!cfg.publicUrl) return null;

  const trimmed = imageUrl.trim();
  const prefix = `${cfg.publicUrl}/`;
  if (!trimmed.startsWith(prefix)) {
    return null;
  }

  const rawKey = trimmed.slice(prefix.length).split(/[?#]/)[0];
  if (!rawKey || !rawKey.startsWith('schools/') || rawKey.includes('..')) {
    return null;
  }

  return rawKey;
}

/**
 * Best-effort delete of an existing R2 object by its public URL.
 * Safely ignores non-R2 URLs (e.g., legacy Cloudinary URLs) and logs rather than throwing on errors.
 */
async function deleteR2ImageByUrl(imageUrl) {
  try {
    const key = extractR2KeyFromUrl(imageUrl);
    if (!key) return false;

    const cfg = getR2Config();
    if (!cfg.isConfigured) return false;

    const client = getS3Client();
    await client.send(
      new DeleteObjectCommand({
        Bucket: cfg.bucketName,
        Key: key,
      })
    );
    return true;
  } catch (err) {
    console.warn('[R2] Failed to delete old image:', err.message);
    return false;
  }
}

module.exports = {
  StorageError,
  getR2Config,
  isR2Configured,
  setS3ClientForTests,
  detectImageFormat,
  decodeBase64Image,
  transformToWebp,
  getSchoolR2UsageBytes,
  checkSchoolPhotoQuota,
  uploadWebpBufferToR2,
  uploadBase64Image,
  extractR2KeyFromUrl,
  deleteR2ImageByUrl,
};
