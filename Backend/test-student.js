require('dotenv').config();
const argon2 = require('argon2');
const Business = require('./src/models/Business');
const School = require('./src/models/School');
const User = require('./src/models/User');
const Student = require('./src/models/Student');
const Session = require('./src/models/Session');
const app = require('./src/app');
const { runSuite } = require('./test-utils/testDb');

runSuite('test-student', async ({ registry, tag, email, startServer }) => {
  const { baseUrl } = await startServer(app);

  // R4: edits must carry the record's current version (__v).
  const withVersion = async (Model, id, body) => ({ ...body, __v: (await Model.findById(id)).__v });

  // Every document is tracked; students created through the API are owned by the
  // tracked test schools and are resolved to exact ids at cleanup time.
  const business1 = registry.track(Business, await Business.create({ name: tag('Stu Business 1') }));
  const business2 = registry.track(Business, await Business.create({ name: tag('Stu Business 2') }));

  const school1 = registry.track(School, await School.create({ name: tag('Stu School 1'), businessId: business1._id, status: 'active' }));
  const school2 = registry.track(School, await School.create({ name: tag('Stu School 2'), businessId: business1._id, status: 'active' }));
  const school3 = registry.track(School, await School.create({ name: tag('Stu School 3'), businessId: business2._id, status: 'active' }));

  const password = 'Password123!';
  const passwordHash = await argon2.hash(password);

  const busAdmin1 = registry.track(User, await User.create({ businessId: business1._id, role: 'business_admin', name: 'BA 1', email: email('stu_busadmin', 'bus.com'), passwordHash }));
  const busAdmin2 = registry.track(User, await User.create({ businessId: business2._id, role: 'business_admin', name: 'BA 2', email: email('stu_busadmin2', 'bus.com'), passwordHash }));
  const schoolAdmin1 = registry.track(User, await User.create({ businessId: business1._id, schoolId: school1._id, role: 'school_admin', name: 'SA 1', email: email('stu_schooladmin1', 'school.com'), passwordHash }));
  const schoolStaff1 = registry.track(User, await User.create({ businessId: business1._id, schoolId: school1._id, role: 'school_staff', name: 'SS 1', email: email('stu_schoolstaff1', 'school.com'), passwordHash }));
  const schoolAdmin2 = registry.track(User, await User.create({ businessId: business1._id, schoolId: school2._id, role: 'school_admin', name: 'SA 2', email: email('stu_schooladmin2', 'school.com'), passwordHash }));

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

  console.log('--- RUNNING STUDENT MANAGEMENT TESTS ---');

  // 20. Unauthenticated requests return 401
  let res = await request('GET', '/api/students');
  console.assert(res.status === 401, 'Unauthenticated should return 401');

  const baseStudent = {
    firstName: 'TestStu',
    dateOfBirth: '2010-01-01',
    primaryContactName: 'Parent',
    primaryContactPhone: '1234567890',
    address: '123 St'
  };

  // 1. Business Admin can create a student in an authorized school
  res = await request('POST', '/api/students', { ...baseStudent, schoolId: school1._id, schoolStudentId: 'ID-BA-1', firstName: 'TestStu BA' }, ba1Cookie);
  console.assert(res.status === 201 && res.data.student.schoolStudentId === 'ID-BA-1', 'BA should create student');
  const stuBa = registry.track(Student, res.data.student);

  // 10. Student creation generates a valid Cardora Student ID.
  console.assert(stuBa.cardoraStudentId && stuBa.cardoraStudentId.startsWith('CSTU-'), 'Valid Cardora Student ID generated');

  // 11. Cardora Student ID cannot be client-controlled/overridden.
  res = await request('POST', '/api/students', { ...baseStudent, schoolId: school1._id, schoolStudentId: 'ID-BA-2', firstName: 'TestStu BA 2', cardoraStudentId: 'HACKED' }, ba1Cookie);
  console.assert(res.data.student.cardoraStudentId !== 'HACKED', 'Cardora Student ID cannot be client-controlled');

  // 2. School Admin can create a student in their own school
  res = await request('POST', '/api/students', { ...baseStudent, schoolStudentId: 'ID-SA-1', firstName: 'TestStu SA' }, sa1Cookie);
  console.assert(res.status === 201, 'SA should create student');
  const stuSa = registry.track(Student, res.data.student);

  // 3. School Staff can create a student in their own school
  res = await request('POST', '/api/students', { ...baseStudent, schoolStudentId: 'ID-SS-1', firstName: 'TestStu SS' }, ss1Cookie);
  console.assert(res.status === 201, 'SS should create student');

  // 12. Duplicate schoolStudentId within the same school is rejected
  res = await request('POST', '/api/students', { ...baseStudent, schoolStudentId: 'ID-SA-1' }, sa1Cookie);
  console.assert(res.status === 409, 'Duplicate schoolStudentId should be rejected');

  // 13. Same schoolStudentId in different schools is allowed
  res = await request('POST', '/api/students', { ...baseStudent, schoolStudentId: 'ID-SA-1' }, sa2Cookie);
  console.assert(res.status === 201, 'Same schoolStudentId in different school allowed');

  // 4. Business Admin can retrieve students within their business
  res = await request('GET', '/api/students', null, ba1Cookie);
  console.assert(res.data.students.length >= 3, 'BA should list students in business');

  // 5, 6. School Admin / Staff can retrieve students within their school
  res = await request('GET', '/api/students', null, sa1Cookie);
  const sa1StudentCount = res.data.students.length;
  res = await request('GET', '/api/students', null, ss1Cookie);
  console.assert(res.data.students.length === sa1StudentCount, 'SS and SA should see same students');

  // 7. Cross-school access is rejected
  // SA1 tries to fetch student in School 2
  const stuSa2 = (await request('POST', '/api/students', { ...baseStudent, schoolStudentId: 'ID-SA2', firstName: 'TestStu SA2' }, sa2Cookie)).data.student;
  registry.track(Student, stuSa2);
  res = await request('GET', `/api/students/${stuSa2._id}`, null, sa1Cookie);
  console.assert(res.status === 404, 'Cross-school fetch should return 404');

  // 8. Cross-business access is rejected
  res = await request('GET', `/api/students/${stuSa2._id}`, null, ba2Cookie);
  console.assert(res.status === 404, 'Cross-business fetch should return 404');

  // 9. School Admin/Staff cannot access another school's student by changing IDs.
  res = await request('PATCH', `/api/students/${stuSa2._id}`, await withVersion(Student, stuSa2._id, { firstName: 'Hacked' }), sa1Cookie);
  console.assert(res.status === 404, 'Cross-school update should return 404');

  // 14. Student update works for authorized users.
  res = await request('PATCH', `/api/students/${stuSa._id}`, await withVersion(Student, stuSa._id, { firstName: 'UpdatedStu' }), sa1Cookie);
  console.assert(res.status === 200 && res.data.student.firstName === 'UpdatedStu', 'SA should update own student');

  // 15. cardoraStudentId cannot be changed through normal update.
  res = await request('PATCH', `/api/students/${stuSa._id}`, await withVersion(Student, stuSa._id, { cardoraStudentId: 'HACKED_UPDATE', middleName: 'Kept' }), ba1Cookie);
  console.assert(res.status === 200 && res.data.student.cardoraStudentId !== 'HACKED_UPDATE' && (await Student.findById(stuSa._id)).cardoraStudentId !== 'HACKED_UPDATE', 'cardoraStudentId cannot be updated');

  // 16. Student deactivation works.
  res = await request('PATCH', `/api/students/${stuSa._id}/deactivate`, null, sa1Cookie);
  console.assert(res.status === 200 && res.data.student.status === 'inactive', 'Student should be deactivated');

  // 17. Student reactivation works for permitted roles.
  res = await request('PATCH', `/api/students/${stuSa._id}/activate`, null, ba1Cookie);
  console.assert(res.status === 200 && res.data.student.status === 'active', 'Student should be reactivated');

  // 19. Invalid studentId returns a clean validation error.
  res = await request('GET', '/api/students/invalid-format', null, ba1Cookie);
  console.assert(res.status === 400, 'Invalid studentId format returns 400');

  // 22. Search/filter behavior works.
  res = await request('GET', '/api/students?name=UpdatedStu', null, sa1Cookie);
  console.assert(res.data.students.length === 1 && res.data.students[0].firstName === 'UpdatedStu', 'Search by name works');

  console.log('--- RUNNING VALIDATION TESTS ---');
  // Primary contact name validation
  let valRes = await request('POST', '/api/students', { ...baseStudent, schoolId: school1._id, schoolStudentId: 'VAL-1', primaryContactName: 'Aditya Shukla' }, ba1Cookie);
  console.assert(valRes.status === 201, 'Valid name should be accepted');
  const valStu = registry.track(Student, valRes.data.student);

  valRes = await request('POST', '/api/students', { ...baseStudent, schoolId: school1._id, schoolStudentId: 'VAL-2', primaryContactName: 'Aditya123' }, ba1Cookie);
  console.assert(valRes.status === 400, 'Name with numbers should be rejected');

  // Update validation for name
  valRes = await request('PATCH', `/api/students/${valStu._id}`, await withVersion(Student, valStu._id, { primaryContactName: '456' }), ba1Cookie);
  console.assert(valRes.status === 400, 'Update with numeric name should be rejected');

  // Primary contact phone validation
  valRes = await request('POST', '/api/students', { ...baseStudent, schoolId: school1._id, schoolStudentId: 'VAL-3', primaryContactPhone: '9876543210' }, ba1Cookie);
  console.assert(valRes.status === 201, 'Valid 10 digit phone should be accepted');
  
  valRes = await request('POST', '/api/students', { ...baseStudent, schoolId: school1._id, schoolStudentId: 'VAL-4', primaryContactPhone: '123456789' }, ba1Cookie);
  console.assert(valRes.status === 400, '9 digit phone should be rejected');
  
  valRes = await request('POST', '/api/students', { ...baseStudent, schoolId: school1._id, schoolStudentId: 'VAL-5', primaryContactPhone: '12345678901' }, ba1Cookie);
  console.assert(valRes.status === 400, '11 digit phone should be rejected');

  valRes = await request('POST', '/api/students', { ...baseStudent, schoolId: school1._id, schoolStudentId: 'VAL-6', primaryContactPhone: 'abcdefghij' }, ba1Cookie);
  console.assert(valRes.status === 400, 'Letters in phone should be rejected');

  // DOB validation
  valRes = await request('POST', '/api/students', { ...baseStudent, schoolId: school1._id, schoolStudentId: 'VAL-7', dateOfBirth: '2020-02-30' }, ba1Cookie);
  console.assert(valRes.status === 400, 'Impossible calendar date should be rejected');

  valRes = await request('POST', '/api/students', { ...baseStudent, schoolId: school1._id, schoolStudentId: 'VAL-8', dateOfBirth: '2050-01-01' }, ba1Cookie);
  console.assert(valRes.status === 400, 'Future date should be rejected');

  valRes = await request('POST', '/api/students', { ...baseStudent, schoolId: school1._id, schoolStudentId: 'VAL-9', dateOfBirth: 'invalid-date' }, ba1Cookie);
  console.assert(valRes.status === 400, 'Malformed date should be rejected');

  console.log('--- ALL STUDENT MANAGEMENT TESTS COMPLETED ---');
});
