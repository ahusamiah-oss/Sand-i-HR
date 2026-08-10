const RESERVED_SUBDOMAINS = new Set([
  'www',
  'app',
  'api',
  'admin',
  'staging',
  'preview',
  'localhost'
]);

const SUBDOMAIN_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function normalizeCompanyDomain(value) {
  const normalized = (value || '').trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
  return normalized || null;
}

export function isValidCompanyDomainSlug(value) {
  if (!value) return false;
  if (!SUBDOMAIN_RE.test(value)) return false;
  return !RESERVED_SUBDOMAINS.has(value);
}

export function getTenantSlugFromHostname(hostname = window.location.hostname) {
  const host = (hostname || '').toLowerCase();
  if (!host || host === 'localhost' || host === '127.0.0.1') return null;

  const rootDomain = (process.env.REACT_APP_ROOT_DOMAIN || '').toLowerCase().trim();
  if (rootDomain && host.endsWith(`.${rootDomain}`)) {
    const slug = host.slice(0, -(rootDomain.length + 1));
    return slug && isValidCompanyDomainSlug(slug) ? slug : null;
  }

  const parts = host.split('.');
  if (parts.length < 3) return null;
  const slug = parts[0];
  return isValidCompanyDomainSlug(slug) ? slug : null;
}
