'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { sanitizeHtml, sanitizeUrl, isSafeUrl } = require('../src/utils/sanitizeHtml');
const { validateSchoolSlug } = require('../src/utils/reservedSlugs');

describe('Website Utilities (Sanitizer & Slug Validation)', () => {
  it('strips script/iframe/svg tags and event handlers while keeping safe formatting', () => {
    const dirty =
      '<script>alert(1)</script><iframe src="https://evil.com"></iframe>' +
      '<h2 onclick="steal()">Welcome</h2><p style="color:red">Hello <strong>World</strong></p>' +
      '<a href="javascript:alert(1)">Bad Link</a> ' +
      '<a href="https://example.com">Good Link</a>';
    const clean = sanitizeHtml(dirty);
    assert.equal(clean.includes('<script'), false);
    assert.equal(clean.includes('<iframe'), false);
    assert.equal(clean.includes('onclick'), false);
    assert.equal(clean.includes('javascript:'), false);
    assert.equal(clean.includes('<h2>Welcome</h2>'), true);
    assert.equal(clean.includes('<p>Hello <strong>World</strong></p>'), true);
    assert.equal(clean.includes('href="https://example.com"'), true);
    assert.equal(clean.includes('rel="noopener noreferrer"'), true);
  });

  it('validates safe URLs and rejects javascript/data schemes', () => {
    assert.equal(isSafeUrl('https://school.edu.bd/notice.pdf'), true);
    assert.equal(isSafeUrl('/notices/hello'), true);
    assert.equal(isSafeUrl('javascript:alert(1)'), false);
    assert.equal(isSafeUrl('data:text/html,<script>alert(1)</script>'), false);
    assert.equal(sanitizeUrl('//evil.com'), '');
  });

  it('rejects reserved subdomains and invalid slug patterns', () => {
    assert.equal(validateSchoolSlug('www').valid, false);
    assert.equal(validateSchoolSlug('super-admin').valid, false);
    assert.equal(validateSchoolSlug('api').valid, false);
    assert.equal(validateSchoolSlug('ab').valid, false);
    assert.equal(validateSchoolSlug('greenfield-high').valid, true);
  });
});
