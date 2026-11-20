require('dotenv').config();
const argon2 = require('argon2');
const Business = require('./src/models/Business');
const School = require('./src/models/School');
const User = require('./src/models/User');
const Student = require('./src/models/Student');
const Session = require('./src/models/Session');
const app = require('./src/app');
const { runSuite } = require('./test-utils/testDb');

runSuite('test-school', async ({ registry, tag, email, runId, startServer }) => {
  const { baseUrl } = await startServer(app);

  // Setup Test Data (every document is tracked for scoped cleanup)
  const business1 = registry.track(Business, await Business.create({ name: tag('Test Business 1') }));
  const business2 = registry.track(Business, await Business.create({ name: tag('Test Business 2') }));

  const otherSchool = registry.track(School, await School.create({ name: tag('Other Business School'), businessId: business2._id, status: 'active' }));

  const password = 'Password123!';
  const passwordHash = await argon2.hash(password);

  const busAdmin1 = registry.track(User, await User.create({
    businessId: business1._id,
    role: 'business_admin',
    name: 'Bus Admin 1',
    email: email('busadmin', 'bus.com'),
    passwordHash
  }));

  const busAdmin2 = registry.track(User, await User.create({
    businessId: business2._id,
    role: 'business_admin',
    name: 'Bus Admin 2',
    email: email('busadmin2', 'bus.com'),
    passwordHash
  }));

  const request = async (method, path, body = null, cookie = '') => {
    const options = {
      method,
      headers: { 'Content-Type': 'application/json' },
    };
    if (body) options.body = JSON.stringify(body);
    if (cookie) options.headers['Cookie'] = cookie;
    
    const res = await fetch(`${baseUrl}${path}`, options);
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
  let loginRes = await request('POST', '/api/auth/login', { businessId: String(busAdmin1.businessId), email: busAdmin1.email, password });
  let admin1Cookie = getCookie(loginRes.headers);

  // Login busAdmin2
  loginRes = await request('POST', '/api/auth/login', { businessId: String(busAdmin2.businessId), email: busAdmin2.email, password });
  let admin2Cookie = getCookie(loginRes.headers);

  // 8. Unauthenticated requests return 401
  const schoolName = tag('Test School 1');
  let res = await request('POST', '/api/schools', { name: schoolName });
  console.assert(res.status === 401, 'Unauthenticated create should fail');

  // 1. Business Admin can create a school
  res = await request('POST', '/api/schools', { name: schoolName }, admin1Cookie);
  console.assert(res.status === 201 && res.data.school.name === schoolName, 'Business admin should create school');
  const mySchoolId = res.data.school._id;
  registry.track(School, mySchoolId);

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
  const updatedName = tag('Updated School Name');
  res = await request('PATCH', `/api/schools/${mySchoolId}`, { name: updatedName }, admin1Cookie);
  console.assert(res.status === 200 && res.data.school.name === updatedName, 'Should update own school');

  // Create school admin and staff for mySchoolId
  const schoolAdmin = registry.track(User, await User.create({
    businessId: business1._id,
    schoolId: mySchoolId,
    role: 'school_admin',
    name: 'School Admin',
    email: email('schooladmin', 'school.com'),
    passwordHash
  }));

  const schoolStaff = registry.track(User, await User.create({
    businessId: business1._id,
    schoolId: mySchoolId,
    role: 'school_staff',
    name: 'School Staff',
    email: email('schoolstaff', 'school.com'),
    passwordHash
  }));

  let saLogin = await request('POST', '/api/auth/login', { businessId: String(schoolAdmin.businessId), email: schoolAdmin.email, password });
  let saCookie = getCookie(saLogin.headers);
  
  let ssLogin = await request('POST', '/api/auth/login', { businessId: String(schoolStaff.businessId), email: schoolStaff.email, password });
  let ssCookie = getCookie(ssLogin.headers);

  // 6. School Admin cannot create/update/activate/deactivate schools
  res = await request('PATCH', `/api/schools/${mySchoolId}`, { name: 'Hack Name' }, saCookie);
  console.assert(res.status === 403, 'School admin should be forbidden');

  // 7. School Staff cannot create/update/activate/deactivate schools
  res = await request('POST', '/api/schools', { name: tag('Hack School') }, ssCookie);
  console.assert(res.status === 403, 'School staff should be forbidden');

  // Add a student to test deactivation lifecycle
  const student = registry.track(Student, await Student.create({
    schoolId: mySchoolId,
    cardoraStudentId: `STU001-${runId}`,
    schoolStudentId: 'SS001',
    firstName: 'John',
    dateOfBirth: new Date('2010-01-01'),
    primaryContactName: 'Jane',
    primaryContactPhone: '1234567890',
    address: '123 Test St',
    email: email('student', 'school.com')
  }));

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

  console.log('--- ALL SCHOOL MANAGEMENT TESTS COMPLETED ---');
});
