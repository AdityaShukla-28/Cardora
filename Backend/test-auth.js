require('dotenv').config();
const argon2 = require('argon2');
const Business = require('./src/models/Business');
const School = require('./src/models/School');
const User = require('./src/models/User');
const Session = require('./src/models/Session');
const express = require('express');
const app = require('./src/app');
const { runSuite } = require('./test-utils/testDb');

// Add a dummy route to test authorization. It is mounted on a test-only wrapper
// app IN FRONT of the real app: the real app ends with its JSON 404 and error
// handlers (L1), so routes appended to it afterwards would never be reached.
const { requireAuth, authorizeRoles, requireSchoolAccess } = require('./src/middlewares/auth.middleware');
const testApp = express();
testApp.use(express.json());
testApp.use(require('cookie-parser')());
testApp.get('/api/test-school/:schoolId', requireAuth, requireSchoolAccess, (req, res) => res.json({ success: true }));
testApp.use(app);

runSuite('test-auth', async ({ registry, tag, email, startServer }) => {
  const { baseUrl } = await startServer(testApp);

  // 1. Setup Test Data (every document is tracked for scoped cleanup)
  const business = registry.track(Business, await Business.create({ name: tag('Test Business') }));

  const schoolActive = registry.track(School, await School.create({ name: tag('Active School'), businessId: business._id, status: 'active' }));
  const schoolInactive = registry.track(School, await School.create({ name: tag('Inactive School'), businessId: business._id, status: 'inactive' }));

  const password = 'Password123!';
  const passwordHash = await argon2.hash(password);

  const busAdmin = registry.track(User, await User.create({
    businessId: business._id,
    role: 'business_admin',
    name: 'Bus Admin',
    email: email('admin', 'bus.com'),
    passwordHash
  }));

  const schoolAdminActive = registry.track(User, await User.create({
    businessId: business._id,
    schoolId: schoolActive._id,
    role: 'school_admin',
    name: 'School Admin',
    email: email('admin', 'active.com'),
    passwordHash
  }));

  const schoolAdminInactiveUser = registry.track(User, await User.create({
    businessId: business._id,
    schoolId: schoolActive._id,
    role: 'school_admin',
    name: 'School Admin Inactive',
    email: email('admin2', 'active.com'),
    passwordHash,
    status: 'inactive'
  }));

  const schoolAdminInactiveSchool = registry.track(User, await User.create({
    businessId: business._id,
    schoolId: schoolInactive._id,
    role: 'school_admin',
    name: 'School Admin Inactive School',
    email: email('admin', 'inactive.com'),
    passwordHash
  }));

  // Session assertions only consider sessions belonging to this run's users.
  const testUserIds = () => registry.idsFor(User);

  let activeCookie = '';

  const request = async (method, path, body = null, cookie = '') => {
    const options = {
      method,
      headers: { 'Content-Type': 'application/json' },
    };
    if (body) options.body = JSON.stringify(body);
    if (cookie) options.headers['Cookie'] = cookie;

    const res = await fetch(`${baseUrl}${path}`, options);
    const data = await res.json();
    return { status: res.status, data, headers: res.headers };
  };

  const getCookie = (headers) => {
    const raw = headers.get('set-cookie');
    if (!raw) return '';
    return raw.split(';')[0];
  };

  console.log('--- RUNNING TESTS ---');

  // Test: Invalid credentials (password)
  let res = await request('POST', '/api/auth/login', { businessId: String(busAdmin.businessId), email: busAdmin.email, password: 'wrong' });
  console.assert(res.status === 401 && res.data.error === 'Invalid business ID, email or password', 'Invalid password should fail generically');

  // Test: Invalid credentials (email)
  res = await request('POST', '/api/auth/login', { businessId: String(busAdmin.businessId), email: email('not', 'found.com'), password });
  console.assert(res.status === 401 && res.data.error === 'Invalid business ID, email or password', 'Invalid email should fail generically');

  // Test: Inactive user
  res = await request('POST', '/api/auth/login', { businessId: String(schoolAdminInactiveUser.businessId), email: schoolAdminInactiveUser.email, password });
  console.assert(res.status === 403 && res.data.error === 'Account is inactive', 'Inactive user should be rejected');

  // Test: Inactive school
  res = await request('POST', '/api/auth/login', { businessId: String(schoolAdminInactiveSchool.businessId), email: schoolAdminInactiveSchool.email, password });
  console.assert(res.status === 403 && res.data.error === 'School is inactive', 'Inactive school should be rejected');

  // Test: Valid login succeeds and returns safe user data (no passwordHash)
  res = await request('POST', '/api/auth/login', { businessId: String(busAdmin.businessId), email: busAdmin.email, password });
  console.assert(res.status === 200, 'Valid login should succeed');
  console.assert(!res.data.user.passwordHash, 'passwordHash must never be returned');
  activeCookie = getCookie(res.headers);
  console.assert(activeCookie.includes('sessionId='), 'Session cookie must be set');

  // Test: MongoDB backed session created (scoped to this run's users)
  const sessionCount = await Session.countDocuments({ userId: { $in: testUserIds() } });
  console.assert(sessionCount === 1, 'Session should be stored in MongoDB');

  // Test: /me with valid session
  res = await request('GET', '/api/auth/me', null, activeCookie);
  console.assert(res.status === 200 && res.data.user.email === busAdmin.email, '/me should resolve user');

  // Test: /me without session
  res = await request('GET', '/api/auth/me');
  console.assert(res.status === 401, '/me without session should fail');

  // Test: Role and cross-school access rejection
  // Business Admin can access the school
  res = await request('GET', `/api/test-school/${schoolActive._id}`, null, activeCookie);
  console.assert(res.status === 200, 'Business admin should be able to access school');

  // School admin logs in
  let saRes = await request('POST', '/api/auth/login', { businessId: String(schoolAdminActive.businessId), email: schoolAdminActive.email, password });
  let saCookie = getCookie(saRes.headers);

  // School admin accesses own school
  res = await request('GET', `/api/test-school/${schoolActive._id}`, null, saCookie);
  console.assert(res.status === 200, 'School admin should be able to access own school');

  // School admin accesses other school
  res = await request('GET', `/api/test-school/${schoolInactive._id}`, null, saCookie);
  console.assert(res.status === 403, 'School admin cross-school access should be rejected');

  // Test: Logout
  res = await request('POST', '/api/auth/logout', null, activeCookie);
  console.assert(res.status === 200, 'Logout should succeed');

  // Verify session invalidated in DB
  const remainingSessions = await Session.find({ userId: busAdmin._id });
  console.assert(remainingSessions.length === 0, 'Session should be invalidated from MongoDB');

  // Test: Invalid/expired session rejected
  res = await request('GET', '/api/auth/me', null, activeCookie);
  console.assert(res.status === 401, 'Logged out session should be rejected');

  console.log('--- ALL TESTS COMPLETED ---');
});
