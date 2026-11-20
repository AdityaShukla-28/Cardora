/**
 * R3 — Business Admin provisioning, creation and deactivation.
 */
require('dotenv').config({ quiet: true });
const argon2 = require('argon2');
const Business = require('./src/models/Business');
const School = require('./src/models/School');
const User = require('./src/models/User');
const Session = require('./src/models/Session');
const app = require('./src/app');
const { provisionBusiness } = require('./src/services/provisioning.service');
const { deactivateBusinessAdmin } = require('./src/services/deactivation.service');
const { AppError } = require('./src/utils/appError');
const { generateSessionToken, hashSessionToken, SESSION_COOKIE_NAME } = require('./src/services/session.service');
const { runSuite } = require('./test-utils/testDb');

runSuite('test-business-admin', async ({ registry, tag, email, startServer }) => {
  const { baseUrl } = await startServer(app);
  const password = 'Password123!';
  const passwordHash = await argon2.hash(password);

  const request = async (method, path, body = null, cookie = '') => {
    const options = { method, headers: { 'Content-Type': 'application/json' } };
    if (body) options.body = JSON.stringify(body);
    if (cookie) options.headers.Cookie = cookie;
    const res = await fetch(`${baseUrl}${path}`, options);
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data, headers: res.headers };
  };
  const login = async (userEmail, businessId) => {
    const res = await request('POST', '/api/auth/login', { businessId: String(businessId), email: userEmail, password });
    return { status: res.status, cookie: (res.headers.get('set-cookie') || '').split(';')[0] };
  };
  const me = async (cookie) => (await request('GET', '/api/auth/me', null, cookie)).status;
  const makeBusiness = async (label) => registry.track(Business, await Business.create({ name: tag(label) }));
  const makeBa = async (business, local) => registry.track(User, await User.create({
    businessId: business._id, role: 'business_admin', name: `BA ${local}`, email: email(local), passwordHash
  }));
  // Direct session creation (DEVELOPMENT_RULES §3.4): avoids the login rate limiter
  // in race tests. The raw token lives only in memory as the cookie value.
  const directCookie = async (user) => {
    const token = generateSessionToken();
    const now = new Date();
    await Session.create({ userId: user._id, tokenHash: hashSessionToken(token), createdAt: now, lastActivityAt: now, expiresAt: new Date(now.getTime() + 3600000) });
    return `${SESSION_COOKIE_NAME}=${token}`;
  };
  const activeBaCount = (business) => User.countDocuments({ businessId: business._id, role: 'business_admin', status: 'active' });

  // ------------------------------------------------------------------ provisioning
  console.log('--- R3: initial Business Admin provisioning ---');
  const provisioned = await provisionBusiness({
    businessName: tag('BA Provisioned Biz'), adminName: 'Main Admin', adminEmail: email('ba_main').toUpperCase(), adminPassword: password
  });
  registry.track(Business, provisioned.business._id);
  registry.track(User, provisioned.admin._id);
  const mainAdmin = await User.findById(provisioned.admin._id);
  console.assert(mainAdmin && mainAdmin.role === 'business_admin' && mainAdmin.status === 'active'
    && String(mainAdmin.businessId) === String(provisioned.business._id) && mainAdmin.schoolId === null,
  'Provisioning creates an active Business Admin in the new business');
  console.assert(mainAdmin.email === email('ba_main'), 'Provisioning normalizes the admin email');
  console.assert(mainAdmin.passwordHash.startsWith('$argon2') && mainAdmin.passwordHash !== password, 'Provisioning stores only an Argon2 hash');
  console.assert(!JSON.stringify(provisioned).includes(password) && !JSON.stringify(provisioned).includes('$argon2'),
    'Provisioning result exposes neither password nor hash');
  console.assert((await login(email('ba_main'), provisioned.business._id)).status === 200, 'Provisioned admin can log in');

  let threw = null;
  try { await provisionBusiness({ businessName: tag('BA Bad'), adminName: 'X', adminEmail: 'not-an-email', adminPassword: password }); } catch (e) { threw = e; }
  console.assert(threw instanceof AppError && threw.status === 400, 'Provisioning rejects invalid input');
  threw = null;
  try { await provisionBusiness({ businessName: tag('BA Weak'), adminName: 'X', adminEmail: email('ba_weak'), adminPassword: 'short' }); } catch (e) { threw = e; }
  console.assert(threw instanceof AppError && threw.status === 400, 'Provisioning rejects a short password');
  console.assert(await Business.countDocuments({ name: { $in: [tag('BA Bad'), tag('BA Weak')] } }) === 0, 'Rejected provisioning creates no business');

  // Atomicity: if the admin cannot be created, the business is rolled back too.
  const originalCreate = User.create;
  User.create = async () => { throw new Error('simulated admin insert failure'); };
  threw = null;
  try { await provisionBusiness({ businessName: tag('BA Rollback'), adminName: 'X', adminEmail: email('ba_rb'), adminPassword: password }); } catch (e) { threw = e; } finally { User.create = originalCreate; }
  console.assert(threw && await Business.countDocuments({ name: tag('BA Rollback') }) === 0, 'Provisioning is atomic: failed admin creation leaves no business');

  // ------------------------------------------------------------------ creation via API
  console.log('--- R3: additional Business Admin creation ---');
  const bizA = await makeBusiness('BA Biz A');
  const bizB = await makeBusiness('BA Biz B');
  const schoolA = registry.track(School, await School.create({ name: tag('BA School A'), businessId: bizA._id }));
  const baA1 = await makeBa(bizA, 'ba_a1');
  const baB1 = await makeBa(bizB, 'ba_b1');
  const saA = registry.track(User, await User.create({ businessId: bizA._id, schoolId: schoolA._id, role: 'school_admin', name: 'SA A', email: email('ba_sa_a'), passwordHash }));
  const ssA = registry.track(User, await User.create({ businessId: bizA._id, schoolId: schoolA._id, role: 'school_staff', name: 'SS A', email: email('ba_ss_a'), passwordHash }));
  const cA1 = (await login(baA1.email, bizA._id)).cookie;
  const cB1 = (await login(baB1.email, bizB._id)).cookie;
  const cSa = (await login(saA.email, bizA._id)).cookie;
  const cSs = (await login(ssA.email, bizA._id)).cookie;

  let res = await request('POST', '/api/users/business-admin', {
    name: 'BA A2', email: email('ba_a2'), password, businessId: String(bizB._id), schoolId: String(schoolA._id), role: 'school_staff'
  }, cA1);
  console.assert(res.status === 201 && res.data.user.role === 'business_admin', 'Business Admin creates another Business Admin');
  const baA2 = registry.track(User, res.data.user);
  console.assert(String(res.data.user.businessId) === String(bizA._id), 'Client-supplied businessId is ignored (created in own business)');
  console.assert(res.data.user.schoolId === null, 'Client-supplied schoolId is ignored for Business Admins');
  console.assert(res.data.user.passwordHash === undefined, 'passwordHash is not returned');
  console.assert((await login(email('ba_a2'), bizA._id)).status === 200, 'Created Business Admin can log in');

  res = await request('POST', '/api/users/business-admin', { name: 'Dup', email: email('ba_a2'), password }, cA1);
  console.assert(res.status === 409, 'Duplicate email in the same business is rejected (409)');
  res = await request('POST', '/api/users/business-admin', { name: '', email: 'bad', password: 'x' }, cA1);
  console.assert(res.status === 400, 'Invalid creation payload is rejected (400)');
  res = await request('POST', '/api/users/business-admin', { name: 'Hack', email: email('ba_hack_sa'), password }, cSa);
  console.assert(res.status === 403, 'School Admin cannot create Business Admins');
  res = await request('POST', '/api/users/business-admin', { name: 'Hack', email: email('ba_hack_ss'), password }, cSs);
  console.assert(res.status === 403, 'School Staff cannot create Business Admins');
  res = await request('POST', '/api/users/business-admin', { name: 'Hack', email: email('ba_hack_anon'), password });
  console.assert(res.status === 401, 'Unauthenticated creation is rejected');
  console.assert(await User.countDocuments({ email: { $in: [email('ba_hack_sa'), email('ba_hack_ss'), email('ba_hack_anon')] } }) === 0,
    'Rejected creation attempts create no account');

  res = await request('POST', '/api/users/business-admin', { name: 'BA B2', email: email('ba_b2'), password }, cB1);
  const baB2 = registry.track(User, res.data.user);
  console.assert(res.status === 201 && String(baB2.businessId) === String(bizB._id), 'Each Business Admin creates admins only in their own business');

  // ------------------------------------------------------------------ deactivation
  console.log('--- R3: Business Admin deactivation ---');
  const baA3 = await makeBa(bizA, 'ba_a3'); // bizA: A1, A2, A3 active
  const cA2 = (await login(email('ba_a2'), bizA._id)).cookie;
  const cA3 = (await login(baA3.email, bizA._id)).cookie;

  res = await request('PATCH', `/api/users/${baA1._id}/deactivate`, null, cSa);
  console.assert(res.status === 404 && (await User.findById(baA1._id)).status === 'active', 'School Admin cannot deactivate a Business Admin');
  res = await request('PATCH', `/api/users/${baA1._id}/deactivate`, null, cB1);
  console.assert(res.status === 404 && (await User.findById(baA1._id)).status === 'active', 'Cross-business deactivation is rejected (404)');
  res = await request('PATCH', `/api/users/${baA1._id}`, { name: 'Hijack' }, cB1);
  console.assert(res.status === 404, 'Cross-business edit is rejected (404)');

  res = await request('PATCH', `/api/users/${baA2._id}`, { name: 'BA A2 Renamed' }, cA1);
  console.assert(res.status === 200 && res.data.user.name === 'BA A2 Renamed', 'Business Admin can edit another Business Admin');

  res = await request('PATCH', `/api/users/${baA3._id}/deactivate`, null, cA1);
  console.assert(res.status === 200 && res.data.user.status === 'inactive', 'Business Admin deactivates another Business Admin');
  console.assert(res.data.user.passwordHash === undefined, 'Deactivation response excludes passwordHash');
  console.assert(await me(cA3) === 401 && await Session.countDocuments({ userId: baA3._id }) === 0, 'Deactivated Business Admin sessions are invalidated');

  res = await request('PATCH', `/api/users/${baA3._id}/deactivate`, null, cA1);
  console.assert(res.status === 200 && res.data.user.status === 'inactive', 'Deactivating an already inactive admin is idempotent');

  res = await request('PATCH', `/api/users/${baA2._id}/deactivate`, null, cA2);
  console.assert(res.status === 200 && res.data.user.status === 'inactive', 'Self-deactivation succeeds while another active admin remains');
  console.assert(await me(cA2) === 401, 'Self-deactivation invalidates the caller\'s own session');

  res = await request('PATCH', `/api/users/${baA1._id}/deactivate`, null, cA1);
  console.assert(res.status === 409 && res.data.code === 'LAST_ACTIVE_BUSINESS_ADMIN', 'Last active Business Admin cannot deactivate themselves (409)');
  console.assert((await User.findById(baA1._id)).status === 'active' && await me(cA1) === 200, 'Rejected last-admin deactivation changes nothing (status and session kept)');

  res = await request('PATCH', `/api/users/${baA3._id}/activate`, null, cA1);
  console.assert(res.status === 200 && res.data.user.status === 'active', 'Business Admin can reactivate another Business Admin');
  res = await request('PATCH', `/api/users/${baA1._id}/deactivate`, null, (await login(baA3.email, bizA._id)).cookie);
  console.assert(res.status === 200, 'Another admin can deactivate A1 once A3 is active again');
  res = await request('PATCH', `/api/users/${baA3._id}/deactivate`, null, (await login(baA3.email, bizA._id)).cookie);
  console.assert(res.status === 409 && res.data.code === 'LAST_ACTIVE_BUSINESS_ADMIN' && await activeBaCount(bizA) === 1,
    'The business always keeps one active Business Admin');

  // ------------------------------------------------------------------ concurrency (deterministic barrier)
  console.log('--- R3: concurrency (barrier) ---');
  const bizC = await makeBusiness('BA Biz C');
  const baX = await makeBa(bizC, 'ba_cx');
  const baY = await makeBa(bizC, 'ba_cy');
  let reachedCommit; const t1AtCommit = new Promise((r) => { reachedCommit = r; });
  let release; const barrier = new Promise((r) => { release = r; });
  let sawConflict; const t2Conflicted = new Promise((r) => { sawConflict = r; });
  let t2Retries = 0;

  const t1 = deactivateBusinessAdmin(baX._id, bizC._id, { beforeCommit: async () => { reachedCommit(); await barrier; } });
  await t1AtCommit; // T1 holds its uncommitted deactivation of X
  const t2 = deactivateBusinessAdmin(baY._id, bizC._id, { onRetry: () => { t2Retries += 1; sawConflict(); } });
  await t2Conflicted; // T2 was forced to conflict on the Business document instead of reading a stale count
  release();
  const [r1, r2] = await Promise.allSettled([t1, t2]);
  console.assert(t2Retries >= 1, 'Concurrent deactivation conflicts on the Business lock (no write skew)');
  console.assert(r1.status === 'fulfilled' && r1.value && r1.value.status === 'inactive', 'Barrier: first deactivation commits');
  console.assert(r2.status === 'rejected' && r2.reason.code === 'LAST_ACTIVE_BUSINESS_ADMIN', 'Barrier: second deactivation is rejected after retry with LAST_ACTIVE_BUSINESS_ADMIN');
  console.assert(await activeBaCount(bizC) === 1, 'Barrier: business keeps exactly one active Business Admin');

  // ------------------------------------------------------------------ concurrency (HTTP race, repeated)
  console.log('--- R3: concurrency (simultaneous HTTP self-deactivation) ---');
  const bizD = await makeBusiness('BA Biz D');
  const admins = [];
  for (let i = 0; i < 5; i += 1) admins.push(await makeBa(bizD, `ba_d${i}`));
  let raceOk = true;
  for (let round = 0; round < 3; round += 1) {
    await User.updateMany({ _id: { $in: admins.map((a) => a._id) } }, { $set: { status: 'active' } });
    const cookies = [];
    for (const a of admins) cookies.push(await directCookie(a));
    const results = await Promise.all(admins.map((a, i) => request('PATCH', `/api/users/${a._id}/deactivate`, null, cookies[i])));
    const ok = results.filter((r) => r.status === 200).length;
    const rejectedProperly = results.every((r) => r.status === 200 || (r.status === 409 && ['LAST_ACTIVE_BUSINESS_ADMIN', 'CONCURRENT_UPDATE'].includes(r.data.code)));
    const active = await activeBaCount(bizD);
    if (!(active >= 1 && ok <= 4 && ok + active === 5 && rejectedProperly)) raceOk = false;
    console.log(`  round ${round + 1}: ${ok} deactivated, ${active} still active; statuses ${results.map((r) => `${r.status}${r.data.code ? ':' + r.data.code : ''}`).join(', ')}`);
  }
  console.assert(raceOk, 'Simultaneous self-deactivation of all 5 admins never leaves the business without an active admin (3 rounds)');

  console.log('--- R3 TESTS COMPLETED ---');
});
