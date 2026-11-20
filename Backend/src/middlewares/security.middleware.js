/**
 * Batch 0 — security headers and Origin protection.
 * No external library: the API only ever returns JSON (and, later, private files),
 * so a small fixed header set is enough and easy to audit.
 */

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Response headers for every API response.
 *  - nosniff / frame denial / no referrer / locked-down CSP: an API response must
 *    never be rendered, framed or used as a document.
 *  - Cache-Control: no-store — responses contain student and account data.
 *  - HSTS only in production (browsers ignore it over plain HTTP).
 */
const securityHeaders = ({ production }) => (req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  res.setHeader('Cache-Control', 'no-store');
  if (production) {
    res.setHeader('Strict-Transport-Security', 'max-age=15552000; includeSubDomains');
  }
  next();
};

/**
 * Origin protection for state-changing requests (POST, PUT, PATCH, DELETE).
 *
 * Browsers attach an Origin header to every such request, and a page cannot
 * forge or remove it (a suppressed origin arrives as "null", which is rejected).
 * A request whose Origin is not an allowed frontend origin, or that the browser
 * itself labels cross-site (Sec-Fetch-Site), is refused before its body is parsed.
 *
 * Requests without an Origin header come from non-browser clients (operator
 * scripts, tests). They carry no ambient browser cookies, so cross-site request
 * forgery does not apply to them; they are still fully authenticated and
 * authorized by the routes.
 */
const requireAllowedOrigin = ({ allowedOrigins }) => (req, res, next) => {
  if (SAFE_METHODS.has(req.method)) return next();

  const reject = () => res.status(403).json({ error: 'Request origin is not allowed', code: 'ORIGIN_NOT_ALLOWED' });

  const origin = req.headers.origin;
  if (origin !== undefined) {
    if (typeof origin !== 'string' || !allowedOrigins.has(origin)) return reject();
    return next();
  }
  if (req.headers['sec-fetch-site'] === 'cross-site') return reject();
  return next();
};

module.exports = { securityHeaders, requireAllowedOrigin };
