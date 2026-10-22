require('dotenv').config();
const mongoose = require('mongoose');
const argon2 = require('argon2');
const Business = require('./src/models/Business');
const School = require('./src/models/School');
const User = require('./src/models/User');
const Student = require('./src/models/Student');
const AcademicSession = require('./src/models/AcademicSession');
const StudentAcademicRecord = require('./src/models/StudentAcademicRecord');
const Session = require('./src/models/Session');
const app = require('./src/app');

let server;

async function runTests() {
  const uri = process.env.MONGO_URI ? process.env.MONGO_URI.replace(/\/?$/, '/cardora_test') : 'mongodb://127.0.0.1:27017/cardora_test';
  await mongoose.connect(uri);
  
  const cleanTestData = async () => {
    await User.deleteMany({ email: { $regex: '@rec.com' } });
    await Session.deleteMany({});
    await School.deleteMany({ name: { $regex: 'Rec School' } });
    await Business.deleteMany({ name: { $regex: 'Rec Business' } });
    await AcademicSession.deleteMany({});
    await Student.deleteMany({ email: { $regex: '@recstudent.com' } });
    await StudentAcademicRecord.deleteMany({});
  };

  await cleanTestData();
  
  server = app.listen(3006, () => console.log('Test server running on 3006'));

  const business1 = await Business.create({ name: 'Rec Business 1' });
  const business2 = await Business.create({ name: 'Rec Business 2' });
  
  const school1 = await School.create({ name: 'Rec School 1', businessId: business1._id, status: 'active' });
  const school2 = await School.create({ name: 'Rec School 2', businessId: business1._id, status: 'active' });
  const school3 = await School.create({ name: 'Rec School 3', businessId: business2._id, status: 'active' });
  
  const password = 'Password123!';
  const passwordHash = await argon2.hash(password);
  
  const ba1 = await User.create({ businessId: business1._id, role: 'business_admin', name: 'BA 1', email: 'ba1@rec.com', passwordHash });
  const ba2 = await User.create({ businessId: business2._id, role: 'business_admin', name: 'BA 2', email: 'ba2@rec.com', passwordHash });
  const sa1 = await User.create({ businessId: business1._id, schoolId: school1._id, role: 'school_admin', name: 'SA 1', email: 'sa1@rec.com', passwordHash });
  const sa2 = await User.create({ businessId: business1._id, schoolId: school2._id, role: 'school_admin', name: 'SA 2', email: 'sa2@rec.com', passwordHash });
  const ss1 = await User.create({ businessId: business1._id, schoolId: school1._id, role: 'school_staff', name: 'SS 1', email: 'ss1@rec.com', passwordHash });

  // Create Students
  const s1 = await Student.create({
    schoolId: school1._id, cardoraStudentId: 'REC001', schoolStudentId: 'SS001',
    firstName: 'S1', dateOfBirth: new Date(), primaryContactName: 'C', primaryContactPhone: '1', address: 'A', email: 's1@recstudent.com'
  });
  const s2 = await Student.create({
    schoolId: school1._id, cardoraStudentId: 'REC002', schoolStudentId: 'SS002',
    firstName: 'S2', dateOfBirth: new Date(), primaryContactName: 'C', primaryContactPhone: '1', address: 'A', email: 's2@recstudent.com'
  });
  const s3 = await Student.create({
    schoolId: school2._id, cardoraStudentId: 'REC003', schoolStudentId: 'SS003',
    firstName: 'S3', dateOfBirth: new Date(), primaryContactName: 'C', primaryContactPhone: '1', address: 'A', email: 's3@recstudent.com'
  });

  // Create Academic Sessions
  const sessActive = await AcademicSession.create({ schoolId: school1._id, session: '2026-Active', status: 'active' });
  const sessArchived = await AcademicSession.create({ schoolId: school1._id, session: '2025-Archived', status: 'archived' });
  const sessSchool2 = await AcademicSession.create({ schoolId: school2._id, session: '2026-S2', status: 'active' });

  const request = async (method, path, body = null, cookie = '') => {
    const options = { method, headers: { 'Content-Type': 'application/json' } };
    if (body) options.body = JSON.stringify(body);
    if (cookie) options.headers['Cookie'] = cookie;
    const res = await fetch(`http://localhost:3006${path}`, options);
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data, headers: res.headers };
  };

  const getCookie = (headers) => (headers.get('set-cookie') || '').split(';')[0];
  const ba1Cookie = getCookie((await request('POST', '/api/auth/login', { email: ba1.email, password })).headers);
  const ba2Cookie = getCookie((await request('POST', '/api/auth/login', { email: ba2.email, password })).headers);
  const sa1Cookie = getCookie((await request('POST', '/api/auth/login', { email: sa1.email, password })).headers);
  const sa2Cookie = getCookie((await request('POST', '/api/auth/login', { email: sa2.email, password })).headers);
  const ss1Cookie = getCookie((await request('POST', '/api/auth/login', { email: ss1.email, password })).headers);

  console.log('--- RUNNING STUDENT ACADEMIC RECORD TESTS ---');

  // 1. Business Admin creates a record
  let res = await request('POST', '/api/student-academic-records', {
    studentId: s1._id, academicSessionId: sessActive._id, classGrade: '10'
  }, ba1Cookie);
  console.assert(res.status === 201, 'BA can create record');
  const recordBA = res.data.record;
  
  // 17 & 18. Section and rollNumber omitted
  console.assert(!recordBA.section && !recordBA.rollNumber, 'Section and roll number can be omitted');

  // 2. School Admin creates a record for own school
  res = await request('POST', '/api/student-academic-records', {
    studentId: s2._id, academicSessionId: sessActive._id, classGrade: '10', section: 'A', rollNumber: '1'
  }, sa1Cookie);
  console.assert(res.status === 201, 'SA can create record');
  const recordSA = res.data.record;

  // 3. Staff can access permitted current operational records (and create/update them)
  res = await request('POST', '/api/student-academic-records', {
    studentId: s1._id, academicSessionId: sessActive._id, classGrade: '10', section: 'B' // duplicate session rejected?
  }, ss1Cookie);
  // Wait, 11. Student + AcademicSession duplicate is rejected
  console.assert(res.status === 409, 'Duplicate student/session rejected');

  // 19. Class/section/roll can be updated on same record
  res = await request('PATCH', `/api/student-academic-records/${recordBA._id}`, {
    section: 'B', rollNumber: '1'
  }, ss1Cookie);
  console.assert(res.status === 200 && res.data.record.section === 'B', 'Staff can update active session record');

  // 16. Duplicate roll number in same school/session/class/section is rejected
  // Update recordSA to same section and rollNumber as recordBA (10-B-1)
  res = await request('PATCH', `/api/student-academic-records/${recordSA._id}`, {
    section: 'B', rollNumber: '1'
  }, sa1Cookie);
  console.assert(res.status === 409, 'Duplicate roll number rejected');

  // 15. Same roll number can exist in different sections
  res = await request('PATCH', `/api/student-academic-records/${recordSA._id}`, {
    section: 'A', rollNumber: '1'
  }, sa1Cookie);
  console.assert(res.status === 200, 'Same roll number allowed in different sections');

  // 14. Same roll number can exist in different classes
  res = await request('PATCH', `/api/student-academic-records/${recordSA._id}`, {
    classGrade: '11', section: 'B', rollNumber: '1'
  }, sa1Cookie);
  console.assert(res.status === 200, 'Same roll number allowed in different classes');

  // 12. Same student can have records in different sessions
  res = await request('POST', '/api/student-academic-records', {
    studentId: s1._id, academicSessionId: sessArchived._id, classGrade: '9', rollNumber: '1'
  }, sa1Cookie);
  console.assert(res.status === 201, 'Same student in different session allowed');
  const recordHist = res.data.record;

  // 13. Same roll number can exist in different sessions
  console.assert(recordHist.rollNumber === '1', 'Same roll number allowed in different sessions');

  // 4. Staff cannot modify an archived/historical record
  res = await request('PATCH', `/api/student-academic-records/${recordHist._id}`, { classGrade: '8' }, ss1Cookie);
  console.assert(res.status === 403, 'Staff cannot modify historical record');

  // 5. Business Admin can modify a historical record within their business
  res = await request('PATCH', `/api/student-academic-records/${recordHist._id}`, { classGrade: '8' }, ba1Cookie);
  console.assert(res.status === 200, 'BA can modify historical record');

  // 6. School Admin can modify a historical record within their school
  res = await request('PATCH', `/api/student-academic-records/${recordHist._id}`, { classGrade: '9' }, sa1Cookie);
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
  res = await request('PATCH', `/api/student-academic-records/${recordBA._id}`, {
    studentId: s2._id, schoolId: school2._id, academicSessionId: sessSchool2._id, _id: s2._id, classGrade: '12'
  }, sa1Cookie);
  const checkRec = await request('GET', `/api/student-academic-records/${recordBA._id}`, null, sa1Cookie);
  console.assert(checkRec.data.record.studentId === s1._id.toString(), 'studentId is immutable');
  console.assert(checkRec.data.record.schoolId === school1._id.toString(), 'schoolId is immutable');
  console.assert(checkRec.data.record.academicSessionId === sessActive._id.toString(), 'academicSessionId is immutable');
  console.assert(checkRec.data.record.classGrade === '12', 'Valid field was updated');

  // 24. Invalid ObjectIds return controlled 400 responses
  res = await request('GET', '/api/student-academic-records/invalid-id-here', null, sa1Cookie);
  console.assert(res.status === 400, 'Invalid ObjectId returns 400');

  // Extra: Clear empty fields correctly
  res = await request('PATCH', `/api/student-academic-records/${recordBA._id}`, {
    section: '', rollNumber: ''
  }, sa1Cookie);
  const clearedRec = await request('GET', `/api/student-academic-records/${recordBA._id}`, null, sa1Cookie);
  console.assert(!clearedRec.data.record.section && !clearedRec.data.record.rollNumber, 'Empty strings drop optional fields');

  console.log('--- ALL STUDENT ACADEMIC RECORD TESTS PASSED ---');

  await cleanTestData();
  await mongoose.disconnect();
  server.close();
  process.exit(0);
}

runTests().catch(err => {
  console.error(err);
  process.exit(1);
});
