/**
 * Cardora — R1 Session Token Security suite (tenth suite; D13, U4).
 *
 * Covers specification T6 / V1–V5: token format, hash-only storage, hash lookup,
 * S10 lookup safety, legacy and malformed cookies, unknown tokens, logout scope,
 * concurrent sessions, deactivation, idle/absolute expiry, missing-school cleanup,
 * and shared set/clear cookie attributes.
 *
 * Runs only against cardora_test through runSuite (R2). Test tokens are random per
 * run and never persisted (U5); the suite also checks that no raw token appears in
 * the database or in captured log output.
 */
require('dotenv').config();
const crypto = require('crypto');
const mongoose = require('mongoose');
const argon2 = require('argon2');
const Business = require('./src/models/Business');
const School = require('./src/models/School');
const User = require('./src/models/User');
const Session = require('./src/models/Session');
const app = require('./src/app');
const { deactivateUser } = require('./src/services/deactivation.service');
const {
  generateSessionToken,
  hashSessionToken,
  isValidSessionTokenFormat,
  findSessionByToken,
  sessionCookieOptions
} = require('./src/services/session.service');
const { runSuite } = require('./test-utils/testDb');

const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;
const HASH_RE = /^[0-9a-f]{64}$/;
const sha256 = (value) => crypto.createHash('sha256').update(value, 'utf8').digest('hex');

