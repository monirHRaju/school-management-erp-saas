'use strict';

const RESERVED_SUBDOMAINS = new Set([
  'www',
  'app',
  'school',
  'api',
  'admin',
  'super-admin',
  'superadmin',
  'mail',
  'smtp',
  'imap',
  'pop',
  'ftp',
  'cdn',
  'static',
  'assets',
  'media',
  'files',
  'blog',
  'help',
  'support',
  'docs',
  'status',
  'try-demo',
  'demo-api',
  'login',
  'register',
  'signup',
  'signin',
  'guardian',
  'sp',
  'sites',
  'localhost',
]);

const SLUG_REGEX = /^[a-z0-9](?:[a-z0-9_-]{1,61}[a-z0-9])?$/;

function normalizeSlug(raw) {
  return String(raw || '')
    .trim()
    .toLowerCase();
}

function validateSchoolSlug(raw) {
  const slug = normalizeSlug(raw);
  if (!slug) {
    return { valid: false, slug, error: 'Subdomain slug is required' };
  }
  if (slug.length < 3 || slug.length > 63) {
    return { valid: false, slug, error: 'Subdomain slug must be between 3 and 63 characters' };
  }
  if (!SLUG_REGEX.test(slug)) {
    return {
      valid: false,
      slug,
      error: 'Subdomain slug may only contain lowercase letters, numbers, and hyphens',
    };
  }
  if (RESERVED_SUBDOMAINS.has(slug)) {
    return { valid: false, slug, error: `The subdomain "${slug}" is reserved` };
  }
  return { valid: true, slug };
}

module.exports = {
  RESERVED_SUBDOMAINS,
  validateSchoolSlug,
  normalizeSlug,
};
