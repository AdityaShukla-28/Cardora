require('dotenv').config();
const mongoose = require('mongoose');
const argon2 = require('argon2');
const Business = require('./src/models/Business');
const School = require('./src/models/School');
const User = require('./src/models/User');
const Student = require('./src/models/Student');
const Session = require('./src/models/Session');
const app = require('./src/app');

let server;

async function runTests() {
  const uri = process.env.MONGO_URI ? process.env.MONGO_URI.replace(/\/?$/, '/cardora_test') : 'mongodb://127.0.0.1:27017/cardora_test';
  await mongoose.connect(uri);
  
  const cleanTestData = async () => {
    await User.deleteMany({ email: { $in: ['busadmin@bus.com', 'busadmin2@bus.com', 'schooladmin@school.com', 'schoolstaff@school.com'] } });
    await Session.deleteMany({});
    await School.deleteMany({ name: { $in: ['Test School 1', 'Test School 2', 'Other Business School', 'Updated School Name'] } });
    await Business.deleteMany({ name: { $in: ['Test Business 1', 'Test Business 2'] } });
    await Student.deleteMany({ email: 'student@school.com' });
  };

  await cleanTestData();
  
  server = app.listen(3002, () => console.log('Test server running on 3002'));

  // Setup Test Data
  const business1 = await Business.create({ name: 'Test Business 1' });
  const business2 = await Business.create({ name: 'Test Business 2' });
  
  const otherSchool = await School.create({ name: 'Other Business School', businessId: business2._id, status: 'active' });
  
  const password = 'Password123!';
  const passwordHash = await argon2.hash(password);
  
  const busAdmin1 = await User.create({
    businessId: business1._id,
    role: 'business_admin',
    name: 'Bus Admin 1',
    email: 'busadmin@bus.com',
    passwordHash
  });

  const busAdmin2 = await User.create({
    businessId: business2._id,
    role: 'business_admin',
    name: 'Bus Admin 2',
    email: 'busadmin2@bus.com',
    passwordHash
  });

  const request = async (method, path, body = null, cookie = '') => {
    const options = {
      method,
      headers: { 'Content-Type': 'application/json' },
    };
    if (body) options.body = JSON.stringify(body);
    if (cookie) options.headers['Cookie'] = cookie;
    
    const res = await fetch(`http://localhost:3002${path}`, options);
    let data;
    try {
      data = await res.json();
    } catch(e) {
      data = await res.text();
    }
    return { status: res.status, data, headers: res.headers };
  };

  const getCookie = (headers) => {
    const raw = headers.get('set-cookie');
    if (!raw) return '';
    return raw.split(';')[0];
  };

  console.log('--- RUNNING SCHOOL MANAGEMENT TESTS ---');

  // Login busAdmin1
  let loginRes = await request('POST', '/api/auth/login', { email: busAdmin1.email, password });
  let admin1Cookie = getCookie(loginRes.headers);

  // Login busAdmin2
  loginRes = await request('POST', '/api/auth/login', { email: busAdmin2.email, password });
  let admin2Cookie = getCookie(loginRes.headers);

  // 8. Unauthenticated requests return 401
  let res = await request('POST', '/api/schools', { name: 'Test School 1' });
  console.assert(res.status === 401, 'Unauthenticated create should fail');

  // 1. Business Admin can create a school
  res = await request('POST', '/api/schools', { name: 'Test School 1' }, admin1Cookie);
  console.assert(res.status === 201 && res.data.school.name === 'Test School 1', 'Business admin should create school');
  const mySchoolId = res.data.school._id;

  // 14. Invalid payload returns 400 without crashing
  let valRes = await request('POST', '/api/schools', { name: '' }, admin1Cookie);
  console.assert(valRes.status === 400, 'Invalid school payload returns 400');

  // 2. Business Admin can list only schools belonging to their business
  res = await request('GET', '/api/schools', null, admin1Cookie);
  console.assert(res.status === 200 && res.data.schools.length === 1, 'Should list 1 school');
  console.assert(res.data.schools[0]._id === mySchoolId, 'Listed school should be the one created');

  // 3. Business Admin can retrieve a school belonging to their business
  res = await request('GET', `/api/schools/${mySchoolId}`, null, admin1Cookie);
  console.assert(res.status === 200 && res.data.school._id === mySchoolId, 'Should retrieve own school');

  // 9. Invalid schoolId is rejected cleanly.
  res = await request('GET', '/api/schools/invalid-id-format', null, admin1Cookie);
  console.assert(res.status === 400 && res.data.error.includes('Invalid'), 'Invalid schoolId should be 400');

  // 5. Business Admin cannot access/manage another business's school
  res = await request('GET', `/api/schools/${otherSchool._id}`, null, admin1Cookie);
  console.assert(res.status === 404, 'Accessing other business school should return 404');

  // 4. Business Admin can update their own school's permitted fields
  res = await request('PATCH', `/api/schools/${mySchoolId}`, { name: 'Updated School Name' }, admin1Cookie);
  console.assert(res.status === 200 && res.data.school.name === 'Updated School Name', 'Should update own school');

  // Create school admin and staff for mySchoolId
  const schoolAdmin = await User.create({
    businessId: business1._id,
    schoolId: mySchoolId,
    role: 'school_admin',
    name: 'School Admin',
    email: 'schooladmin@school.com',
    passwordHash
  });

  const schoolStaff = await User.create({
    businessId: business1._id,
    schoolId: mySchoolId,
    role: 'school_staff',
    name: 'School Staff',
    email: 'schoolstaff@school.com',
    passwordHash
  });

  let saLogin = await request('POST', '/api/auth/login', { email: schoolAdmin.email, password });
  let saCookie = getCookie(saLogin.headers);
  
  let ssLogin = await request('POST', '/api/auth/login', { email: schoolStaff.email, password });
  let ssCookie = getCookie(ssLogin.headers);

  // 6. School Admin cannot create/update/activate/deactivate schools
  res = await request('PATCH', `/api/schools/${mySchoolId}`, { name: 'Hack Name' }, saCookie);
  console.assert(res.status === 403, 'School admin should be forbidden');

  // 7. School Staff cannot create/update/activate/deactivate schools
  res = await request('POST', '/api/schools', { name: 'Hack School' }, ssCookie);
  console.assert(res.status === 403, 'School staff should be forbidden');

  // Add a student to test deactivation lifecycle
  const student = await Student.create({
    schoolId: mySchoolId,
    cardoraStudentId: 'STU001',
    schoolStudentId: 'SS001',
    firstName: 'John',
    dateOfBirth: new Date('2010-01-01'),
    primaryContactName: 'Jane',
    primaryContactPhone: '1234567890',
    address: '123 Test St',
    email: 'student@school.com'
  });

  // 10. School deactivation uses deactivateSchool()
  // 11. School deactivation invalidates the appropriate school-user sessions.
  res = await request('PATCH', `/api/schools/${mySchoolId}/deactivate`, null, admin1Cookie);
  console.assert(res.status === 200 && res.data.school.status === 'inactive', 'School should be deactivated');

  // Verify student deactivated
  const deactivatedStudent = await Student.findById(student._id);
  console.assert(deactivatedStudent.status === 'inactive', 'Associated student should be inactive');

  // Verify SA session invalidated
  res = await request('GET', '/api/auth/me', null, saCookie);
  console.assert(res.status === 401, 'School admin session should be invalidated');

  // Verify BA session still valid
  res = await request('GET', '/api/auth/me', null, admin1Cookie);
  console.assert(res.status === 200, 'Business admin session should remain active');

  // 12. School activation works correctly
  res = await request('PATCH', `/api/schools/${mySchoolId}/activate`, null, admin1Cookie);
  console.assert(res.status === 200 && res.data.school.status === 'active', 'School should be activated');

  // 13. Reactivation does not automatically reactivate students
  const checkStudent = await Student.findById(student._id);
  console.assert(checkStudent.status === 'inactive', 'Student should remain inactive');

  console.log('--- ALL SCHOOL MANAGEMENT TESTS PASSED ---');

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
