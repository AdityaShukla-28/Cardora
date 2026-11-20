/**
 * Batch 0 — security foundation: security headers, validated trust proxy,
 * Origin protection, input-length limits and database startup failure handling.
 */
require('dotenv').config({ quiet: true });
const http = require('http');
const path = require('path');
const { spawnSync } = require('child_process');
const express = require('express');
const Business = require('./src/models/Business');
const School = require('./src/models/School');
const User = require('./src/models/User');
const Session = require('./src/models/Session');
const Student = require('./src/models/Student');
const app = require('./src/app');
const { ConfigError, parseTrustProxy, parseAllowedOrigins } = require('./src/config/security');
const { securityHeaders } = require('./src/middlewares/security.middleware');
const { generateSessionToken, hashSessionToken, SESSION_COOKIE_NAME } = require('./src/services/session.service');
const { runSuite } = require('./test-utils/testDb');

runSuite('test-security-foundation', async ({ registry, tag, email, startServer }) => {
  const { baseUrl } = await startServer(app);

  // Raw http client: lets the test set Origin / Sec-Fetch-Site exactly as a browser would.
  const call = (base, method, urlPath, { headers = {}, body, rawBody } = {}) => new Promise((resolve, reject) => {
    const payload = rawBody !== undefined ? rawBody : (body !== undefined ? JSON.stringify(body) : undefined);
    const req = http.request(`${base}${urlPath}`, { method, headers: { ...(payload !== undefined ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } : {}), ...headers } }, (res) => {
      let text = '';
      res.on('data', (c) => { text += c; });
      res.on('end', () => {
        let data = null;
        try { data = JSON.parse(text); } catch (e) { data = null; }
        resolve({ status: res.statusCode, headers: res.headers, data, text });
      });
    });
    req.on('error', reject);
    if (payload !== undefined) req.write(payload);
    req.end();
  });
  const api = (method, urlPath, opts) => call(baseUrl, method, urlPath, opts);
  const throwsConfig = (fn) => { try { fn(); return false; } catch (e) { return e instanceof ConfigError; } };

  // ------------------------------------------------------------------ configuration
  console.log('--- Batch 0: trust proxy configuration ---');
  console.assert(parseTrustProxy(undefined) === false && parseTrustProxy('') === false && parseTrustProxy('false') === false && parseTrustProxy('0') === false,
    'Unset / empty / false / 0 trust no proxy');
  console.assert(parseTrustProxy('1') === 1 && parseTrustProxy(' 2 ') === 2, 'A hop count is accepted');
  console.assert(JSON.stringify(parseTrustProxy('loopback, 10.0.0.0/8,192.168.1.5,::1')) === JSON.stringify(['loopback', '10.0.0.0/8', '192.168.1.5', '::1']),
    'Proxy addresses, CIDR ranges and keywords are accepted');
  for (const bad of ['true', 'TRUE', '11', '-1', '1.5', 'yes', '10.0.0.0/33', '999.1.1.1', 'loopback,', 'example.com', '10.0.0.1/8/8']) {
    console.assert(throwsConfig(() => parseTrustProxy(bad)), `Invalid TRUST_PROXY ${JSON.stringify(bad)} is refused`);
  }
  console.assert(app.get('trust proxy') === false, 'The application trusts no proxy by default');

  // Behaviour: the client IP only follows X-Forwarded-For when a proxy is trusted.
  const ipProbe = (setting) => { const a = express(); a.set('trust proxy', setting); a.get('/ip', (req, res) => res.json({ ip: req.ip })); return a; };
  const untrusted = await startServer(ipProbe(parseTrustProxy(undefined)));
  const trusted = await startServer(ipProbe(parseTrustProxy('1')));
  let res = await call(untrusted.baseUrl, 'GET', '/ip', { headers: { 'X-Forwarded-For': '203.0.113.9' } });
  console.assert(res.data.ip !== '203.0.113.9', 'Without a trusted proxy a forged X-Forwarded-For is ignored');
  res = await call(trusted.baseUrl, 'GET', '/ip', { headers: { 'X-Forwarded-For': '203.0.113.9' } });
  console.assert(res.data.ip === '203.0.113.9', 'With one trusted proxy the forwarded client IP is used');

  console.log('--- Batch 0: allowed origins configuration ---');
  let origins = parseAllowedOrigins(undefined, 'development');
  console.assert(origins.has('http://localhost:5173') && origins.has('http://127.0.0.1:5173'), 'Development defaults to the Vite dev origins');
  console.assert(throwsConfig(() => parseAllowedOrigins(undefined, 'production')) && throwsConfig(() => parseAllowedOrigins('  ', 'PRODUCTION')),
    'Production requires ALLOWED_ORIGINS');
  origins = parseAllowedOrigins('https://app.example.com, https://admin.example.com:8443/', 'production');
  console.assert(origins.size === 2 && origins.has('https://app.example.com') && origins.has('https://admin.example.com:8443'), 'Origins are parsed and normalized');
  for (const bad of ['*', 'https://*.example.com', 'app.example.com', 'ftp://app.example.com', 'https://app.example.com/path', 'https://app.example.com?x=1', 'https://user:pw@app.example.com', 'https://a.example.com,,https://b.example.com']) {
    console.assert(throwsConfig(() => parseAllowedOrigins(bad, 'development')), `Invalid ALLOWED_ORIGINS ${JSON.stringify(bad)} is refused`);
  }
  console.assert(throwsConfig(() => parseAllowedOrigins('http://app.example.com', 'production')), 'Plain http origins are refused in production');
  console.assert(parseAllowedOrigins('http://localhost:5173', 'production').has('http://localhost:5173'), 'localhost may use http in production configuration');

  // ------------------------------------------------------------------ headers
  console.log('--- Batch 0: security headers ---');
  const expectHeaders = (r, label) => {
    const h = r.headers;
    console.assert(h['x-content-type-options'] === 'nosniff' && h['x-frame-options'] === 'DENY' && h['referrer-policy'] === 'no-referrer'
      && /default-src 'none'/.test(h['content-security-policy'] || '') && /frame-ancestors 'none'/.test(h['content-security-policy'] || '')
      && h['cross-origin-opener-policy'] === 'same-origin' && h['cross-origin-resource-policy'] === 'same-origin'
      && h['cache-control'] === 'no-store' && !!h['permissions-policy'] && h['x-powered-by'] === undefined,
    `Security headers present on ${label}`);
  };
  res = await api('GET', '/api/does-not-exist');
  expectHeaders(res, 'a 404 response');
  console.assert(res.headers['strict-transport-security'] === undefined, 'HSTS is not sent outside production');
  res = await api('GET', '/api/auth/me');
  expectHeaders(res, 'a 401 response');
  res = await api('POST', '/api/auth/login', { rawBody: '{bad json' });
  expectHeaders(res, 'a 400 malformed-JSON response');
  res = await api('POST', '/api/auth/login', { headers: { Origin: 'https://evil.example' }, body: {} });
  expectHeaders(res, 'a 403 origin rejection');

  const prodProbe = express();
  prodProbe.use(securityHeaders({ production: true }));
  prodProbe.get('/x', (req, r) => r.json({ ok: true }));
  const prod = await startServer(prodProbe);
  res = await call(prod.baseUrl, 'GET', '/x');
  console.assert(/max-age=\d+/.test(res.headers['strict-transport-security'] || ''), 'HSTS is sent in production');

  // ------------------------------------------------------------------ fixtures
  const biz = registry.track(Business, await Business.create({ name: tag('SF Biz') }));
  const school = registry.track(School, await School.create({ name: tag('SF School'), businessId: biz._id }));
  const mkUser = async (role, schoolId, local) => registry.track(User, await User.create({ businessId: biz._id, schoolId, role, name: local, email: email(local), passwordHash: 'x' }));
  const cookieFor = async (user) => {
    const token = generateSessionToken();
    const now = new Date();
    await Session.create({ userId: user._id, tokenHash: hashSessionToken(token), createdAt: now, lastActivityAt: now, expiresAt: new Date(now.getTime() + 3600000) });
    return `${SESSION_COOKIE_NAME}=${token}`;
  };
  const cBa = await cookieFor(await mkUser('business_admin', null, 'sf_ba'));
  const cSa = await cookieFor(await mkUser('school_admin', school._id, 'sf_sa'));
  const student = registry.track(Student, await Student.create({
    schoolId: school._id, schoolStudentId: tag('SF-1'), cardoraStudentId: tag('SFSTU-1'), firstName: 'Origin', lastName: 'Target',
    dateOfBirth: new Date('2012-01-01'), primaryContactName: 'P', primaryContactPhone: '9876543210', address: 'A'
  }));

  // ------------------------------------------------------------------ origin protection
  console.log('--- Batch 0: Origin protection ---');
  const allowed = 'http://localhost:5173';
  const evil = 'https://evil.example';
  res = await api('PATCH', `/api/students/${student._id}/deactivate`, { headers: { Cookie: cSa, Origin: evil } });
  console.assert(res.status === 403 && res.data.code === 'ORIGIN_NOT_ALLOWED', 'Authenticated state change from a foreign origin is refused (403)');
  console.assert((await Student.findById(student._id)).status === 'active', 'The refused cross-origin request changed nothing');
  for (const [label, headers] of [
    ['an opaque "null" origin', { Origin: 'null' }],
    ['a look-alike origin', { Origin: 'http://localhost:5173.evil.example' }],
    ['the right host on another port', { Origin: 'http://localhost:9999' }],
    ['the right host with another scheme', { Origin: 'https://localhost:5173' }],
    ['a browser-labelled cross-site request without Origin', { 'Sec-Fetch-Site': 'cross-site' }]
  ]) {
    res = await api('PATCH', `/api/students/${student._id}/deactivate`, { headers: { Cookie: cSa, ...headers } });
    console.assert(res.status === 403 && res.data.code === 'ORIGIN_NOT_ALLOWED', `Refused: ${label}`);
  }
  for (const method of ['POST', 'PUT', 'DELETE']) {
    res = await api(method, '/api/students', { headers: { Cookie: cSa, Origin: evil }, body: {} });
    console.assert(res.status === 403, `${method} from a foreign origin is refused`);
  }
  res = await api('POST', '/api/auth/login', { headers: { Origin: evil }, rawBody: '{bad json' });
  console.assert(res.status === 403, 'A foreign-origin request is refused before its body is parsed');
  console.assert((await Student.findById(student._id)).status === 'active', 'No refused request changed the student');

  res = await api('GET', `/api/students/${student._id}`, { headers: { Cookie: cSa, Origin: evil } });
  console.assert(res.status === 200, 'Read-only requests are not subject to the Origin check');
  res = await api('PATCH', `/api/students/${student._id}/deactivate`, { headers: { Cookie: cSa, Origin: allowed, 'Sec-Fetch-Site': 'same-site' } });
  console.assert(res.status === 200 && res.data.student.status === 'inactive', 'State change from the allowed frontend origin succeeds');
  res = await api('PATCH', `/api/students/${student._id}/activate`, { headers: { Cookie: cSa } });
  console.assert(res.status === 200, 'Non-browser clients without an Origin header still work (authenticated)');
  res = await api('PATCH', `/api/students/${student._id}/deactivate`);
  console.assert(res.status === 401, 'Without an Origin header authentication is still required');

  // ------------------------------------------------------------------ input length limits
  console.log('--- Batch 0: input-length limits ---');
  let seq = 0;
  const studentBody = (extra) => ({
    schoolStudentId: tag(`SFL-${seq += 1}`).slice(0, 50), firstName: 'Len', lastName: 'Limit', dateOfBirth: '2012-05-05',
    primaryContactName: 'Parent', primaryContactPhone: '9876543210', address: 'Addr', ...extra
  });
  const post = (urlPath, body, cookie) => api('POST', urlPath, { headers: cookie ? { Cookie: cookie } : {}, body });
  for (const [label, extra] of [
    ['firstName 101', { firstName: 'a'.repeat(101) }],
    ['middleName 101', { middleName: 'a'.repeat(101) }],
    ['lastName 101', { lastName: 'a'.repeat(101) }],
    ['fatherName 101', { fatherName: 'a'.repeat(101) }],
    ['primaryContactName 101', { primaryContactName: 'a'.repeat(101) }],
    ['address 501', { address: 'a'.repeat(501) }],
    ['schoolStudentId 51', { schoolStudentId: 'S'.repeat(51) }],
    ['email 255', { email: `${'a'.repeat(243)}@example.com` }]
  ]) {
    res = await post('/api/students', studentBody(extra), cSa);
    console.assert(res.status === 400, `Over-long student field rejected: ${label}`);
  }
  res = await post('/api/students', studentBody({ firstName: 'a'.repeat(100), lastName: 'b'.repeat(100), address: 'c'.repeat(500) }), cSa);
  console.assert(res.status === 201, 'Student fields at exactly the limit are accepted');
  if (res.status === 201) registry.track(Student, res.data.student);

  res = await post('/api/users/business-admin', { name: 'Long Pw', email: email('sf_longpw'), password: 'p'.repeat(257) }, cBa);
  console.assert(res.status === 400 && await User.countDocuments({ email: email('sf_longpw') }) === 0, 'A 257-character password is rejected before hashing');
  res = await post('/api/users/business-admin', { name: 'Long Email', email: `${'a'.repeat(243)}@example.com`, password: 'Password123!' }, cBa);
  console.assert(res.status === 400, 'A 255-character user email is rejected');
  res = await post('/api/auth/login', { businessId: String(biz._id), email: email('sf_ba'), password: 'p'.repeat(257) });
  console.assert(res.status === 401 && res.data.error === 'Invalid business ID, email or password' && !res.headers['set-cookie'], 'An over-long login password gets the generic 401');
  res = await post('/api/card-requirements', {
    schoolId: String(school._id), name: 'Too many',
    requiredFields: Array.from({ length: 201 }, () => ({ source: 'core', fieldKey: 'firstName', required: true }))
  }, cBa);
  console.assert(res.status === 400, 'A card requirement with more than 200 fields is rejected');

  // ------------------------------------------------------------------ startup failure handling
  console.log('--- Batch 0: startup failure handling ---');
  // The child never receives real connection strings: MONGO_URI is replaced, and
  // the variables that would load the real .env are removed.
  const baseEnv = { ...process.env, PORT: '0', MONGO_URI: 'mongodb://127.0.0.1:1/cardora_unreachable', MONGO_SERVER_SELECTION_TIMEOUT_MS: '1000' };
  for (const k of ['TEST_MONGO_URI', 'DOTENV_CONFIG_PATH', 'NODE_OPTIONS', 'TRUST_PROXY', 'ALLOWED_ORIGINS', 'NODE_ENV']) delete baseEnv[k];
  const serverPath = path.join(__dirname, 'server.js');
  const boot = (overrides) => spawnSync(process.execPath, [serverPath], { env: { ...baseEnv, ...overrides }, encoding: 'utf8', timeout: 30000 });
  const neverListened = (run) => !/Server running/.test(run.stdout) && !/mongodb(\+srv)?:\/\//.test(run.stdout + run.stderr);

  let run = boot({});
  console.assert(run.status === 1 && /Startup failed: MongoDB connection failed/.test(run.stderr) && neverListened(run),
    'Unreachable database: the server exits with code 1 and never listens');
  run = boot({ MONGO_URI: '' });
  console.assert(run.status === 1 && /Startup failed: MONGO_URI is not set/.test(run.stderr) && neverListened(run), 'Missing MONGO_URI: exit 1, never listens');
  run = boot({ TRUST_PROXY: 'true' });
  console.assert(run.status === 1 && /Startup failed: TRUST_PROXY=true is not allowed/.test(run.stderr) && neverListened(run), 'Unsafe TRUST_PROXY: exit 1 before connecting');
  run = boot({ NODE_ENV: 'production' });
  console.assert(run.status === 1 && /Startup failed: ALLOWED_ORIGINS must be set in production/.test(run.stderr) && neverListened(run), 'Production without ALLOWED_ORIGINS: exit 1 before connecting');
  run = boot({ MONGO_SERVER_SELECTION_TIMEOUT_MS: 'abc' });
  console.assert(run.status === 1 && /MONGO_SERVER_SELECTION_TIMEOUT_MS/.test(run.stderr) && neverListened(run), 'Invalid database timeout setting: exit 1');

  console.log('--- BATCH 0 TESTS COMPLETED ---');
});
