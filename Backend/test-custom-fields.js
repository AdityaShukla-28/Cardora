/**
 * R5 — custom-field definitions, student values, required/backfill rules,
 * archival, atomicity, concurrency and card readiness.
 */
require('dotenv').config({ quiet: true });
const Business = require('./src/models/Business');
const School = require('./src/models/School');
const User = require('./src/models/User');
const Session = require('./src/models/Session');
const Student = require('./src/models/Student');
const CustomFieldDefinition = require('./src/models/CustomFieldDefinition');
const StudentCustomFieldValue = require('./src/models/StudentCustomFieldValue');
const CardRequirement = require('./src/models/CardRequirement');
const AcademicSession = require('./src/models/AcademicSession');
const StudentAcademicRecord = require('./src/models/StudentAcademicRecord');
const app = require('./src/app');
const { generateSessionToken, hashSessionToken, SESSION_COOKIE_NAME } = require('./src/services/session.service');
const { runSuite } = require('./test-utils/testDb');

const DAY = 24 * 60 * 60 * 1000;

runSuite('test-custom-fields', async ({ registry, tag, email, startServer }) => {
  const { baseUrl } = await startServer(app);
  const request = async (method, path, body = null, cookie = '') => {
    const options = { method, headers: { 'Content-Type': 'application/json' } };
    if (body) options.body = JSON.stringify(body);
    if (cookie) options.headers.Cookie = cookie;
    const res = await fetch(`${baseUrl}${path}`, options);
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data };
  };
  const cookieFor = async (user) => {
    const token = generateSessionToken();
    const now = new Date();
    await Session.create({ userId: user._id, tokenHash: hashSessionToken(token), createdAt: now, lastActivityAt: now, expiresAt: new Date(now.getTime() + 3600000) });
    return `${SESSION_COOKIE_NAME}=${token}`;
  };

  const bizA = registry.track(Business, await Business.create({ name: tag('CF Biz A') }));
  const bizB = registry.track(Business, await Business.create({ name: tag('CF Biz B') }));
  const mkSchool = async (biz, label) => registry.track(School, await School.create({ name: tag(label), businessId: biz._id }));
  const A1 = await mkSchool(bizA, 'CF A1');
  const A2 = await mkSchool(bizA, 'CF A2');
  const A3 = await mkSchool(bizA, 'CF A3'); // backfill counts
  const A4 = await mkSchool(bizA, 'CF A4'); // card readiness
  const B1 = await mkSchool(bizB, 'CF B1');
  const mkUser = async (biz, role, school, local) => registry.track(User, await User.create({
    businessId: biz._id, schoolId: school ? school._id : null, role, name: local, email: email(local), passwordHash: 'x'
  }));
  const cBaA = await cookieFor(await mkUser(bizA, 'business_admin', null, 'cf_ba_a'));
  const cBaB = await cookieFor(await mkUser(bizB, 'business_admin', null, 'cf_ba_b'));
  const cSaA1 = await cookieFor(await mkUser(bizA, 'school_admin', A1, 'cf_sa_a1'));
  const cSsA1 = await cookieFor(await mkUser(bizA, 'school_staff', A1, 'cf_ss_a1'));
  const cSaA2 = await cookieFor(await mkUser(bizA, 'school_admin', A2, 'cf_sa_a2'));

  const createDef = async (cookie, body) => {
    const res = await request('POST', '/api/custom-fields', body, cookie);
    if (res.status === 201) registry.track(CustomFieldDefinition, res.data.customFieldDefinition);
    return res;
  };
  let seq = 0;
  const studentBody = (extra = {}) => ({
    schoolStudentId: tag(`CF-${seq += 1}`), firstName: 'Cee', lastName: 'Eff', dateOfBirth: '2012-05-05',
    primaryContactName: 'Parent', primaryContactPhone: '9876543210', address: 'Addr', ...extra
  });
  const createStudent = async (cookie, extra = {}) => {
    const res = await request('POST', '/api/students', studentBody(extra), cookie);
    if (res.status === 201) registry.track(Student, res.data.student);
    return res;
  };
  const getStudent = async (id, cookie = cSaA1) => (await request('GET', `/api/students/${id}`, null, cookie)).data;
  const patchStudent = async (id, body, cookie = cSaA1) => {
    const current = await Student.findById(id);
    return request('PATCH', `/api/students/${id}`, { __v: current.__v, ...body }, cookie);
  };
  const valueOf = (data, defId) => {
    const v = (data.customFieldValues || []).find((x) => String(x.customFieldDefinitionId) === String(defId));
    return v === undefined ? undefined : v.value;
  };
  // Direct-DB student for "existing student" scenarios (created before a field became required).
  const dbStudent = async (school, extra = {}) => registry.track(Student, await Student.create({
    schoolId: school._id, schoolStudentId: tag(`CFDB-${seq += 1}`), cardoraStudentId: tag(`CFDBSTU-${seq}`), firstName: 'Old', lastName: 'Timer',
    dateOfBirth: new Date('2011-01-01'), primaryContactName: 'P', primaryContactPhone: '9876543210', address: 'A', ...extra
  }));

  // ======================================================== definitions & permissions
  console.log('--- R5: definition management & permissions ---');
  let res = await createDef(cSaA1, { name: 'House', type: 'text' });
  console.assert(res.status === 201 && String(res.data.customFieldDefinition.schoolId) === String(A1._id), 'School Admin creates a definition in their own school');
  const defText = res.data.customFieldDefinition;
  res = await createDef(cBaA, { schoolId: String(A1._id), name: 'Shoe Size', type: 'number' });
  console.assert(res.status === 201, 'Business Admin creates a definition for a school in their business');
  const defNum = res.data.customFieldDefinition;
  res = await createDef(cBaA, { name: 'NoSchool', type: 'text' });
  console.assert(res.status === 400, 'Business Admin must name the school');
  res = await createDef(cBaA, { schoolId: String(B1._id), name: 'Foreign', type: 'text' });
  console.assert(res.status === 403, 'Business Admin cannot create for another business\'s school');
  res = await createDef(cSaA1, { schoolId: String(A2._id), name: 'Other School', type: 'text' });
  console.assert(res.status === 403, 'School Admin cannot create for another school');
  res = await createDef(cSsA1, { name: 'Staff Field', type: 'text' });
  console.assert(res.status === 403, 'School Staff cannot manage definitions');
  res = await request('POST', '/api/custom-fields', { name: 'Anon', type: 'text' });
  console.assert(res.status === 401, 'Unauthenticated definition creation is rejected');

  res = await createDef(cSaA1, { name: '  house ', type: 'text' });
  console.assert(res.status === 409 && res.data.code === 'DUPLICATE_FIELD_NAME', 'Field names are unique per school, case-insensitively');
  res = await createDef(cSaA2, { name: 'House', type: 'text' });
  console.assert(res.status === 201, 'The same field name is allowed in another school');

  for (const [body, label] of [
    [{ name: 'Bad Type', type: 'color' }, 'unknown type'],
    [{ name: 'Sel NoOpt', type: 'select' }, 'select without options'],
    [{ name: 'Sel Dup', type: 'select', options: ['Red', 'red'] }, 'duplicate select options'],
    [{ name: 'Text Opt', type: 'text', options: ['x'] }, 'options on a non-select field'],
    [{ name: '', type: 'text' }, 'empty name']
  ]) {
    res = await createDef(cSaA1, body);
    console.assert(res.status === 400, `Invalid definition rejected: ${label}`);
  }

  res = await createDef(cSaA1, { name: 'Bus Route', type: 'select', options: ['North', 'South'] });
  const defSel = res.data.customFieldDefinition;
  const defDate = (await createDef(cSaA1, { name: 'Joined On', type: 'date' })).data.customFieldDefinition;
  const defBool = (await createDef(cSaA1, { name: 'Hostel', type: 'boolean' })).data.customFieldDefinition;
  console.assert(defSel && defDate && defBool, 'Select, date and boolean definitions are created');

  res = await request('PATCH', `/api/custom-fields/${defText._id}`, { name: 'House Colour' }, cSaA1);
  console.assert(res.status === 200 && res.data.customFieldDefinition.name === 'House Colour', 'Definitions can be renamed');
  res = await request('PATCH', `/api/custom-fields/${defText._id}`, { type: 'number' }, cSaA1);
  console.assert(res.status === 400 && res.data.code === 'FIELD_TYPE_IMMUTABLE', 'Field type is immutable');
  res = await request('PATCH', `/api/custom-fields/${defText._id}`, { name: 'Shoe size' }, cSaA1);
  console.assert(res.status === 409 && res.data.code === 'DUPLICATE_FIELD_NAME', 'Rename cannot collide case-insensitively');
  res = await request('PATCH', `/api/custom-fields/${defText._id}`, { name: 'Hijack' }, cSaA2);
  console.assert(res.status === 404, 'School Admin cannot edit another school\'s definition');
  res = await request('PATCH', `/api/custom-fields/${defText._id}`, { name: 'Hijack' }, cBaB);
  console.assert(res.status === 404, 'Business Admin cannot edit another business\'s definition');
  res = await request('PATCH', `/api/custom-fields/${defText._id}`, { name: 'Staff Edit' }, cSsA1);
  console.assert(res.status === 403, 'School Staff cannot edit definitions');

  res = await request('GET', '/api/custom-fields', null, cSsA1);
  console.assert(res.status === 200 && res.data.customFieldDefinitions.some((d) => String(d._id) === String(defText._id)), 'School Staff can read their school\'s definitions');
  res = await request('GET', `/api/custom-fields?schoolId=${A2._id}`, null, cSsA1);
  console.assert(res.status === 403, 'School Staff cannot read another school\'s definitions');
  res = await request('GET', `/api/custom-fields?schoolId=${A1._id}&status=active`, null, cBaA);
  console.assert(res.status === 200 && res.data.customFieldDefinitions.every((d) => d.status === 'active'), 'Status filter works');
  res = await request('GET', `/api/custom-fields?schoolId=${A1._id}&status=x`, null, cBaA);
  console.assert(res.status === 400, 'Invalid status filter is rejected');

  // ======================================================== values: every type
  console.log('--- R5: values for every type ---');
  const allValues = [
    { customFieldDefinitionId: defText._id, value: 'Blue House' },
    { customFieldDefinitionId: defNum._id, value: 7 },
    { customFieldDefinitionId: defDate._id, value: '2020-06-15' },
    { customFieldDefinitionId: defSel._id, value: 'North' },
    { customFieldDefinitionId: defBool._id, value: false }
  ];
  res = await createStudent(cSaA1, { customFieldValues: allValues });
  console.assert(res.status === 201, 'Student is created with values of every type');
  const st1 = res.data.student;
  let data = await getStudent(st1._id);
  console.assert(valueOf(data, defText._id) === 'Blue House' && valueOf(data, defNum._id) === 7 && valueOf(data, defDate._id) === '2020-06-15'
    && valueOf(data, defSel._id) === 'North' && valueOf(data, defBool._id) === false, 'Stored values round-trip with their types');

  const textOk = 'x'.repeat(500);
  res = await patchStudent(st1._id, { customFieldValues: [{ customFieldDefinitionId: defText._id, value: textOk }] });
  console.assert(res.status === 200 && valueOf(res.data, defText._id) === textOk, 'Text of exactly 500 characters is accepted');
  const before501 = await Student.findById(st1._id).lean();
  res = await patchStudent(st1._id, { firstName: 'ShouldNotSave', customFieldValues: [{ customFieldDefinitionId: defText._id, value: 'y'.repeat(501) }] });
  const after501 = await Student.findById(st1._id).lean();
  console.assert(res.status === 400 && res.data.code === 'CUSTOM_FIELD_VALIDATION', 'Text of 501 characters is rejected');
  console.assert(after501.firstName === before501.firstName && after501.__v === before501.__v && valueOf(await getStudent(st1._id), defText._id) === textOk,
    'Failed validation writes nothing (no partial student or value update)');

  for (const [defId, value, label] of [
    [defNum._id, '7', 'number as string'],
    [defDate._id, '2024-02-30', 'impossible date'],
    [defDate._id, '15/06/2020', 'wrong date format'],
    [defSel._id, 'East', 'value outside select options'],
    [defBool._id, 'true', 'boolean as string'],
    [defText._id, 42, 'number for a text field']
  ]) {
    res = await patchStudent(st1._id, { customFieldValues: [{ customFieldDefinitionId: defId, value }] });
    console.assert(res.status === 400 && res.data.code === 'CUSTOM_FIELD_VALIDATION', `Invalid value rejected: ${label}`);
  }
  const foreignDef = (await request('GET', '/api/custom-fields', null, cSaA2)).data.customFieldDefinitions[0];
  res = await patchStudent(st1._id, { customFieldValues: [{ customFieldDefinitionId: foreignDef._id, value: 'x' }] });
  console.assert(res.status === 400, 'A definition of another school cannot be used');
  res = await patchStudent(st1._id, { customFieldValues: [{ customFieldDefinitionId: defNum._id, value: 1 }, { customFieldDefinitionId: defNum._id, value: 2 }] });
  console.assert(res.status === 400, 'Duplicate definitions in one request are rejected');
  res = await createStudent(cSaA1, { schoolStudentId: tag('CF-INVALID-CREATE'), customFieldValues: [{ customFieldDefinitionId: defNum._id, value: 'nope' }] });
  console.assert(res.status === 400 && await Student.countDocuments({ schoolStudentId: tag('CF-INVALID-CREATE') }) === 0, 'Invalid values on create create no student');

  res = await patchStudent(st1._id, { customFieldValues: [{ customFieldDefinitionId: defNum._id, value: 9 }] }, cSsA1);
  console.assert(res.status === 200 && valueOf(res.data, defNum._id) === 9, 'School Staff can enter values');
  res = await patchStudent(st1._id, { customFieldValues: [{ customFieldDefinitionId: defNum._id, value: null }] });
  console.assert(res.status === 200 && valueOf(res.data, defNum._id) === undefined, 'A non-required value can be cleared');
  const vBefore = (await Student.findById(st1._id)).__v;
  res = await patchStudent(st1._id, { customFieldValues: [{ customFieldDefinitionId: defSel._id, value: 'South' }] });
  console.assert(res.status === 200 && res.data.student.__v === vBefore + 1, 'A value-only edit increments the student version (R4)');

  // ======================================================== atomicity & concurrency
  console.log('--- R5: atomicity and concurrency ---');
  const snap = async () => JSON.stringify([await Student.findById(st1._id).lean(), await StudentCustomFieldValue.find({ studentId: st1._id }).sort({ _id: 1 }).lean()]);
  const beforeFail = await snap();
  const originalUpdateOne = StudentCustomFieldValue.updateOne;
  StudentCustomFieldValue.updateOne = async () => { throw new Error('simulated value write failure'); };
  const originalError = console.error;
  console.error = () => {};
  try {
    res = await patchStudent(st1._id, { firstName: 'Rolled', customFieldValues: [{ customFieldDefinitionId: defText._id, value: 'Rolled back' }] });
  } finally {
    StudentCustomFieldValue.updateOne = originalUpdateOne;
    console.error = originalError;
  }
  console.assert(res.status === 500 && await snap() === beforeFail, 'Transaction: a failed value write rolls back the Student update too');

  const stale = (await Student.findById(st1._id)).__v;
  await patchStudent(st1._id, { middleName: 'Bump' });
  const beforeStale = await snap();
  res = await request('PATCH', `/api/students/${st1._id}`, { __v: stale, customFieldValues: [{ customFieldDefinitionId: defText._id, value: 'Stale' }] }, cSaA1);
  console.assert(res.status === 409 && res.data.code === 'STALE_VERSION' && await snap() === beforeStale, 'Stale version writes no values');

  let raceOk = true;
  for (let round = 0; round < 5; round += 1) {
    const v = (await Student.findById(st1._id)).__v;
    const results = await Promise.all(['A', 'B', 'C'].map((x) => request('PATCH', `/api/students/${st1._id}`, { __v: v, customFieldValues: [{ customFieldDefinitionId: defText._id, value: `W${round}${x}` }] }, cSaA1)));
    const winners = results.filter((r) => r.status === 200);
    const stored = valueOf(await getStudent(st1._id), defText._id);
    if (!(winners.length === 1 && stored === valueOf(winners[0].data, defText._id) && results.every((r) => r.status === 200 || r.data.code === 'STALE_VERSION'))) raceOk = false;
  }
  console.assert(raceOk, 'Simultaneous value edits: exactly one wins and its value is stored (5 rounds)');

  // ======================================================== required & backfill
  console.log('--- R5: required fields and backfill ---');
  const existingStudent = await dbStudent(A1); // exists before the field becomes required
  res = await createDef(cSaA1, { name: 'Blood Group', type: 'text', required: true });
  const defReq = res.data.customFieldDefinition;
  const ends = new Date(defReq.backfillEndsAt).getTime();
  console.assert(res.status === 201 && Math.abs(ends - (Date.now() + 30 * DAY)) < 5 * 60 * 1000, 'A newly required field gets a 30-day backfill window');

  res = await createStudent(cSaA1, { schoolStudentId: tag('CF-NEW-NOREQ') });
  console.assert(res.status === 400 && res.data.code === 'CUSTOM_FIELD_VALIDATION', 'New students must satisfy required fields immediately');
  res = await createStudent(cSaA1, { customFieldValues: [{ customFieldDefinitionId: defReq._id, value: 'O+' }] });
  console.assert(res.status === 201, 'New student with the required value is created');
  const withReq = res.data.student;

  res = await patchStudent(existingStudent._id, { address: 'New Address' });
  console.assert(res.status === 200 && res.data.warnings.some((w) => String(w.customFieldDefinitionId) === String(defReq._id)), 'Existing student edits during backfill save with a warning');
  res = await patchStudent(withReq._id, { customFieldValues: [{ customFieldDefinitionId: defReq._id, value: null }] });
  console.assert(res.status === 400 && /cannot be cleared/.test(res.data.error), 'Clearing an existing required value is rejected');
  res = await patchStudent(withReq._id, { customFieldValues: [{ customFieldDefinitionId: defReq._id, value: '   ' }] });
  console.assert(res.status === 400, 'Clearing a required value with blanks is rejected');

  res = await request('PATCH', `/api/custom-fields/${defReq._id}/backfill`, { action: 'enforce' }, cSsA1);
  console.assert(res.status === 403, 'School Staff cannot change the backfill');
  res = await request('PATCH', `/api/custom-fields/${defReq._id}/backfill`, { action: 'enforce' }, cSaA1);
  console.assert(res.status === 200 && new Date(res.data.customFieldDefinition.backfillEndsAt).getTime() <= Date.now(), 'School Admin can enforce immediately');
  res = await patchStudent(existingStudent._id, { address: 'Blocked Edit' });
  console.assert(res.status === 400 && res.data.code === 'CUSTOM_FIELD_VALIDATION', 'After enforcement, existing students must supply the required value');
  res = await request('PATCH', `/api/custom-fields/${defReq._id}/backfill`, { action: 'extend', days: 10 }, cBaA);
  const ext = new Date(res.data.customFieldDefinition.backfillEndsAt).getTime();
  console.assert(res.status === 200 && Math.abs(ext - (Date.now() + 10 * DAY)) < 5 * 60 * 1000, 'Business Admin can extend the backfill');
  res = await patchStudent(existingStudent._id, { address: 'Allowed Again' });
  console.assert(res.status === 200 && res.data.warnings.length >= 1, 'Extended backfill allows saving with a warning again');
  for (const body of [{ action: 'extend', days: 0 }, { action: 'extend', days: 366 }, { action: 'later' }]) {
    res = await request('PATCH', `/api/custom-fields/${defReq._id}/backfill`, body, cSaA1);
    console.assert(res.status === 400, `Invalid backfill action rejected: ${JSON.stringify(body)}`);
  }
  res = await request('PATCH', `/api/custom-fields/${defNum._id}/backfill`, { action: 'enforce' }, cSaA1);
  console.assert(res.status === 409, 'Backfill actions apply only to required fields');
  res = await request('PATCH', `/api/custom-fields/${defNum._id}`, { required: true }, cSaA1);
  console.assert(res.status === 200 && res.data.customFieldDefinition.backfillEndsAt, 'Making an existing field required opens a backfill window');
  res = await request('PATCH', `/api/custom-fields/${defNum._id}`, { required: false }, cSaA1);
  console.assert(res.status === 200 && res.data.customFieldDefinition.backfillEndsAt === null, 'Making a field optional closes its backfill window');

  // Backfill completion counts exclude inactive and archived students (dedicated school A3).
  const cSaA3 = await cookieFor(await mkUser(bizA, 'school_admin', A3, 'cf_sa_a3'));
  const s3Done = await dbStudent(A3);
  await dbStudent(A3); // active, missing
  const s3Inactive = await dbStudent(A3, { status: 'inactive' });
  const s3Archived = await dbStudent(A3, { status: 'archived' });
  const defA3 = (await createDef(cSaA3, { name: 'Allergy', type: 'text', required: true })).data.customFieldDefinition;
  for (const s of [s3Done, s3Archived]) {
    registry.track(StudentCustomFieldValue, await StudentCustomFieldValue.create({ schoolId: A3._id, studentId: s._id, customFieldDefinitionId: defA3._id, value: 'None' }));
  }
  void s3Inactive;
  res = await request('GET', '/api/custom-fields/backfill-status', null, cSaA3);
  const row = res.data.fields && res.data.fields.find((f) => String(f.customFieldDefinitionId) === String(defA3._id));
  console.assert(res.status === 200 && row && row.activeStudents === 2 && row.completed === 1 && row.missing === 1 && row.inBackfill === true,
    'Backfill counts include only active students (inactive and archived excluded)');
  res = await request('GET', `/api/custom-fields/backfill-status?schoolId=${A3._id}`, null, cBaB);
  console.assert(res.status === 403, 'Backfill status is tenant-isolated');

  // ======================================================== archival & history
  console.log('--- R5: archival and historical values ---');
  await patchStudent(st1._id, { customFieldValues: [{ customFieldDefinitionId: defText._id, value: 'Historic' }] });
  res = await request('PATCH', `/api/custom-fields/${defText._id}/archive`, null, cSaA1);
  console.assert(res.status === 200 && res.data.customFieldDefinition.status === 'archived', 'Definition is archived (not deleted)');
  console.assert(await CustomFieldDefinition.exists({ _id: defText._id }), 'Archived definition still exists');
  data = await getStudent(st1._id);
  const hist = data.customFieldValues.find((v) => String(v.customFieldDefinitionId) === String(defText._id));
  console.assert(hist && hist.value === 'Historic' && hist.archived === true, 'Values of archived fields remain readable');
  res = await patchStudent(st1._id, { customFieldValues: [{ customFieldDefinitionId: defText._id, value: 'New Value' }] });
  console.assert(res.status === 400 && /archived/.test(res.data.error), 'Archived fields cannot receive new values');
  res = await patchStudent(st1._id, { customFieldValues: [{ customFieldDefinitionId: defText._id, value: null }] });
  console.assert(res.status === 400, 'Archived values cannot be cleared (history preserved)');
  res = await patchStudent(st1._id, { firstName: 'Resend', customFieldValues: [{ customFieldDefinitionId: defText._id, value: 'Historic' }] });
  console.assert(res.status === 200, 'An unchanged archived value can be resent with other edits');
  res = await request('PATCH', `/api/custom-fields/${defText._id}`, { name: 'Renamed Archived' }, cSaA1);
  console.assert(res.status === 409, 'Archived definitions cannot be changed');

  // ======================================================== card readiness
  console.log('--- R5: card readiness ---');
  const cSaA4 = await cookieFor(await mkUser(bizA, 'school_admin', A4, 'cf_sa_a4'));
  const defCardReq = (await createDef(cSaA4, { name: 'Card House', type: 'text', required: true })).data.customFieldDefinition;
  const defCardOpt = (await createDef(cSaA4, { name: 'Card Motto', type: 'text' })).data.customFieldDefinition;
  const defNotInReq = (await createDef(cSaA4, { name: 'Not In Requirement', type: 'text', required: true })).data.customFieldDefinition;
  const r4 = await dbStudent(A4, { lastName: undefined });
  res = await request('GET', `/api/students/${r4._id}/card-readiness`, null, cSaA4);
  console.assert(res.status === 200 && res.data.readiness.ready === false && res.data.readiness.code === 'NO_ACTIVE_CARD_REQUIREMENT', 'No active requirement → not ready');

  const sessA4 = registry.track(AcademicSession, await AcademicSession.create({ schoolId: A4._id, session: tag('2026'), status: 'active' }));
  registry.track(CardRequirement, await CardRequirement.create({
    schoolId: A4._id, name: tag('Card Req'), status: 'active', requiredFields: [
      { source: 'core', fieldKey: 'lastName', required: true },
      { source: 'academic', fieldKey: 'classGrade', required: true },
      { source: 'custom', customFieldDefinitionId: defCardReq._id, required: true },
      { source: 'custom', customFieldDefinitionId: defCardOpt._id, required: false }
    ]
  }));
  res = await request('GET', `/api/students/${r4._id}/card-readiness`, null, cSaA4);
  const missing = (res.data.readiness.missing || []).map((m) => m.fieldKey || String(m.customFieldDefinitionId));
  console.assert(res.data.readiness.ready === false && missing.includes('lastName') && missing.includes('classGrade') && missing.includes(String(defCardReq._id)),
    'Readiness lists missing core, academic and required custom fields');
  console.assert(!missing.includes(String(defCardOpt._id)) && !missing.includes(String(defNotInReq._id)),
    'Only required fields of the ACTIVE requirement affect readiness');
  console.assert(new Date((await CustomFieldDefinition.findById(defCardReq._id)).backfillEndsAt) > new Date(),
    'Readiness rejects a missing required value even while the field is in backfill');

  await Student.updateOne({ _id: r4._id }, { $set: { lastName: 'Ready' } });
  registry.track(StudentAcademicRecord, await StudentAcademicRecord.create({ schoolId: A4._id, studentId: r4._id, academicSessionId: sessA4._id, classGrade: '4' }));
  registry.track(StudentCustomFieldValue, await StudentCustomFieldValue.create({ schoolId: A4._id, studentId: r4._id, customFieldDefinitionId: defCardReq._id, value: 'Green' }));
  res = await request('GET', `/api/students/${r4._id}/card-readiness`, null, cSaA4);
  console.assert(res.data.readiness.ready === true && res.data.readiness.missing.length === 0, 'Student with every required field is ready');
  res = await request('GET', `/api/students/${r4._id}/card-readiness`, null, cSaA1);
  console.assert(res.status === 404, 'Card readiness is tenant-isolated');

  res = await request('PATCH', `/api/custom-fields/${defCardReq._id}/archive`, null, cSaA4);
  console.assert(res.status === 409 && res.data.code === 'FIELD_IN_ACTIVE_REQUIREMENT', 'A field used by the active requirement cannot be archived');

  console.log('--- R5 TESTS COMPLETED ---');
});
