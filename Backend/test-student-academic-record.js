require('dotenv').config();
const argon2 = require('argon2');
const Business = require('./src/models/Business');
const School = require('./src/models/School');
const User = require('./src/models/User');
const Student = require('./src/models/Student');
const AcademicSession = require('./src/models/AcademicSession');
const StudentAcademicRecord = require('./src/models/StudentAcademicRecord');
const Session = require('./src/models/Session');
const app = require('./src/app');
const { runSuite } = require('./test-utils/testDb');

runSuite('test-student-academic-record', async ({ registry, tag, email, runId, startServer }) => {
  const { baseUrl } = await startServer(app);

  // R4: edits must carry the record's current version (__v).
  const withVersion = async (Model, id, body) => ({ ...body, __v: (await Model.findById(id)).__v });

  // Every document is tracked; records created through the API are owned by the
  // tracked test schools/students and are resolved to exact ids at cleanup time.
  const business1 = registry.track(Business, await Business.create({ name: tag('Rec Business 1') }));
  const business2 = registry.track(Business, await Business.create({ name: tag('Rec Business 2') }));

  const school1 = registry.track(School, await School.create({ name: tag('Rec School 1'), businessId: business1._id, status: 'active' }));
  const school2 = registry.track(School, await School.create({ name: tag('Rec School 2'), businessId: business1._id, status: 'active' }));
  const school3 = registry.track(School, await School.create({ name: tag('Rec School 3'), businessId: business2._id, status: 'active' }));

  const password = 'Password123!';
  const passwordHash = await argon2.hash(password);

  const ba1 = registry.track(User, await User.create({ businessId: business1._id, role: 'business_admin', name: 'BA 1', email: email('ba1', 'rec.com'), passwordHash }));
  const ba2 = registry.track(User, await User.create({ businessId: business2._id, role: 'business_admin', name: 'BA 2', email: email('ba2', 'rec.com'), passwordHash }));
  const sa1 = registry.track(User, await User.create({ businessId: business1._id, schoolId: school1._id, role: 'school_admin', name: 'SA 1', email: email('sa1', 'rec.com'), passwordHash }));
  const sa2 = registry.track(User, await User.create({ businessId: business1._id, schoolId: school2._id, role: 'school_admin', name: 'SA 2', email: email('sa2', 'rec.com'), passwordHash }));
  const ss1 = registry.track(User, await User.create({ businessId: business1._id, schoolId: school1._id, role: 'school_staff', name: 'SS 1', email: email('ss1', 'rec.com'), passwordHash }));

  // Create Students (cardoraStudentId is globally unique, so it carries the run id)
  const s1 = registry.track(Student, await Student.create({
    schoolId: school1._id, cardoraStudentId: `REC001-${runId}`, schoolStudentId: 'SS001',
    firstName: 'S1', dateOfBirth: new Date(), primaryContactName: 'C', primaryContactPhone: '1', address: 'A', email: email('s1', 'recstudent.com')
  }));
  const s2 = registry.track(Student, await Student.create({
    schoolId: school1._id, cardoraStudentId: `REC002-${runId}`, schoolStudentId: 'SS002',
    firstName: 'S2', dateOfBirth: new Date(), primaryContactName: 'C', primaryContactPhone: '1', address: 'A', email: email('s2', 'recstudent.com')
  }));
  const s3 = registry.track(Student, await Student.create({
    schoolId: school2._id, cardoraStudentId: `REC003-${runId}`, schoolStudentId: 'SS003',
    firstName: 'S3', dateOfBirth: new Date(), primaryContactName: 'C', primaryContactPhone: '1', address: 'A', email: email('s3', 'recstudent.com')
  }));

  // Create Academic Sessions
  const sessActive = registry.track(AcademicSession, await AcademicSession.create({ schoolId: school1._id, session: '2026-Active', status: 'active' }));
  const sessArchived = registry.track(AcademicSession, await AcademicSession.create({ schoolId: school1._id, session: '2025-Archived', status: 'archived' }));
  const sessSchool2 = registry.track(AcademicSession, await AcademicSession.create({ schoolId: school2._id, session: '2026-S2', status: 'active' }));

  const request = async (method, path, body = null, cookie = '') => {
    const options = { method, headers: { 'Content-Type': 'application/json' } };
    if (body) options.body = JSON.stringify(body);
    if (cookie) options.headers['Cookie'] = cookie;
    const res = await fetch(`${baseUrl}${path}`, options);
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data, headers: res.headers };
  };

  const getCookie = (headers) => (headers.get('set-cookie') || '').split(';')[0];
  const ba1Cookie = getCookie((await request('POST', '/api/auth/login', { businessId: String(ba1.businessId), email: ba1.email, password })).headers);
  const ba2Cookie = getCookie((await request('POST', '/api/auth/login', { businessId: String(ba2.businessId), email: ba2.email, password })).headers);
  const sa1Cookie = getCookie((await request('POST', '/api/auth/login', { businessId: String(sa1.businessId), email: sa1.email, password })).headers);
  const sa2Cookie = getCookie((await request('POST', '/api/auth/login', { businessId: String(sa2.businessId), email: sa2.email, password })).headers);
  const ss1Cookie = getCookie((await request('POST', '/api/auth/login', { businessId: String(ss1.businessId), email: ss1.email, password })).headers);

  console.log('--- RUNNING STUDENT ACADEMIC RECORD TESTS ---');

  // 1. Business Admin creates a record
  let res = await request('POST', '/api/student-academic-records', {
    studentId: s1._id, academicSessionId: sessActive._id, classGrade: '10'
  }, ba1Cookie);
  console.assert(res.status === 201, 'BA can create record');
  const recordBA = registry.track(StudentAcademicRecord, res.data.record);
  
  // 17 & 18. Section and rollNumber omitted
  console.assert(!recordBA.section && !recordBA.rollNumber, 'Section and roll number can be omitted');

  // 2. School Admin creates a record for own school
  res = await request('POST', '/api/student-academic-records', {
    studentId: s2._id, academicSessionId: sessActive._id, classGrade: '10', section: 'A', rollNumber: '1'
  }, sa1Cookie);
  console.assert(res.status === 201, 'SA can create record');
  const recordSA = registry.track(StudentAcademicRecord, res.data.record);

  // 3. Staff can access permitted current operational records (and create/update them)
  res = await request('POST', '/api/student-academic-records', {
    studentId: s1._id, academicSessionId: sessActive._id, classGrade: '10', section: 'B' // duplicate session rejected?
  }, ss1Cookie);
  // Wait, 11. Student + AcademicSession duplicate is rejected
  console.assert(res.status === 409, 'Duplicate student/session rejected');

  // 19. Class/section/roll can be updated on same record
  res = await request('PATCH', `/api/student-academic-records/${recordBA._id}`, await withVersion(StudentAcademicRecord, recordBA._id, {
    section: 'B', rollNumber: '1'
  }), ss1Cookie);
  console.assert(res.status === 200 && res.data.record.section === 'B', 'Staff can update active session record');

  // 16. Duplicate roll number in same school/session/class/section is rejected
  // Update recordSA to same section and rollNumber as recordBA (10-B-1)
  res = await request('PATCH', `/api/student-academic-records/${recordSA._id}`, await withVersion(StudentAcademicRecord, recordSA._id, {
    section: 'B', rollNumber: '1'
  }), sa1Cookie);
  console.assert(res.status === 409, 'Duplicate roll number rejected');

  // 15. Same roll number can exist in different sections
  res = await request('PATCH', `/api/student-academic-records/${recordSA._id}`, await withVersion(StudentAcademicRecord, recordSA._id, {
    section: 'A', rollNumber: '1'
  }), sa1Cookie);
  console.assert(res.status === 200, 'Same roll number allowed in different sections');

  // 14. Same roll number can exist in different classes
  res = await request('PATCH', `/api/student-academic-records/${recordSA._id}`, await withVersion(StudentAcademicRecord, recordSA._id, {
    classGrade: '11', section: 'B', rollNumber: '1'
  }), sa1Cookie);
  console.assert(res.status === 200, 'Same roll number allowed in different classes');

  // 12. Same student can have records in different sessions
  res = await request('POST', '/api/student-academic-records', {
    studentId: s1._id, academicSessionId: sessArchived._id, classGrade: '9', rollNumber: '1'
  }, sa1Cookie);
  console.assert(res.status === 201, 'Same student in different session allowed');
  const recordHist = registry.track(StudentAcademicRecord, res.data.record);

  // 13. Same roll number can exist in different sessions
  console.assert(recordHist.rollNumber === '1', 'Same roll number allowed in different sessions');

  // 4. Staff cannot modify an archived/historical record
  res = await request('PATCH', `/api/student-academic-records/${recordHist._id}`, await withVersion(StudentAcademicRecord, recordHist._id, { classGrade: '8' }), ss1Cookie);
  console.assert(res.status === 403, 'Staff cannot modify historical record');

  // 5. Business Admin can modify a historical record within their business
  res = await request('PATCH', `/api/student-academic-records/${recordHist._id}`, await withVersion(StudentAcademicRecord, recordHist._id, { classGrade: '8' }), ba1Cookie);
  console.assert(res.status === 200, 'BA can modify historical record');

  // 6. School Admin can modify a historical record within their school
  res = await request('PATCH', `/api/student-academic-records/${recordHist._id}`, await withVersion(StudentAcademicRecord, recordHist._id, { classGrade: '9' }), sa1Cookie);
  console.assert(res.status === 200, 'SA can modify historical record');

  // 7. Cross-school access is rejected
  res = await request('GET', `/api/student-academic-records/${recordBA._id}`, null, sa2Cookie);
  console.assert(res.status === 404, 'SA cannot access other school record');

  // 8. Cross-business access is rejected
  res = await request('GET', `/api/student-academic-records/${recordBA._id}`, null, ba2Cookie);
  console.assert(res.status === 404, 'BA cannot access other business record');

  // 9. Student must belong to the target school
  res = await request('POST', '/api/student-academic-records', {
    studentId: s3._id, academicSessionId: sessActive._id, classGrade: '10'
  }, ba1Cookie);
  console.assert(res.status === 404, 'Student must belong to the session school');

  // 10. AcademicSession must belong to the target school
  res = await request('POST', '/api/student-academic-records', {
    studentId: s1._id, academicSessionId: sessSchool2._id, classGrade: '10'
  }, ba1Cookie);
  console.assert(res.status === 404, 'Session must belong to student school');

  // 20-23. PATCH cannot change studentId, schoolId, academicSessionId, _id
  res = await request('PATCH', `/api/student-academic-records/${recordBA._id}`, await withVersion(StudentAcademicRecord, recordBA._id, {
    studentId: s2._id, schoolId: school2._id, academicSessionId: sessSchool2._id, _id: s2._id, classGrade: '12'
  }), sa1Cookie);
  const checkRec = await request('GET', `/api/student-academic-records/${recordBA._id}`, null, sa1Cookie);
  console.assert(checkRec.data.record.studentId === s1._id.toString(), 'studentId is immutable');
  console.assert(checkRec.data.record.schoolId === school1._id.toString(), 'schoolId is immutable');
  console.assert(checkRec.data.record.academicSessionId === sessActive._id.toString(), 'academicSessionId is immutable');
  console.assert(checkRec.data.record.classGrade === '12', 'Valid field was updated');

  // 24. Invalid ObjectIds return controlled 400 responses
  res = await request('GET', '/api/student-academic-records/invalid-id-here', null, sa1Cookie);
  console.assert(res.status === 400, 'Invalid ObjectId returns 400');

  // Extra: Clear empty fields correctly
  res = await request('PATCH', `/api/student-academic-records/${recordBA._id}`, await withVersion(StudentAcademicRecord, recordBA._id, {
    section: '', rollNumber: ''
  }), sa1Cookie);
  const clearedRec = await request('GET', `/api/student-academic-records/${recordBA._id}`, null, sa1Cookie);
  console.assert(!clearedRec.data.record.section && !clearedRec.data.record.rollNumber, 'Empty strings drop optional fields');

  console.log('--- ALL STUDENT ACADEMIC RECORD TESTS COMPLETED ---');
});
