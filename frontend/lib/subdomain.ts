export const RESERVED_SUBDOMAINS = new Set([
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

/**
 * Extract tenant subdomain slug from Host header.
 * Supports `<slug>.localhost(:port)` in local dev and `<slug>.<rootDomain>` in production.
 * Returns null for apex domain, reserved subdomains, IP addresses, and platform preview URLs.
 */
export function extractSubdomain(
  hostHeader: string | null | undefined,
  rootDomainEnv?: string | null
): string | null {
  if (!hostHeader) return null;
  const hostname = hostHeader.split(':')[0].trim().toLowerCase();
  if (!hostname) return null;

  // Ignore IPv4 / IPv6 addresses
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(hostname) || hostname.includes(':')) {
    return null;
  }

  // Local development: <slug>.localhost
  if (hostname === 'localhost') return null;
  if (hostname.endsWith('.localhost')) {
    const sub = hostname.slice(0, -'.localhost'.length);
    if (!sub || sub.includes('.') || RESERVED_SUBDOMAINS.has(sub)) return null;
    return sub;
  }

  // Ignore platform preview domains unless explicitly configured as rootDomain
  const rootDomain = (rootDomainEnv || '').trim().toLowerCase().replace(/^www\./, '');
  if (!rootDomain || rootDomain === 'localhost') {
    return null;
  }

  if (hostname === rootDomain || hostname === `www.${rootDomain}`) {
    return null;
  }

  if (hostname.endsWith(`.${rootDomain}`)) {
    const sub = hostname.slice(0, -(rootDomain.length + 1));
    if (!sub || sub.includes('.') || RESERVED_SUBDOMAINS.has(sub)) return null;
    return sub;
  }

  return null;
}