runSuite('test-session-token', async ({ registry, tag, email, startServer }) => {
  // --- Capture log output so the suite can prove no raw token is ever logged (V3).
  const captured = [];
  const originalLog = console.log;
  const originalError = console.error;
  const originalWarn = console.warn;
  const capture = (orig) => (...args) => { captured.push(args.map(String).join(' ')); orig(...args); };
  console.log = capture(originalLog);
  console.error = capture(originalError);
  console.warn = capture(originalWarn);

  // --- Record every MongoDB operation so "no DB query" can be asserted.
  const ops = [];
  mongoose.set('debug', (collectionName, method) => { ops.push(`${collectionName}.${method}`); });
  const sessionOpsDuring = async (fn) => {
    const start = ops.length;
    const result = await fn();
    return { result, sessionOps: ops.slice(start).filter((o) => o.startsWith('sessions.')) };
  };

  const issuedTokens = [];

  try {
    const { baseUrl } = await startServer(app);

    // ------------------------------------------------------------------ setup
    const business = registry.track(Business, await Business.create({ name: tag('Token Business') }));
    const school = registry.track(School, await School.create({ name: tag('Token School'), businessId: business._id, status: 'active' }));
    const password = 'Password123!';
    const passwordHash = await argon2.hash(password);
    const ba = registry.track(User, await User.create({ businessId: business._id, role: 'business_admin', name: 'Token BA', email: email('tok_ba', 'bus.com'), passwordHash }));
    const sa = registry.track(User, await User.create({ businessId: business._id, schoolId: school._id, role: 'school_admin', name: 'Token SA', email: email('tok_sa', 'school.com'), passwordHash }));
    // A school user with no school association (D7 path). Created directly; cannot log in via API.
    const orphan = registry.track(User, await User.create({ businessId: business._id, role: 'school_admin', name: 'Token Orphan', email: email('tok_orphan', 'school.com'), passwordHash }));

    const request = async (method, path, { cookie, body } = {}) => {
      const options = { method, headers: { 'Content-Type': 'application/json' } };
      if (body) options.body = JSON.stringify(body);
      if (cookie !== undefined) options.headers['Cookie'] = cookie;
      const res = await fetch(`${baseUrl}${path}`, options);
      const data = await res.json().catch(() => ({}));
      return { status: res.status, data, setCookies: res.headers.getSetCookie() };
    };
    const sessionCookie = (setCookies) => setCookies.find((c) => c.startsWith('sessionId='));
    const cookieValue = (setCookie) => (setCookie ? setCookie.split(';')[0].slice('sessionId='.length) : undefined);
    const cookieAttrs = (setCookie) => {
      const attrs = {};
      for (const part of setCookie.split(';').slice(1)) {
        const [k, ...v] = part.trim().split('=');
        attrs[k.toLowerCase()] = v.join('=');
      }
      return attrs;
    };
    const isClearingCookie = (setCookie) => !!setCookie && cookieValue(setCookie) === '' && /expires=thu, 01 jan 1970/i.test(setCookie);
    const login = async (user) => {
      const res = await request('POST', '/api/auth/login', { body: { businessId: String(user.businessId), email: user.email, password } });
      const sc = sessionCookie(res.setCookies);
      const token = cookieValue(sc);
      if (token) issuedTokens.push(token);
      return { res, sc, token };
    };
    const directSession = async (user, overrides = {}) => {
      const token = generateSessionToken();
      issuedTokens.push(token);
      const now = Date.now();
      const doc = registry.track(Session, await Session.create({
        userId: user._id,
        tokenHash: hashSessionToken(token),
        createdAt: new Date(now),
        expiresAt: new Date(now + 24 * 60 * 60 * 1000),
        lastActivityAt: new Date(now),
        ...overrides
      }));
      return { token, doc };
    };

    console.log('--- RUNNING R1 SESSION TOKEN TESTS ---');

    // ------------------------------------------------ A. token format + cookie (D1, D8, D11, V2, V4)
    const first = await login(ba);
    console.assert(first.res.status === 200, `Login should succeed, got ${first.res.status}`);
    console.assert(!!first.sc, 'Login must set the sessionId cookie (D11)');
    console.assert(TOKEN_RE.test(first.token || ''), 'Token must be 43 base64url characters (D1)');
    console.assert(Buffer.from(first.token || '', 'base64url').length === 32, 'Token must encode exactly 32 random bytes (D1)');
    const loginAttrs = cookieAttrs(first.sc);
    console.assert('httponly' in loginAttrs, 'Cookie must be HttpOnly (DEC-025)');
    console.assert((loginAttrs.samesite || '').toLowerCase() === 'lax', 'Cookie must be SameSite=Lax (DEC-025)');
    console.assert(loginAttrs.path === '/', 'Cookie path must be / (D8)');
    console.assert('expires' in loginAttrs, 'Cookie must carry Expires aligned with expiresAt');
    console.assert(('secure' in loginAttrs) === (process.env.NODE_ENV === 'production'), 'Secure flag must follow NODE_ENV=production (DEC-025)');
    const savedEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    const prodOptions = sessionCookieOptions();
    if (savedEnv === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = savedEnv;
    console.assert(prodOptions.secure === true && prodOptions.httpOnly === true && prodOptions.sameSite === 'lax', 'Production cookie options must be Secure+HttpOnly+SameSite=Lax (DEC-025)');
    console.log('PASS - token format and cookie attributes');

    // ------------------------------------------------ B. hash-only storage (D2, S2, S3, V1)
    const stored = await Session.find({ userId: ba._id }).lean();
    console.assert(stored.length === 1, `Exactly one session should exist for the user after one login, got ${stored.length}`);
    const storedDoc = stored[0] || {};
    console.assert(HASH_RE.test(storedDoc.tokenHash || ''), 'Stored tokenHash must be 64 lowercase hex characters (D2)');
    console.assert(storedDoc.tokenHash === sha256(first.token), 'Stored tokenHash must equal SHA-256 hex of the cookie value (D2)');
    console.assert(storedDoc.tokenHash !== first.token, 'Stored hash must differ from the raw token');
    console.assert(!JSON.stringify(storedDoc).includes(first.token), 'No stored field may contain the raw token (S2)');
    console.log('PASS - only the SHA-256 hash is stored');

    // ------------------------------------------------ C. hash lookup authenticates
    let res = await request('GET', '/api/auth/me', { cookie: `sessionId=${first.token}` });
    console.assert(res.status === 200 && res.data.user && res.data.user.email === ba.email, '/me must resolve the user by token hash');
    console.log('PASS - token authenticates via hash lookup');

    // ------------------------------------------------ D. fresh unrelated token per login; concurrent sessions (D3, D4)
    const second = await login(ba);
    console.assert(second.res.status === 200 && TOKEN_RE.test(second.token || ''), 'Second login should succeed with a valid token');
    console.assert(second.token !== first.token, 'Each login must issue a new token (D3)');
    console.assert(second.token.slice(0, 8) !== first.token.slice(0, 8), 'Consecutive tokens must not share structure');
    console.assert(sha256(second.token) !== sha256(first.token), 'Consecutive token hashes must differ');
    console.assert((await Session.countDocuments({ userId: ba._id })) === 2, 'Concurrent sessions are allowed (D4)');
    console.log('PASS - fresh token per login; concurrent sessions allowed');

    // ------------------------------------------------ E. logout scope + clear-cookie attributes (F6, D4, D8)
    res = await request('POST', '/api/auth/logout', { cookie: `sessionId=${first.token}` });
    console.assert(res.status === 200, 'Logout should succeed');
    const clearSc = sessionCookie(res.setCookies);
    console.assert(isClearingCookie(clearSc), 'Logout must clear the session cookie');
    if (clearSc) {
      const clearAttrs = cookieAttrs(clearSc);
      const comparable = (a) => JSON.stringify({ httponly: 'httponly' in a, secure: 'secure' in a, samesite: (a.samesite || '').toLowerCase(), path: a.path });
      console.assert(comparable(clearAttrs) === comparable(loginAttrs), 'Clear-cookie attributes must match set-cookie attributes (D8)');
    }
    console.assert((await Session.countDocuments({ tokenHash: sha256(first.token) })) === 0, 'Logout must delete the presented session');
    console.assert((await Session.countDocuments({ tokenHash: sha256(second.token) })) === 1, 'Logout must not delete other sessions of the same user (D4)');
    res = await request('GET', '/api/auth/me', { cookie: `sessionId=${second.token}` });
    console.assert(res.status === 200, 'The other concurrent session must remain valid');
    res = await request('GET', '/api/auth/me', { cookie: `sessionId=${first.token}` });
    console.assert(res.status === 401 && res.data.error === 'Unauthorized: Invalid session', 'A logged-out token must be rejected with 401 Invalid session');
    console.log('PASS - logout deletes exactly the presented session');

    // ------------------------------------------------ F. legacy ObjectId cookie (S5, D10)
    const legacy = new mongoose.Types.ObjectId().toHexString();
    let probe = await sessionOpsDuring(() => request('GET', '/api/auth/me', { cookie: `sessionId=${legacy}` }));
    console.assert(probe.result.status === 400 && probe.result.data.error === 'Bad Request: Invalid session ID format', 'Legacy ObjectId cookie must get 400 Invalid session ID format (D10)');
    console.assert(probe.sessionOps.length === 0, `Legacy cookie must be rejected before any session query, saw ${probe.sessionOps.join(',')}`);
    console.assert(isClearingCookie(sessionCookie(probe.result.setCookies)), 'Legacy cookie rejection must clear the cookie');
    console.log('PASS - legacy ObjectId cookie rejected with 400');

    // ------------------------------------------------ G. malformed tokens (S6, D10)
    for (const bad of ['abc', `${second.token}x`, `${second.token.slice(0, 42)}=`, `${second.token.slice(0, 42)}.`, 'j:{"a":1}']) {
      probe = await sessionOpsDuring(() => request('GET', '/api/auth/me', { cookie: `sessionId=${encodeURIComponent(bad)}` }));
      console.assert(probe.result.status === 400 && probe.result.data.error === 'Bad Request: Invalid session ID format', `Malformed token must get 400 (len ${bad.length})`);
      console.assert(probe.sessionOps.length === 0, 'Malformed token must be rejected before any session query');
    }
    console.log('PASS - malformed tokens rejected with 400 before any query');

    // ------------------------------------------------ H. unknown well-formed token
    const unknown = generateSessionToken();
    res = await request('GET', '/api/auth/me', { cookie: `sessionId=${unknown}` });
    console.assert(res.status === 401 && res.data.error === 'Unauthorized: Invalid session', 'Unknown well-formed token must get 401 Invalid session');
    console.assert(isClearingCookie(sessionCookie(res.setCookies)), 'Unknown token rejection must clear the cookie');
    console.log('PASS - unknown token rejected with 401');

    // ------------------------------------------------ I. S10 lookup safety (U2)
    for (const value of [undefined, null, '', legacy, {}, ['x'], 12345]) {
      probe = await sessionOpsDuring(() => findSessionByToken(value));
      console.assert(probe.result === null, `findSessionByToken(${JSON.stringify(value)}) must return null`);
      console.assert(probe.sessionOps.length === 0, `findSessionByToken(${JSON.stringify(value)}) must not query the database (S10)`);
    }
    let threw = false;
    try { hashSessionToken(null); } catch (e) { threw = true; }
    console.assert(threw, 'hashSessionToken must refuse values that are not format-valid tokens');
    console.assert(isValidSessionTokenFormat(generateSessionToken()), 'Generated tokens must pass the format check');
    console.log('PASS - S10 lookup safeguards');

    // ------------------------------------------------ J. missing cookie
    res = await request('GET', '/api/auth/me');
    console.assert(res.status === 401 && res.data.error === 'Unauthorized: No session', 'Missing cookie must get 401 No session');
    console.log('PASS - missing cookie rejected');

    // ------------------------------------------------ K. idle timeout unchanged (DEC-026)
    const idle = await directSession(ba, { lastActivityAt: new Date(Date.now() - 3 * 60 * 60 * 1000) });
    res = await request('GET', '/api/auth/me', { cookie: `sessionId=${idle.token}` });
    console.assert(res.status === 401 && res.data.error === 'Unauthorized: Session idle timeout', 'Idle session must get 401 Session idle timeout');
    console.assert((await Session.countDocuments({ _id: idle.doc._id })) === 0, 'Idle session must be deleted');
    console.assert(isClearingCookie(sessionCookie(res.setCookies)), 'Idle rejection must clear the cookie');
    console.log('PASS - idle timeout');

    // ------------------------------------------------ L. absolute expiry unchanged (DEC-026)
    const expired = await directSession(ba, { expiresAt: new Date(Date.now() - 1000) });
    res = await request('GET', '/api/auth/me', { cookie: `sessionId=${expired.token}` });
    console.assert(res.status === 401 && res.data.error === 'Unauthorized: Session expired', `Expired session must get 401 Session expired, got ${res.status} ${res.data.error}`);
    console.assert((await Session.countDocuments({ _id: expired.doc._id })) === 0, 'Expired session must be deleted');
    console.log('PASS - absolute expiry');

    // ------------------------------------------------ M. missing school association cleanup (D7)
    const orphanSession = await directSession(orphan);
    res = await request('GET', '/api/auth/me', { cookie: `sessionId=${orphanSession.token}` });
    console.assert(res.status === 401 && res.data.error === 'Unauthorized: School association missing', 'Missing school association must keep its 401 message');
    console.assert((await Session.countDocuments({ _id: orphanSession.doc._id })) === 0, 'Missing-school-association rejection must delete the session (D7)');
    console.assert(isClearingCookie(sessionCookie(res.setCookies)), 'Missing-school-association rejection must clear the cookie (D7)');
    console.log('PASS - missing school association cleanup');

    // ------------------------------------------------ N. deactivation still invalidates all user sessions (F7)
    const saLogin = await login(sa);
    console.assert(saLogin.res.status === 200, 'School admin login should succeed');
    const third = await directSession(ba);
    console.assert((await Session.countDocuments({ userId: ba._id })) === 2, 'Business admin should have two sessions before deactivation');
    await deactivateUser(ba._id);
    console.assert((await Session.countDocuments({ userId: ba._id })) === 0, 'Deactivation must delete all of the user\'s sessions');
    res = await request('GET', '/api/auth/me', { cookie: `sessionId=${third.token}` });
    console.assert(res.status === 401, 'Tokens of a deactivated user must be rejected');
    res = await request('GET', '/api/auth/me', { cookie: `sessionId=${saLogin.token}` });
    console.assert(res.status === 200, 'Other users\' sessions must be unaffected by deactivation');
    console.log('PASS - deactivation invalidates all of the user\'s sessions');

    // ------------------------------------------------ O. no raw token persisted or logged (S2, V1, V3, U5)
    const userIds = registry.idsFor(User);
    const remaining = await Session.find({ userId: { $in: userIds } }).lean();
    const dump = JSON.stringify(remaining);
    console.assert(issuedTokens.length >= 6, `Expected several issued tokens, got ${issuedTokens.length}`);
    console.assert(issuedTokens.every((t) => !dump.includes(t)), 'No raw token may appear in any stored session (S2)');
    console.assert(remaining.every((s) => HASH_RE.test(s.tokenHash || '')), 'Every stored session must carry a valid tokenHash');
    const logText = captured.join('\n');
    console.assert(issuedTokens.every((t) => !logText.includes(t)), 'No raw token may appear in log output (V3)');
    console.log('PASS - no raw token persisted or logged');

    console.log('--- ALL R1 SESSION TOKEN TESTS COMPLETED ---');
  } finally {
    mongoose.set('debug', false);
    console.log = originalLog;
    console.error = originalError;
    console.warn = originalWarn;
  }
});
