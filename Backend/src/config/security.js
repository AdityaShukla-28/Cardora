const net = require('net');

/**
 * Batch 0 — security configuration, validated once at startup.
 * Invalid values throw a ConfigError so the server refuses to start instead of
 * running with an unsafe or ambiguous setting.
 */
class ConfigError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ConfigError';
  }
}

const PROXY_KEYWORDS = new Set(['loopback', 'linklocal', 'uniquelocal']);

const isIpOrCidr = (value) => {
  const [address, prefix, ...rest] = value.split('/');
  if (rest.length > 0) return false;
  const family = net.isIP(address);
  if (family === 0) return false;
  if (prefix === undefined) return true;
  if (!/^\d{1,3}$/.test(prefix)) return false;
  return Number(prefix) <= (family === 4 ? 32 : 128);
};

/**
 * TRUST_PROXY decides whether Express believes X-Forwarded-* headers (client IP
 * for the login rate limiter, HTTPS detection).
 *
 *   unset / "" / "false" / "0"   no proxy is trusted (default; direct connections)
 *   "1" .. "10"                  number of proxy hops in front of the app
 *   "loopback,10.0.0.0/8"        comma-separated proxy addresses, CIDR ranges, or
 *                                the keywords loopback, linklocal, uniquelocal
 *
 * "true" is refused: trusting every proxy lets any client forge its IP address
 * and bypass per-IP rate limiting.
 *
 * @returns {false | number | string[]} value for app.set('trust proxy', …)
 */
const parseTrustProxy = (raw) => {
  if (raw === undefined || raw === null) return false;
  const value = String(raw).trim().toLowerCase();
  if (value === '' || value === 'false' || value === '0') return false;
  if (value === 'true') {
    throw new ConfigError('TRUST_PROXY=true is not allowed: it trusts every client-supplied X-Forwarded-For. Use a hop count (e.g. 1) or the proxy addresses.');
  }
  if (/^\d+$/.test(value)) {
    const hops = Number(value);
    if (hops < 1 || hops > 10) throw new ConfigError('TRUST_PROXY hop count must be between 1 and 10.');
    return hops;
  }
  const entries = value.split(',').map((v) => v.trim());
  if (entries.some((v) => v === '')) throw new ConfigError('TRUST_PROXY contains an empty entry.');
  for (const entry of entries) {
    if (!PROXY_KEYWORDS.has(entry) && !isIpOrCidr(entry)) {
      throw new ConfigError(`TRUST_PROXY entry "${entry}" is not a hop count, an IP address, a CIDR range, or one of: loopback, linklocal, uniquelocal.`);
    }
  }
  return entries;
};

const DEV_ORIGINS = ['http://localhost:5173', 'http://127.0.0.1:5173'];

/** Normalizes one configured origin to "scheme://host[:port]" or throws. */
const normalizeOrigin = (entry) => {
  let url;
  try {
    url = new URL(entry);
  } catch (e) {
    throw new ConfigError(`ALLOWED_ORIGINS entry "${entry}" is not a valid origin (expected e.g. https://app.example.com).`);
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new ConfigError(`ALLOWED_ORIGINS entry "${entry}" must use http or https.`);
  }
  if (url.username || url.password || url.search || url.hash || (url.pathname !== '/' && url.pathname !== '')) {
    throw new ConfigError(`ALLOWED_ORIGINS entry "${entry}" must be an origin only: no path, query, fragment or credentials.`);
  }
  return url.origin;
};

/**
 * ALLOWED_ORIGINS lists the browser origins that may send state-changing requests
 * (comma-separated). In production it is mandatory and must be https, except for
 * localhost. Outside production it defaults to the Vite dev server origins.
 *
 * @returns {Set<string>}
 */
const parseAllowedOrigins = (raw, nodeEnv) => {
  const production = String(nodeEnv || '').trim().toLowerCase() === 'production';
  const value = raw === undefined || raw === null ? '' : String(raw).trim();
  if (value === '') {
    if (production) {
      throw new ConfigError('ALLOWED_ORIGINS must be set in production (the https origin(s) of the Cardora frontend).');
    }
    return new Set(DEV_ORIGINS);
  }
  if (value.includes('*')) throw new ConfigError('ALLOWED_ORIGINS does not support wildcards.');
  const origins = new Set();
  for (const entry of value.split(',').map((v) => v.trim())) {
    if (entry === '') throw new ConfigError('ALLOWED_ORIGINS contains an empty entry.');
    const origin = normalizeOrigin(entry);
    const host = new URL(origin).hostname;
    const local = host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
    if (production && !origin.startsWith('https://') && !local) {
      throw new ConfigError(`ALLOWED_ORIGINS entry "${entry}" must use https in production.`);
    }
    origins.add(origin);
  }
  return origins;
};

/** Reads and validates every Batch 0 security setting. Throws ConfigError. */
const loadSecurityConfig = (env = process.env) => ({
  trustProxy: parseTrustProxy(env.TRUST_PROXY),
  allowedOrigins: parseAllowedOrigins(env.ALLOWED_ORIGINS, env.NODE_ENV),
  production: String(env.NODE_ENV || '').trim().toLowerCase() === 'production'
});

module.exports = { ConfigError, parseTrustProxy, parseAllowedOrigins, loadSecurityConfig };
