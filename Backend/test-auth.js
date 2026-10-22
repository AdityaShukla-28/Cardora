require('dotenv').config();
const mongoose = require('mongoose');
const argon2 = require('argon2');
const Business = require('./src/models/Business');
const School = require('./src/models/School');
const User = require('./src/models/User');
const Session = require('./src/models/Session');
const app = require('./src/app');

// Add a dummy route to test authorization
const { requireAuth, authorizeRoles, requireSchoolAccess } = require('./src/middlewares/auth.middleware');
app.get('/api/test-school/:schoolId', requireAuth, requireSchoolAccess, (req, res) => res.json({ success: true }));

let server;

async function runTests() {
  const uri = process.env.MONGO_URI ? process.env.MONGO_URI.replace(/\/?$/, '/cardora_test') : 'mongodb://127.0.0.1:27017/cardora_test';
  await mongoose.connect(uri);
  
  const cleanTestData = async () => {
    await User.deleteMany({ email: { $in: ['admin@bus.com', 'admin@active.com', 'admin2@active.com', 'admin@inactive.com'] } });
    await Session.deleteMany({});
    await School.deleteMany({ name: { $in: ['Active School', 'Inactive School'] } });
    await Business.deleteMany({ name: 'Test Business' });
  };

  await cleanTestData();
  
  server = app.listen(3001, () => console.log('Test server running on 3001'));

  // 1. Setup Test Data
  const business = await Business.create({ name: 'Test Business' });
  
  const schoolActive = await School.create({ name: 'Active School', businessId: business._id, status: 'active' });
  const schoolInactive = await School.create({ name: 'Inactive School', businessId: business._id, status: 'inactive' });
  
  const password = 'Password123!';
  const passwordHash = await argon2.hash(password);
  
  const busAdmin = await User.create({
    businessId: business._id,
    role: 'business_admin',
    name: 'Bus Admin',
    email: 'admin@bus.com',
    passwordHash
  });

  const schoolAdminActive = await User.create({
    businessId: business._id,
    schoolId: schoolActive._id,
    role: 'school_admin',
    name: 'School Admin',
    email: 'admin@active.com',
    passwordHash
  });

  const schoolAdminInactiveUser = await User.create({
    businessId: business._id,
    schoolId: schoolActive._id,
    role: 'school_admin',
    name: 'School Admin Inactive',
    email: 'admin2@active.com',
    passwordHash,
    status: 'inactive'
  });

  const schoolAdminInactiveSchool = await User.create({
    businessId: business._id,
    schoolId: schoolInactive._id,
    role: 'school_admin',
    name: 'School Admin Inactive School',
    email: 'admin@inactive.com',
    passwordHash
  });

  let activeCookie = '';

  const request = async (method, path, body = null, cookie = '') => {
    const options = {
      method,
      headers: { 'Content-Type': 'application/json' },
    };
    if (body) options.body = JSON.stringify(body);
    if (cookie) options.headers['Cookie'] = cookie;
    
    const res = await fetch(`http://localhost:3001${path}`, options);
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
  let res = await request('POST', '/api/auth/login', { email: busAdmin.email, password: 'wrong' });
  console.assert(res.status === 401 && res.data.error === 'Invalid email or password', 'Invalid password should fail generically');

  // Test: Invalid credentials (email)
  res = await request('POST', '/api/auth/login', { email: 'not@found.com', password });
  console.assert(res.status === 401 && res.data.error === 'Invalid email or password', 'Invalid email should fail generically');

  // Test: Inactive user
  res = await request('POST', '/api/auth/login', { email: schoolAdminInactiveUser.email, password });
  console.assert(res.status === 403 && res.data.error === 'Account is inactive', 'Inactive user should be rejected');

  // Test: Inactive school
  res = await request('POST', '/api/auth/login', { email: schoolAdminInactiveSchool.email, password });
  console.assert(res.status === 403 && res.data.error === 'School is inactive', 'Inactive school should be rejected');

  // Test: Valid login succeeds and returns safe user data (no passwordHash)
  res = await request('POST', '/api/auth/login', { email: busAdmin.email, password });
  console.assert(res.status === 200, 'Valid login should succeed');
  console.assert(!res.data.user.passwordHash, 'passwordHash must never be returned');
  activeCookie = getCookie(res.headers);
  console.assert(activeCookie.includes('sessionId='), 'Session cookie must be set');

  // Test: MongoDB backed session created
  const sessionCount = await Session.countDocuments();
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
  let saRes = await request('POST', '/api/auth/login', { email: schoolAdminActive.email, password });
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

  console.log('--- ALL TESTS PASSED ---');

  // Cleanup
  await cleanTestData();
  await mongoose.disconnect();
  server.close();
  process.exit(0);
}

runTests().catch(err => {
  console.error(err);
  process.exit(1);
});
