/**
 * R4 — optimistic concurrency for Student and StudentAcademicRecord.
 */
require('dotenv').config({ quiet: true });
const Business = require('./src/models/Business');
const School = require('./src/models/School');
const User = require('./src/models/User');
const Session = require('./src/models/Session');
const Student = require('./src/models/Student');
const AcademicSession = require('./src/models/AcademicSession');
const StudentAcademicRecord = require('./src/models/StudentAcademicRecord');
const app = require('./src/app');
const { generateSessionToken, hashSessionToken, SESSION_COOKIE_NAME } = require('./src/services/session.service');
const { runSuite } = require('./test-utils/testDb');

runSuite('test-concurrency', async ({ registry, tag, email, startServer }) => {
  const { baseUrl } = await startServer(app);

  const request = async (method, path, body = null, cookie = '') => {
    const options = { method, headers: { 'Content-Type': 'application/json' } };
    if (body) options.body = JSON.stringify(body);
    if (cookie) options.headers.Cookie = cookie;
    const res = await fetch(`${baseUrl}${path}`, options);
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data };
  };
  // Direct sessions (DEVELOPMENT_RULES §3.4): the raw token only lives in memory.
  const cookieFor = async (user) => {
    const token = generateSessionToken();
    const now = new Date();
    await Session.create({ userId: user._id, tokenHash: hashSessionToken(token), createdAt: now, lastActivityAt: now, expiresAt: new Date(now.getTime() + 3600000) });
    return `${SESSION_COOKIE_NAME}=${token}`;
  };
  const snapshot = async (Model, id) => JSON.stringify(await Model.findById(id).lean());

  const biz = registry.track(Business, await Business.create({ name: tag('CC Biz') }));
  const school1 = registry.track(School, await School.create({ name: tag('CC School 1'), businessId: biz._id }));
  const school2 = registry.track(School, await School.create({ name: tag('CC School 2'), businessId: biz._id }));
  const school3 = registry.track(School, await School.create({ name: tag('CC School 3'), businessId: biz._id }));
  const mkUser = async (role, schoolId, local) => registry.track(User, await User.create({
    businessId: biz._id, schoolId, role, name: local, email: email(local), passwordHash: 'x'
  }));
  const ba = await mkUser('business_admin', null, 'cc_ba');
  const sa1 = await mkUser('school_admin', school1._id, 'cc_sa1');
  const ss1 = await mkUser('school_staff', school1._id, 'cc_ss1');
  const sa2 = await mkUser('school_admin', school2._id, 'cc_sa2');
  const cBa = await cookieFor(ba);
  const cSa1 = await cookieFor(sa1);
  const cSs1 = await cookieFor(ss1);
  const cSa2 = await cookieFor(sa2);

  const baseStudent = {
    firstName: 'Conc', lastName: 'Urrent', dateOfBirth: new Date('2012-01-01'), primaryContactName: 'Parent',
    primaryContactPhone: '9876543210', address: 'Somewhere'
  };
  let seq = 0;
  const mkStudent = async (schoolId) => registry.track(Student, await Student.create({
    ...baseStudent, schoolId, schoolStudentId: tag(`CC-${seq += 1}`), cardoraStudentId: tag(`CCSTU-${seq}`)
  }));

  // ------------------------------------------------------------------ Student edits
  console.log('--- R4: Student version contract ---');
  const s1 = await mkStudent(school1._id);
  const v0 = (await Student.findById(s1._id)).__v;
  const before = await snapshot(Student, s1._id);

  let res = await request('PATCH', `/api/students/${s1._id}`, { firstName: 'NoVersion' }, cSa1);
  console.assert(res.status === 400 && res.data.code === 'VERSION_REQUIRED', 'Missing version is rejected (400 VERSION_REQUIRED)');
  for (const bad of ['0', -1, 1.5, 'x', true]) {
    res = await request('PATCH', `/api/students/${s1._id}`, { firstName: 'BadVersion', __v: bad }, cSa1);
    console.assert(res.status === 400 && res.data.code === 'INVALID_VERSION', `Invalid version ${JSON.stringify(bad)} is rejected (400 INVALID_VERSION)`);
  }
  console.assert(await snapshot(Student, s1._id) === before, 'Rejected version inputs change nothing');

  res = await request('PATCH', `/api/students/${s1._id}`, { firstName: 'Fresh', __v: v0 }, cSa1);
  console.assert(res.status === 200 && res.data.student.firstName === 'Fresh' && res.data.student.__v === v0 + 1, 'Current version succeeds and increments __v by exactly 1');

  const beforeStale = await snapshot(Student, s1._id);
  res = await request('PATCH', `/api/students/${s1._id}`, { firstName: 'Stale', lastName: 'Write', address: 'Elsewhere', __v: v0 }, cSa1);
  console.assert(res.status === 409 && res.data.code === 'STALE_VERSION' && res.data.details.currentVersion === v0 + 1, 'Stale version is rejected (409 STALE_VERSION with current version)');
  console.assert(await snapshot(Student, s1._id) === beforeStale, 'Stale multi-field update writes nothing (no partial write)');

  res = await request('PATCH', `/api/students/${s1._id}`, { primaryContactPhone: '123', __v: v0 + 1 }, cSa1);
  console.assert(res.status === 400 && (await Student.findById(s1._id)).__v === v0 + 1, 'Validation failure with a current version does not change __v');

  console.log('--- R4: tenant scope is preserved ---');
  res = await request('PATCH', `/api/students/${s1._id}`, { firstName: 'Cross', __v: v0 + 1 }, cSa2);
  console.assert(res.status === 404, 'Foreign-school edit with the correct version returns 404');
  res = await request('PATCH', `/api/students/${s1._id}`, { firstName: 'Cross', __v: 0 }, cSa2);
  console.assert(res.status === 404, 'Foreign-school edit with a stale version returns 404 (no existence leak via 409)');
  res = await request('PATCH', `/api/students/${s1._id}/deactivate`, null, cSa2);
  console.assert(res.status === 404 && (await Student.findById(s1._id)).status === 'active', 'Foreign-school status change returns 404 and changes nothing');

  // ------------------------------------------------------------------ simultaneous edits
  console.log('--- R4: simultaneous edits ---');
  let raceOk = true;
  for (let round = 0; round < 10; round += 1) {
    const doc = await Student.findById(s1._id);
    const writers = [cSa1, cSs1, cBa, cSa1, cSs1];
    const results = await Promise.all(writers.map((c, i) => request('PATCH', `/api/students/${s1._id}`, { firstName: `Writer${round}x${i}`, __v: doc.__v }, c)));
    const winners = results.map((r, i) => (r.status === 200 ? i : -1)).filter((i) => i >= 0);
    const losersOk = results.every((r) => r.status === 200 || (r.status === 409 && r.data.code === 'STALE_VERSION'));
    const after = await Student.findById(s1._id);
    if (!(winners.length === 1 && losersOk && after.__v === doc.__v + 1 && after.firstName === `Writer${round}x${winners[0]}`)) raceOk = false;
  }
  console.assert(raceOk, '5 simultaneous same-version edits: exactly one wins, others get STALE_VERSION, __v +1, winner\'s data kept (10 rounds)');

  // ------------------------------------------------------------------ status changes
  console.log('--- R4: status changes and bulk updates ---');
  let cur = (await Student.findById(s1._id)).__v;
  res = await request('PATCH', `/api/students/${s1._id}/deactivate`, null, cSa1);
  console.assert(res.status === 200 && res.data.student.status === 'inactive' && res.data.student.__v === cur + 1, 'Deactivation increments __v');
  res = await request('PATCH', `/api/students/${s1._id}`, { firstName: 'AfterToggle', __v: cur }, cSa1);
  console.assert(res.status === 409 && res.data.code === 'STALE_VERSION', 'Edit based on the pre-deactivation version is rejected');
  res = await request('PATCH', `/api/students/${s1._id}/activate`, { __v: cur }, cSa1);
  console.assert(res.status === 409 && res.data.code === 'STALE_VERSION' && (await Student.findById(s1._id)).status === 'inactive', 'Status change with an explicit stale version is rejected');
  res = await request('PATCH', `/api/students/${s1._id}/activate`, { __v: cur + 1 }, cSa1);
  console.assert(res.status === 200 && res.data.student.status === 'active' && res.data.student.__v === cur + 2, 'Status change with the current version succeeds and increments __v');
  res = await request('PATCH', `/api/students/${s1._id}/activate`, { __v: 'x' }, cSa1);
  console.assert(res.status === 400 && res.data.code === 'INVALID_VERSION', 'Status change with an invalid version is rejected');

  const s3a = await mkStudent(school3._id);
  const s3b = await mkStudent(school3._id);
  const s3aV = (await Student.findById(s3a._id)).__v;
  const s3bV = (await Student.findById(s3b._id)).__v;
  res = await request('PATCH', `/api/schools/${school3._id}/deactivate`, null, cBa);
  console.assert(res.status === 200, 'School deactivation succeeds');
  const [a3, b3] = [await Student.findById(s3a._id), await Student.findById(s3b._id)];
  console.assert(a3.status === 'inactive' && a3.__v === s3aV + 1 && b3.__v === s3bV + 1, 'Bulk school deactivation increments every affected student\'s __v');
  res = await request('PATCH', `/api/students/${s3a._id}`, { firstName: 'StaleAfterBulk', __v: s3aV }, cBa);
  console.assert(res.status === 409 && res.data.code === 'STALE_VERSION', 'Edit based on the pre-bulk version is rejected');

  // ------------------------------------------------------------------ academic records
  console.log('--- R4: StudentAcademicRecord ---');
  const sess = registry.track(AcademicSession, await AcademicSession.create({ schoolId: school1._id, session: tag('2026-27'), status: 'active' }));
  const s2 = await mkStudent(school1._id);
  const rec = registry.track(StudentAcademicRecord, await StudentAcademicRecord.create({ schoolId: school1._id, studentId: s2._id, academicSessionId: sess._id, classGrade: '5', section: 'A' }));
  const rv0 = (await StudentAcademicRecord.findById(rec._id)).__v;

  res = await request('PATCH', `/api/student-academic-records/${rec._id}`, { classGrade: '6' }, cSa1);
  console.assert(res.status === 400 && res.data.code === 'VERSION_REQUIRED', 'Record edit without version is rejected');
  res = await request('PATCH', `/api/student-academic-records/${rec._id}`, { classGrade: '6', __v: rv0 }, cSs1);
  console.assert(res.status === 200 && res.data.record.__v === rv0 + 1, 'Record edit with current version succeeds and increments __v');
  const recBefore = await snapshot(StudentAcademicRecord, rec._id);
  res = await request('PATCH', `/api/student-academic-records/${rec._id}`, { classGrade: '7', section: '', __v: rv0 }, cSa1);
  console.assert(res.status === 409 && res.data.code === 'STALE_VERSION' && await snapshot(StudentAcademicRecord, rec._id) === recBefore, 'Stale record edit (including $unset) writes nothing');
  res = await request('PATCH', `/api/student-academic-records/${rec._id}`, { classGrade: '7', __v: rv0 + 1 }, cSa2);
  console.assert(res.status === 404, 'Foreign-school record edit returns 404');

  let recRaceOk = true;
  for (let round = 0; round < 5; round += 1) {
    const doc = await StudentAcademicRecord.findById(rec._id);
    const results = await Promise.all([cSa1, cSs1, cBa].map((c, i) => request('PATCH', `/api/student-academic-records/${rec._id}`, { classGrade: `G${round}${i}`, __v: doc.__v }, c)));
    const ok = results.filter((r) => r.status === 200).length;
    const after = await StudentAcademicRecord.findById(rec._id);
    if (!(ok === 1 && after.__v === doc.__v + 1 && results.every((r) => r.status === 200 || r.data.code === 'STALE_VERSION'))) recRaceOk = false;
  }
  console.assert(recRaceOk, 'Simultaneous same-version record edits: exactly one wins (5 rounds)');

  console.log('--- R4 TESTS COMPLETED ---');
});
