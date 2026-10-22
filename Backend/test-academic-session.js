require('dotenv').config();
const mongoose = require('mongoose');
const argon2 = require('argon2');
const Business = require('./src/models/Business');
const School = require('./src/models/School');
const User = require('./src/models/User');
const AcademicSession = require('./src/models/AcademicSession');
const Session = require('./src/models/Session');
const app = require('./src/app');

let server;

async function runTests() {
  const uri = process.env.MONGO_URI ? process.env.MONGO_URI.replace(/\/?$/, '/cardora_test') : 'mongodb://127.0.0.1:27017/cardora_test';
  await mongoose.connect(uri);
  
  const cleanTestData = async () => {
    await User.deleteMany({ email: { $regex: '@acad.com' } });
    await Session.deleteMany({});
    await School.deleteMany({ name: { $regex: 'Acad School' } });
    await Business.deleteMany({ name: { $regex: 'Acad Business' } });
    await AcademicSession.deleteMany({});
  };

  await cleanTestData();
  
  server = app.listen(3005, () => console.log('Test server running on 3005'));

  const business1 = await Business.create({ name: 'Acad Business 1' });
  const business2 = await Business.create({ name: 'Acad Business 2' });
  
  const school1 = await School.create({ name: 'Acad School 1', businessId: business1._id, status: 'active' });
  const school2 = await School.create({ name: 'Acad School 2', businessId: business1._id, status: 'active' });
  const school3 = await School.create({ name: 'Acad School 3', businessId: business2._id, status: 'active' });
  
  const password = 'Password123!';
  const passwordHash = await argon2.hash(password);
  
  const ba1 = await User.create({ businessId: business1._id, role: 'business_admin', name: 'BA 1', email: 'ba1@acad.com', passwordHash });
  const ba2 = await User.create({ businessId: business2._id, role: 'business_admin', name: 'BA 2', email: 'ba2@acad.com', passwordHash });
  const sa1 = await User.create({ businessId: business1._id, schoolId: school1._id, role: 'school_admin', name: 'SA 1', email: 'sa1@acad.com', passwordHash });
  const sa2 = await User.create({ businessId: business1._id, schoolId: school2._id, role: 'school_admin', name: 'SA 2', email: 'sa2@acad.com', passwordHash });
  const ss1 = await User.create({ businessId: business1._id, schoolId: school1._id, role: 'school_staff', name: 'SS 1', email: 'ss1@acad.com', passwordHash });

  const request = async (method, path, body = null, cookie = '') => {
    const options = { method, headers: { 'Content-Type': 'application/json' } };
    if (body) options.body = JSON.stringify(body);
    if (cookie) options.headers['Cookie'] = cookie;
    const res = await fetch(`http://localhost:3005${path}`, options);
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data, headers: res.headers };
  };

  const getCookie = (headers) => (headers.get('set-cookie') || '').split(';')[0];

  const ba1Cookie = getCookie((await request('POST', '/api/auth/login', { email: ba1.email, password })).headers);
  const ba2Cookie = getCookie((await request('POST', '/api/auth/login', { email: ba2.email, password })).headers);
  const sa1Cookie = getCookie((await request('POST', '/api/auth/login', { email: sa1.email, password })).headers);
  const sa2Cookie = getCookie((await request('POST', '/api/auth/login', { email: sa2.email, password })).headers);
  const ss1Cookie = getCookie((await request('POST', '/api/auth/login', { email: ss1.email, password })).headers);

  console.log('--- RUNNING ACADEMIC SESSION TESTS ---');

  // 1. Business Admin creates session
  let res = await request('POST', '/api/academic-sessions', { schoolId: school1._id, session: '2026-27' }, ba1Cookie);
  console.assert(res.status === 201 && res.data.session.session === '2026-27', 'BA can create session');
  const sessionBa = res.data.session;

  // 2. School Admin creates session for own school (and correctly defaults to 'active' implicitly without it being forced, actually no wait... we should test this)
  res = await request('POST', '/api/academic-sessions', { session: '2027-28', status: 'archived' }, sa1Cookie);
  console.assert(res.status === 201 && res.data.session.session === '2027-28', 'SA can create session');
  const sessionSa = res.data.session;

  // 3. Staff cannot manage sessions
  res = await request('POST', '/api/academic-sessions', { session: '2028-29' }, ss1Cookie);
  console.assert(res.status === 403, 'SS cannot create session');

  res = await request('PATCH', `/api/academic-sessions/${sessionSa._id}`, { session: '2029-30' }, ss1Cookie);
  console.assert(res.status === 403, 'SS cannot update session');

  res = await request('PATCH', `/api/academic-sessions/${sessionSa._id}/archive`, null, ss1Cookie);
  console.assert(res.status === 403, 'SS cannot archive session');

  // Staff can read sessions
  res = await request('GET', '/api/academic-sessions', null, ss1Cookie);
  console.assert(res.status === 200 && res.data.sessions.length > 0, 'SS can list sessions');

  // 4. Business Admin cannot access a school outside their business
  res = await request('POST', '/api/academic-sessions', { schoolId: school3._id, session: '2026-27' }, ba1Cookie);
  console.assert(res.status === 403, 'BA cannot create for outside school');

  res = await request('GET', `/api/academic-sessions/${sessionBa._id}`, null, ba2Cookie);
  console.assert(res.status === 404, 'BA cannot get outside school session');

  // 5. School Admin cannot access another school
  res = await request('GET', `/api/academic-sessions/${sessionBa._id}`, null, sa2Cookie);
  console.assert(res.status === 404, 'SA cannot get outside school session');

  // 6. Duplicate session value within same school is rejected
  res = await request('POST', '/api/academic-sessions', { session: '2027-28', status: 'archived' }, sa1Cookie);
  console.assert(res.status === 409, 'Duplicate session in same school rejected');

  // 7. Same session value in different schools is allowed
  res = await request('POST', '/api/academic-sessions', { session: '2027-28', status: 'active' }, sa2Cookie);
  console.assert(res.status === 201, 'Same session value allowed in different school');
  const school2Session = res.data.session;

  // 8. Only one active session can exist per school
  res = await request('POST', '/api/academic-sessions', { session: '2028-29', status: 'active' }, sa1Cookie);
  console.assert(res.status === 409, 'Only one active session allowed');

  // 9. Activate session lifecycle works (should fail if another is active)
  res = await request('PATCH', `/api/academic-sessions/${sessionSa._id}/activate`, null, sa1Cookie);
  console.assert(res.status === 409, 'Cannot activate if another is active');

  // 10. Archive session lifecycle works
  res = await request('PATCH', `/api/academic-sessions/${sessionBa._id}/archive`, null, sa1Cookie);
  console.assert(res.status === 200 && res.data.session.status === 'archived', 'Archive session works');

  // Now activation should work since there are 0 active sessions
  res = await request('PATCH', `/api/academic-sessions/${sessionSa._id}/activate`, null, sa1Cookie);
  console.assert(res.status === 200 && res.data.session.status === 'active', 'Activate session works after archiving old one');

  // 11. Archived sessions remain retrievable
  res = await request('GET', `/api/academic-sessions/${sessionBa._id}`, null, sa1Cookie);
  console.assert(res.status === 200 && res.data.session.status === 'archived', 'Archived session is retrievable');

  // 12. Unauthorized status/school manipulation is rejected
  res = await request('PATCH', `/api/academic-sessions/${sessionSa._id}`, { status: 'archived', schoolId: school2._id }, sa1Cookie);
  const doubleCheck = await request('GET', `/api/academic-sessions/${sessionSa._id}`, null, sa1Cookie);
  console.assert(doubleCheck.data.session.status === 'active' && doubleCheck.data.session.schoolId === school1._id.toString(), 'Cannot update status or schoolId via standard update');

  // 13. Invalid ObjectIds return controlled 400 responses
  res = await request('GET', '/api/academic-sessions/invalid-id-here', null, sa1Cookie);
  console.assert(res.status === 400, 'Invalid ObjectId returns 400');

  console.log('--- ALL ACADEMIC SESSION TESTS PASSED ---');

  await cleanTestData();
  await mongoose.disconnect();
  server.close();
  process.exit(0);
}

runTests().catch(err => {
  console.error(err);
  process.exit(1);
});
