/**
 * R6 — student search rules, pagination, input validation and tenant isolation.
 */
require('dotenv').config({ quiet: true });
const Business = require('./src/models/Business');
const School = require('./src/models/School');
const User = require('./src/models/User');
const Session = require('./src/models/Session');
const Student = require('./src/models/Student');
const app = require('./src/app');
const { generateSessionToken, hashSessionToken, SESSION_COOKIE_NAME } = require('./src/services/session.service');
const { runSuite } = require('./test-utils/testDb');

runSuite('test-student-search', async ({ registry, tag, email, startServer }) => {
  const { baseUrl } = await startServer(app);
  const get = async (path, cookie) => {
    const res = await fetch(`${baseUrl}${path}`, { headers: { Cookie: cookie } });
    return { status: res.status, data: await res.json().catch(() => ({})) };
  };
  const cookieFor = async (user) => {
    const token = generateSessionToken();
    const now = new Date();
    await Session.create({ userId: user._id, tokenHash: hashSessionToken(token), createdAt: now, lastActivityAt: now, expiresAt: new Date(now.getTime() + 3600000) });
    return `${SESSION_COOKIE_NAME}=${token}`;
  };

  const bizA = registry.track(Business, await Business.create({ name: tag('SR Biz A') }));
  const bizB = registry.track(Business, await Business.create({ name: tag('SR Biz B') }));
  const mkSchool = async (biz, label) => registry.track(School, await School.create({ name: tag(label), businessId: biz._id }));
  const S1 = await mkSchool(bizA, 'SR S1');
  const S2 = await mkSchool(bizA, 'SR S2');
  const S3 = await mkSchool(bizA, 'SR S3'); // pagination
  const SB = await mkSchool(bizB, 'SR SB');
  const mkUser = async (biz, role, school, local) => registry.track(User, await User.create({
    businessId: biz._id, schoolId: school ? school._id : null, role, name: local, email: email(local), passwordHash: 'x'
  }));
  const cS1 = await cookieFor(await mkUser(bizA, 'school_staff', S1, 'sr_ss1'));
  const cS3 = await cookieFor(await mkUser(bizA, 'school_admin', S3, 'sr_sa3'));
  const cBaA = await cookieFor(await mkUser(bizA, 'business_admin', null, 'sr_ba_a'));
  const cBaB = await cookieFor(await mkUser(bizB, 'business_admin', null, 'sr_ba_b'));

  let seq = 0;
  const mk = async (school, firstName, lastName, extra = {}) => registry.track(Student, await Student.create({
    schoolId: school._id, schoolStudentId: tag(`SR-${seq += 1}`), cardoraStudentId: tag(`SRSTU-${seq}`), firstName,
    ...(lastName === undefined ? {} : { lastName }), dateOfBirth: new Date('2012-01-01'), primaryContactName: 'P',
    primaryContactPhone: '9876543210', address: 'A', ...extra
  }));

  const asha = await mk(S1, 'Asha', 'Verma');
  const raviKumar = await mk(S1, 'Ravi', 'Kumar');
  const kumarRavi = await mk(S1, 'Kumar', 'Ravi');
  const ravindra = await mk(S1, 'Ravindra', 'Kumaran');
  const anita = await mk(S1, 'Anita', undefined);
  const maryAnn = await mk(S1, 'Mary Ann', 'Smith');
  const pat = await mk(S1, 'Pat', 'Lee', { middleName: 'Zedekiah' });
  const dotted = await mk(S1, 'a.b', 'c+d');
  const axb = await mk(S1, 'axb', 'cxxd');
  const inactive = await mk(S1, 'Ravi', 'Inactive', { status: 'inactive' });
  const otherSchool = await mk(S2, 'Ravi', 'Kumar');
  const otherBiz = await mk(SB, 'Ravi', 'Kumar');

  const ids = (res) => (res.data.students || []).map((s) => String(s._id)).sort();
  const expect = (...docs) => docs.map((d) => String(d._id)).sort();
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const search = (q, cookie = cS1, extra = '') => get(`/api/students?name=${encodeURIComponent(q)}${extra}`, cookie);

  console.log('--- R6: search rules ---');
  let res = await search('kum');
  console.assert(res.status === 200 && same(ids(res), expect(raviKumar, kumarRavi, ravindra)), 'One token: case-insensitive substring of first OR last name');
  res = await search('ASHA');
  console.assert(same(ids(res), expect(asha)), 'Search is case-insensitive');
  res = await search('zedek');
  console.assert(same(ids(res), []), 'Middle names are never searched');
  res = await search('ravi kumar');
  console.assert(same(ids(res), expect(raviKumar, kumarRavi, ravindra, inactive).filter((id) => id !== String(inactive._id))), 'Two tokens: first/last pair in either order (substring)');
  res = await search('kumar ravi');
  console.assert(same(ids(res), expect(raviKumar, kumarRavi, ravindra)), 'Two-token order does not matter');
  res = await search('anita');
  console.assert(same(ids(res), expect(anita)), 'Student without last name matches a single token');
  res = await search('anita a');
  console.assert(!ids(res).includes(String(anita._id)), 'Student without a last name cannot match a multi-word query');
  res = await search('mary ann smith');
  console.assert(same(ids(res), expect(maryAnn)), 'Three tokens: each matches first or last, with matches in both');
  res = await search('mary ann jones');
  console.assert(same(ids(res), []), 'Three tokens: a token matching neither name excludes the student');
  res = await search('mary ann mary');
  console.assert(same(ids(res), []), 'Three tokens: at least one token must match the last name');
  res = await search('smith smith smith');
  console.assert(same(ids(res), []), 'Three tokens: at least one token must match the first name');
  res = await search('a.b');
  console.assert(same(ids(res), expect(dotted)), 'Regex metacharacters are matched literally (a.b does not match axb)');
  res = await search('a.b c+d');
  console.assert(same(ids(res), expect(dotted)), 'Literal matching also applies to multi-token queries');
  for (const q of ['.*', '(', '[a-z]+', '^R', '(a+)+$', '\\']) {
    res = await search(q);
    console.assert(res.status === 200 && same(ids(res), []), `Pattern ${JSON.stringify(q)} is treated as literal text`);
  }
  res = await search('ravi', cS1, '&status=inactive');
  console.assert(same(ids(res), expect(inactive)), 'Status filter combines with search');
  void axb; void pat;

  console.log('--- R6: validation ---');
  for (const [path, label] of [
    [`/api/students?name=${'x'.repeat(101)}`, 'query longer than 100 characters'],
    ['/api/students?name=%20%20%20', 'blank query'],
    ['/api/students?name=a%20b%20c%20d%20e%20f', 'six tokens'],
    ['/api/students?name=ravi&name=kumar', 'repeated name parameter'],
    ['/api/students?page=1&page=2', 'repeated page parameter'],
    ['/api/students?status=active&status=inactive', 'repeated status parameter'],
    ['/api/students?status=deleted', 'invalid status'],
    ['/api/students?page=0', 'page 0'],
    ['/api/students?page=abc', 'non-numeric page'],
    ['/api/students?pageSize=0', 'pageSize 0'],
    ['/api/students?pageSize=101', 'pageSize 101'],
    ['/api/students?pageSize=1.5', 'fractional pageSize'],
    ['/api/students?pageSize=-5', 'negative pageSize'],
    ['/api/students?name[$ne]=x', 'operator-style parameter name ignored, not interpreted']
  ]) {
    res = await get(path, cS1);
    const ok = label.startsWith('operator') ? res.status === 200 : res.status === 400;
    console.assert(ok, `Rejected: ${label}`);
  }
  res = await get(`/api/students?name=${'x'.repeat(100)}`, cS1);
  console.assert(res.status === 200, 'Query of exactly 100 characters is accepted');
  res = await search('a b c d e');
  console.assert(res.status === 200, 'Five tokens are accepted');

  console.log('--- R6: pagination ---');
  for (let i = 0; i < 30; i += 1) await mk(S3, `Page${String(i).padStart(2, '0')}`, 'Tester');
  const expectedOrder = (await Student.find({ schoolId: S3._id }).sort({ createdAt: -1, _id: -1 }).select('_id').lean()).map((d) => String(d._id));
  res = await get('/api/students', cS3);
  console.assert(res.status === 200 && res.data.students.length === 25 && res.data.pagination.pageSize === 25 && res.data.pagination.page === 1,
    'Default page size is 25');
  console.assert(res.data.pagination.total === 30 && res.data.pagination.totalPages === 2, 'Pagination metadata reports total and pages');
  const page1 = res.data.students.map((s) => String(s._id));
  res = await get('/api/students?page=2', cS3);
  const page2 = res.data.students.map((s) => String(s._id));
  console.assert(page2.length === 5 && same([...page1, ...page2], expectedOrder), 'Pages follow { createdAt: -1, _id: -1 } without gaps or overlap');
  res = await get('/api/students?page=3', cS3);
  console.assert(res.status === 200 && res.data.students.length === 0, 'A page past the end is empty');
  res = await get('/api/students?pageSize=100', cS3);
  console.assert(res.status === 200 && res.data.students.length === 30, 'pageSize 100 is accepted');
  res = await get('/api/students?pageSize=7&page=2&name=tester', cS3);
  console.assert(res.data.students.length === 7 && same(res.data.students.map((s) => String(s._id)), expectedOrder.slice(7, 14)), 'Search and pagination combine');

  console.log('--- R6: tenant isolation ---');
  res = await search('ravi kumar');
  console.assert(!ids(res).includes(String(otherSchool._id)) && !ids(res).includes(String(otherBiz._id)), 'School users only see their own school');
  res = await search('ravi kumar', cBaA);
  console.assert(ids(res).includes(String(otherSchool._id)) && ids(res).includes(String(raviKumar._id)) && !ids(res).includes(String(otherBiz._id)),
    'Business Admin sees all schools of their business only');
  res = await search('ravi kumar', cBaB);
  console.assert(same(ids(res), expect(otherBiz)), 'Another business sees only its own students');
  res = await get(`/api/students?cardoraStudentId=${encodeURIComponent(otherBiz.cardoraStudentId)}`, cS1);
  console.assert(res.status === 200 && res.data.students.length === 0 && res.data.pagination.total === 0, 'Exact-id filters cannot reach other tenants');
  res = await get(`/api/students?schoolStudentId=${encodeURIComponent(asha.schoolStudentId)}`, cS1);
  console.assert(same(ids(res), expect(asha)), 'schoolStudentId exact filter still works');

  console.log('--- R6 TESTS COMPLETED ---');
});
