'use strict';

const ALLOWED_TAGS = new Set([
  'p',
  'br',
  'b',
  'strong',
  'i',
  'em',
  'u',
  's',
  'ul',
  'ol',
  'li',
  'h2',
  'h3',
  'h4',
  'blockquote',
  'a',
  'span',
  'div',
  'hr',
]);

const VOID_TAGS = new Set(['br', 'hr']);

/**
 * Validate that a URL uses an allowed scheme (or is a relative path) to block javascript:/data: XSS.
 */
function isSafeUrl(raw, { allowRelative = true } = {}) {
  if (!raw || typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (allowRelative && trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return ['http:', 'https:', 'mailto:', 'tel:'].includes(parsed.protocol);
  } catch {
    return false;
  }
}

function sanitizeUrl(raw, { allowRelative = true } = {}) {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  return isSafeUrl(trimmed, { allowRelative }) ? trimmed : '';
}

function escapeAttr(val) {
  return String(val)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Zero-dependency allowlist HTML sanitizer for website rich-text fields.
 * Strips dangerous tags (<script>, <style>, <iframe>, <svg>, <object>, <embed>) and their content,
 * removes event handlers and unsafe protocols, and escapes disallowed tags.
 */
function sanitizeHtml(input) {
  if (!input || typeof input !== 'string') return '';

  // Remove HTML comments
  let html = input.replace(/<!--[\s\S]*?-->/g, '');

  // Strip high-risk container tags along with their inner content
  html = html.replace(
    /<\s*(script|style|iframe|object|embed|svg|math|noscript|template)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi,
    ''
  );
  // Also strip self-closing / unclosed dangerous tags
  html = html.replace(
    /<\s*\/?\s*(script|style|iframe|object|embed|svg|math|noscript|template|meta|link|base|form|input|button|textarea|select)\b[^>]*>/gi,
    ''
  );

  // Filter remaining tags through strict allowlist
  html = html.replace(/<\s*(\/?)\s*([a-zA-Z0-9-]+)([^>]*)>/g, (_match, slash, rawTag, attrs) => {
    const tag = rawTag.toLowerCase();
    if (!ALLOWED_TAGS.has(tag)) {
      return '';
    }
    if (slash) {
      return VOID_TAGS.has(tag) ? '' : `</${tag}>`;
    }
    if (VOID_TAGS.has(tag)) {
      return `<${tag} />`;
    }
    if (tag === 'a') {
      const hrefMatch =
        attrs.match(/\bhref\s*=\s*"([^"]*)"/i) ||
        attrs.match(/\bhref\s*=\s*'([^']*)'/i) ||
        attrs.match(/\bhref\s*=\s*([^\s>]+)/i);
      const safeHref = hrefMatch ? sanitizeUrl(hrefMatch[1]) : '';
      if (!safeHref) return '<a>';
      const isExternal = /^https?:\/\//i.test(safeHref);
      return isExternal
        ? `<a href="${escapeAttr(safeHref)}" target="_blank" rel="noopener noreferrer">`
        : `<a href="${escapeAttr(safeHref)}">`;
    }
    return `<${tag}>`;
  });

  return html.trim();
}

module.exports = {
  sanitizeHtml,
  sanitizeUrl,
  isSafeUrl,
};
