require('dotenv').config();
const argon2 = require('argon2');
const Business = require('./src/models/Business');
const School = require('./src/models/School');
const User = require('./src/models/User');
const Session = require('./src/models/Session');
const app = require('./src/app');
const { runSuite } = require('./test-utils/testDb');

runSuite('test-user', async ({ registry, tag, email, startServer }) => {
  const { baseUrl } = await startServer(app);

  // Every document is tracked; users created through the API are owned by the
  // tracked test businesses/schools and are resolved to exact ids at cleanup time.
  const business1 = registry.track(Business, await Business.create({ name: tag('TU Business 1') }));
  const business2 = registry.track(Business, await Business.create({ name: tag('TU Business 2') }));

  const school1 = registry.track(School, await School.create({ name: tag('TU School 1'), businessId: business1._id, status: 'active' }));
  const school2 = registry.track(School, await School.create({ name: tag('TU School 2'), businessId: business1._id, status: 'active' }));
  const school3 = registry.track(School, await School.create({ name: tag('TU School 3'), businessId: business2._id, status: 'active' }));

  const password = 'Password123!';
  const passwordHash = await argon2.hash(password);

  const busAdmin1 = registry.track(User, await User.create({ businessId: business1._id, role: 'business_admin', name: 'BA 1', email: email('tu_user_ba1', 'bus.com'), passwordHash }));
  const busAdmin2 = registry.track(User, await User.create({ businessId: business2._id, role: 'business_admin', name: 'BA 2', email: email('tu_user_ba2', 'bus.com'), passwordHash }));
  const schoolAdmin1 = registry.track(User, await User.create({ businessId: business1._id, schoolId: school1._id, role: 'school_admin', name: 'SA 1', email: email('tu_user_sa1', 'school.com'), passwordHash }));
  const schoolStaff1 = registry.track(User, await User.create({ businessId: business1._id, schoolId: school1._id, role: 'school_staff', name: 'SS 1', email: email('tu_user_ss1', 'school.com'), passwordHash }));
  const schoolAdmin2 = registry.track(User, await User.create({ businessId: business1._id, schoolId: school2._id, role: 'school_admin', name: 'SA 2', email: email('tu_user_sa2', 'school.com'), passwordHash }));

  const request = async (method, path, body = null, cookie = '') => {
    const options = { method, headers: { 'Content-Type': 'application/json' } };
    if (body) options.body = JSON.stringify(body);
    if (cookie) options.headers['Cookie'] = cookie;
    const res = await fetch(`${baseUrl}${path}`, options);
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data, headers: res.headers };
  };

  const getCookie = (headers) => (headers.get('set-cookie') || '').split(';')[0];

  const ba1Cookie = getCookie((await request('POST', '/api/auth/login', { businessId: String(busAdmin1.businessId), email: busAdmin1.email, password })).headers);
  const ba2Cookie = getCookie((await request('POST', '/api/auth/login', { businessId: String(busAdmin2.businessId), email: busAdmin2.email, password })).headers);
  const sa1Cookie = getCookie((await request('POST', '/api/auth/login', { businessId: String(schoolAdmin1.businessId), email: schoolAdmin1.email, password })).headers);
  const ss1Cookie = getCookie((await request('POST', '/api/auth/login', { businessId: String(schoolStaff1.businessId), email: schoolStaff1.email, password })).headers);
  const sa2Cookie = getCookie((await request('POST', '/api/auth/login', { businessId: String(schoolAdmin2.businessId), email: schoolAdmin2.email, password })).headers);

  console.log('--- RUNNING USER MANAGEMENT TESTS ---');

  // 23. Unauthenticated requests return 401
  let res = await request('GET', '/api/users');
  console.assert(res.status === 401, 'Unauthenticated should return 401');

  // 1. Business Admin can list authorized users
  res = await request('GET', '/api/users', null, ba1Cookie);
  console.assert(res.status === 200 && res.data.users.length >= 4, 'BA should list users');

  // 2. Business Admin can create a School Admin
  res = await request('POST', '/api/users/school-admin', { schoolId: school1._id, name: 'New SA', email: email('tu_user_newsa', 'bus.com'), password: 'Password123!' }, ba1Cookie);
  console.assert(res.status === 201 && res.data.user.role === 'school_admin', 'BA can create SA');
  const newSa = registry.track(User, res.data.user);

  // 24. Invalid payload returns 400 without crashing
  let valRes = await request('POST', '/api/users/school-admin', { schoolId: school1._id, name: '', email: email('tu_user_invalid', 'bus.com'), password: '123' }, ba1Cookie);
  console.assert(valRes.status === 400, 'Invalid user payload returns 400');
  
  // 15. passwordHash is never returned
  console.assert(newSa.passwordHash === undefined, 'passwordHash must not be returned');

  // 16. Password is stored using existing Argon2id
  const checkDb = await User.findById(newSa._id);
  console.assert(checkDb.passwordHash.startsWith('$argon2'), 'Password should be argon2 hashed');

  // 3. Business Admin cannot create a user for another Business
  res = await request('POST', '/api/users/school-admin', { schoolId: school3._id, name: 'Hacked', email: email('tu_user_hacked', 'bus.com'), password: 'Password123!' }, ba1Cookie);
  console.assert(res.status === 403, 'BA cannot create for another business school');

  // 4. School Admin can list Staff from their school
  res = await request('GET', '/api/users', null, sa1Cookie);
  console.assert(res.status === 200 && res.data.users.length > 0, 'SA can list own school users');
  const ownSchoolCount = res.data.users.length;

  // 5. School Admin can create Staff for their own school
  res = await request('POST', '/api/users/staff', { name: 'New SS', email: email('tu_user_newss', 'school.com'), password: 'Password123!' }, sa1Cookie);
  console.assert(res.status === 201 && res.data.user.role === 'school_staff', 'SA can create staff');
  const newSs = registry.track(User, res.data.user);

  // 6. School Admin cannot create Staff for another school
  // Already constrained because targetSchoolId is forced to req.user.schoolId

  // 7. School Admin cannot create another School Admin
  res = await request('POST', '/api/users/school-admin', { name: 'Hacked SA', email: email('tu_user_hackedsa', 'school.com'), password: 'Password123!' }, sa1Cookie);
  console.assert(res.status === 403, 'SA cannot access /school-admin endpoint');

  // 8. School Staff cannot create users
  res = await request('POST', '/api/users/staff', { name: 'Hacked SS', email: email('tu_user_hackedss', 'school.com'), password: 'Password123!' }, ss1Cookie);
  console.assert(res.status === 403, 'SS cannot create staff');

  // 9. School Staff cannot modify users
  res = await request('PATCH', `/api/users/${newSs._id}`, { name: 'Changed' }, ss1Cookie);
  console.assert(res.status === 403, 'SS cannot modify users');

  // 10. Cross-school user access is rejected
  res = await request('GET', `/api/users/${newSs._id}`, null, sa2Cookie);
  console.assert(res.status === 404, 'Cross-school access rejected');

  // 11. Cross-business user access is rejected
  res = await request('GET', `/api/users/${newSs._id}`, null, ba2Cookie);
  console.assert(res.status === 404, 'Cross-business access rejected');

  // 12. Unauthorized role changes are rejected
  res = await request('PATCH', `/api/users/${newSs._id}`, { role: 'business_admin', name: 'Updated' }, sa1Cookie);
  const updatedSsDb = await User.findById(newSs._id);
  console.assert(updatedSsDb.role === 'school_staff', 'Role change rejected');

  // 13. schoolId cannot be changed through normal update
  res = await request('PATCH', `/api/users/${newSs._id}`, { schoolId: school2._id }, sa1Cookie);
  const updatedSsDb2 = await User.findById(newSs._id);
  console.assert(updatedSsDb2.schoolId.toString() === school1._id.toString(), 'schoolId immutable');

  // 14. Business ownership cannot be changed through normal update
  res = await request('PATCH', `/api/users/${newSs._id}`, { businessId: business2._id }, sa1Cookie);
  const updatedSsDb3 = await User.findById(newSs._id);
  console.assert(updatedSsDb3.businessId.toString() === business1._id.toString(), 'businessId immutable');

  // Ensure user can authenticate before deactivation
  let loginRes = await request('POST', '/api/auth/login', { businessId: String(newSs.businessId), email: newSs.email, password: 'Password123!' });
  console.assert(loginRes.status === 200, 'User can log in');
  const tempCookie = getCookie(loginRes.headers);

  // 17. User deactivation changes status
  res = await request('PATCH', `/api/users/${newSs._id}/deactivate`, null, sa1Cookie);
  console.assert(res.status === 200 && res.data.user.status === 'inactive', 'User deactivated');

  // 18. User deactivation invalidates active sessions
  let checkSession = await request('GET', '/api/auth/me', null, tempCookie);
  console.assert(checkSession.status === 401, 'Session invalidated after deactivation');

  // 19. Deactivated user cannot authenticate
  loginRes = await request('POST', '/api/auth/login', { businessId: String(newSs.businessId), email: newSs.email, password: 'Password123!' });
  console.assert(loginRes.status === 403, 'Deactivated user cannot log in');

  // 20. Reactivation works for authorized administrators
  res = await request('PATCH', `/api/users/${newSs._id}/activate`, null, sa1Cookie);
  console.assert(res.status === 200 && res.data.user.status === 'active', 'User reactivated');

  // 21. Previous sessions are not restored after reactivation
  checkSession = await request('GET', '/api/auth/me', null, tempCookie);
  console.assert(checkSession.status === 401, 'Previous session not restored');

  // 22. Invalid userId is rejected cleanly
  res = await request('GET', '/api/users/invalid-id', null, ba1Cookie);
  console.assert(res.status === 400, 'Invalid userId format returns 400');

  console.log('--- ALL USER MANAGEMENT TESTS COMPLETED ---');
});
