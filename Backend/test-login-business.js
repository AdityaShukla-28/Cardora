/**
 * M3 — business-scoped login (DEC-013 email uniqueness per business; Option A:
 * the business is identified by its existing `_id`).
 *
 * The login rate limiter allows 10 attempts per 15 minutes per IP and process;
 * this suite makes exactly 10 login requests so the limiter is never relaxed.
 */
require('dotenv').config({ quiet: true });
const argon2 = require('argon2');
const mongoose = require('mongoose');
const Business = require('./src/models/Business');
const User = require('./src/models/User');
const Session = require('./src/models/Session');
const app = require('./src/app');
const { runSuite } = require('./test-utils/testDb');

runSuite('test-login-business', async ({ registry, tag, email, startServer }) => {
  const { baseUrl } = await startServer(app);
  let loginRequests = 0;
  const login = async (body) => {
    loginRequests += 1;
    const res = await fetch(`${baseUrl}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data, cookie: (res.headers.get('set-cookie') || '').split(';')[0], setCookie: res.headers.get('set-cookie') || '' };
  };
  const me = async (cookie) => {
    const res = await fetch(`${baseUrl}/api/auth/me`, { headers: { Cookie: cookie } });
    return { status: res.status, data: await res.json().catch(() => ({})) };
  };

  // The SAME email exists in two businesses with DIFFERENT passwords (allowed by DEC-013).
  const bizA = registry.track(Business, await Business.create({ name: tag('LB Biz A') }));
  const bizB = registry.track(Business, await Business.create({ name: tag('LB Biz B') }));
  const shared = email('lb_shared');
  const pwA = 'PasswordA123!';
  const pwB = 'PasswordB456!';
  const userA = registry.track(User, await User.create({ businessId: bizA._id, role: 'business_admin', name: 'Shared A', email: shared, passwordHash: await argon2.hash(pwA) }));
  const userB = registry.track(User, await User.create({ businessId: bizB._id, role: 'business_admin', name: 'Shared B', email: shared, passwordHash: await argon2.hash(pwB) }));
  const unknownBusiness = new mongoose.Types.ObjectId();
  console.assert(!(await Business.exists({ _id: unknownBusiness })), 'Precondition: generated business id does not exist');

  console.log('--- M3: successful business-scoped login ---');
  let res = await login({ businessId: String(bizA._id), email: shared.toUpperCase(), password: pwA });
  console.assert(res.status === 200 && String(res.data.user._id) === String(userA._id) && String(res.data.user.businessId) === String(bizA._id),
    'Correct business ID, email and password log in to that business\'s account');
  console.assert(/HttpOnly/i.test(res.setCookie) && /SameSite=Lax/i.test(res.setCookie), 'Session cookie keeps its HttpOnly / SameSite=Lax attributes');
  let who = await me(res.cookie);
  console.assert(who.status === 200 && String(who.data.user._id) === String(userA._id), 'Session from business A resolves to user A');

  res = await login({ businessId: String(bizB._id), email: shared, password: pwB });
  console.assert(res.status === 200 && String(res.data.user._id) === String(userB._id), 'Same email in business B logs in to the business B account');
  who = await me(res.cookie);
  console.assert(who.status === 200 && String(who.data.user.businessId) === String(bizB._id), 'Session from business B resolves to business B');

  console.log('--- M3: generic failures ---');
  const failures = [];
  failures.push(['correct credentials for A with business B\'s ID', await login({ businessId: String(bizB._id), email: shared, password: pwA })]);
  failures.push(['unknown business ID', await login({ businessId: String(unknownBusiness), email: shared, password: pwA })]);
  failures.push(['missing business ID', await login({ email: shared, password: pwA })]);
  failures.push(['malformed business ID', await login({ businessId: 'not-an-object-id', email: shared, password: pwA })]);
  failures.push(['wrong password', await login({ businessId: String(bizA._id), email: shared, password: 'Wrong123!' })]);
  failures.push(['unknown account in a real business', await login({ businessId: String(bizA._id), email: email('lb_nobody'), password: pwA })]);
  failures.push(['business ID sent as an object', await login({ businessId: { $ne: null }, email: shared, password: pwA })]);
  failures.push(['business ID sent as an array', await login({ businessId: [String(bizA._id), String(bizB._id)], email: shared, password: pwA })]);

  const reference = JSON.stringify({ status: 401, data: { error: 'Invalid business ID, email or password' } });
  for (const [label, r] of failures) {
    console.assert(JSON.stringify({ status: r.status, data: r.data }) === reference, `Generic 401 for ${label}`);
    console.assert(r.setCookie === '', `No session cookie for ${label}`);
  }
  console.assert(new Set(failures.map(([, r]) => JSON.stringify({ status: r.status, data: r.data }))).size === 1,
    'All failure responses are identical (no business or account enumeration)');

  const sessions = await Session.countDocuments({ userId: { $in: [userA._id, userB._id] } });
  console.assert(sessions === 2, `Only the two successful logins created sessions (found ${sessions})`);
  console.assert(loginRequests === 10, `Suite stays within the login rate limit (made ${loginRequests} login requests)`);

  console.log('--- M3 TESTS COMPLETED ---');
});
