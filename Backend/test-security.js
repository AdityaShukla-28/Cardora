/**
 * Security remediation regression suite: H1 (custom-field tenant leak),
 * L1 (centralized error handling) and H3 (demo seed guard).
 */
require('dotenv').config({ quiet: true });
const path = require('path');
const { spawnSync } = require('child_process');
const express = require('express');
const argon2 = require('argon2');
const Business = require('./src/models/Business');
const School = require('./src/models/School');
const User = require('./src/models/User');
const CustomFieldDefinition = require('./src/models/CustomFieldDefinition');
const app = require('./src/app');
const { errorHandler, notFoundHandler } = require('./src/middlewares/error.middleware');
const { assertDemoSeedAllowed, DemoSeedRefusedError } = require('./seed');
const { runSuite } = require('./test-utils/testDb');

runSuite('test-security', async ({ registry, tag, email, startServer }) => {
  const { baseUrl } = await startServer(app);

  const request = async (method, urlPath, { body, rawBody, cookie, contentType = 'application/json' } = {}) => {
    const headers = { 'Content-Type': contentType };
    if (cookie) headers.Cookie = cookie;
    const res = await fetch(`${baseUrl}${urlPath}`, { method, headers, body: rawBody !== undefined ? rawBody : (body ? JSON.stringify(body) : undefined) });
    const text = await res.text();
    let data = null;
    try { data = JSON.parse(text); } catch (e) { data = null; }
    return { status: res.status, data, text, headers: res.headers };
  };
  const login = async (user, password) => {
    const res = await request('POST', '/api/auth/login', { body: { businessId: String(user.businessId), email: user.email, password } });
    return (res.headers.get('set-cookie') || '').split(';')[0];
  };

  const password = 'Password123!';
  const passwordHash = await argon2.hash(password);
  const bizA = registry.track(Business, await Business.create({ name: tag('SEC Biz A') }));
  const bizB = registry.track(Business, await Business.create({ name: tag('SEC Biz B') }));
  const schoolA = registry.track(School, await School.create({ name: tag('SEC School A'), businessId: bizA._id }));
  const schoolB = registry.track(School, await School.create({ name: tag('SEC School B'), businessId: bizB._id }));
  const baA = registry.track(User, await User.create({ businessId: bizA._id, role: 'business_admin', name: 'BA A', email: email('sec_ba_a'), passwordHash }));
  const saA = registry.track(User, await User.create({ businessId: bizA._id, schoolId: schoolA._id, role: 'school_admin', name: 'SA A', email: email('sec_sa_a'), passwordHash }));
  const fieldA = registry.track(CustomFieldDefinition, await CustomFieldDefinition.create({ schoolId: schoolA._id, name: tag('House A'), type: 'text' }));
  const fieldB = registry.track(CustomFieldDefinition, await CustomFieldDefinition.create({ schoolId: schoolB._id, name: tag('Secret B'), type: 'text' }));
  const baCookie = await login(baA, password);
  const saCookie = await login(saA, password);

  console.log('--- H1: custom-field tenant isolation ---');
  let res = await request('GET', `/api/custom-fields?schoolId=${schoolA._id}`, { cookie: baCookie });
  const idsA = (res.data && res.data.customFieldDefinitions || []).map((f) => String(f._id));
  console.assert(res.status === 200 && idsA.includes(String(fieldA._id)) && !idsA.includes(String(fieldB._id)), 'H1: authorized single schoolId returns only own-school definitions');

  res = await request('GET', `/api/custom-fields?schoolId=${schoolA._id}&schoolId=${schoolB._id}`, { cookie: baCookie });
  console.assert(res.status === 400, 'H1: repeated schoolId (own + foreign) is rejected with 400');
  console.assert(!res.text.includes(String(fieldB._id)), 'H1: foreign definition is never returned for a repeated schoolId');

  res = await request('GET', `/api/custom-fields?schoolId=${schoolB._id}&schoolId=${schoolA._id}`, { cookie: baCookie });
  console.assert(res.status === 400, 'H1: repeated schoolId in either order is rejected with 400');

  res = await request('GET', `/api/custom-fields?schoolId=${schoolA._id}&schoolId=${schoolA._id}`, { cookie: baCookie });
  console.assert(res.status === 400, 'H1: array input (same value repeated) is rejected with 400');

  res = await request('GET', `/api/custom-fields?schoolId[$ne]=000000000000000000000000`, { cookie: baCookie });
  console.assert(res.status === 400, 'H1: operator-style parameter is not interpreted (400)');

  res = await request('GET', '/api/custom-fields?schoolId=not-an-id', { cookie: baCookie });
  console.assert(res.status === 400, 'H1: malformed schoolId returns 400');

  res = await request('GET', '/api/custom-fields', { cookie: baCookie });
  console.assert(res.status === 400, 'H1: missing schoolId returns 400');

  res = await request('GET', `/api/custom-fields?schoolId=${schoolB._id}`, { cookie: baCookie });
  console.assert(res.status === 403 && !res.text.includes(String(fieldB._id)), 'H1: foreign-business school is rejected (403) without data');

  res = await request('GET', `/api/custom-fields?schoolId=${schoolA._id}`);
  console.assert(res.status === 401, 'H1: unauthenticated request is rejected');

  console.log('--- L1: centralized error handling ---');
  res = await request('POST', '/api/auth/login', { rawBody: '{"email": "x@y.z", "password": ' });
  console.assert(res.status === 400 && res.data && res.data.code === 'MALFORMED_JSON', 'L1: malformed JSON returns 400 MALFORMED_JSON');
  console.assert((res.headers.get('content-type') || '').includes('application/json'), 'L1: malformed JSON response is JSON');
  console.assert(!/at \w+ \(|node_modules|SyntaxError|stack/i.test(res.text), 'L1: malformed JSON response contains no stack trace or parser internals');

  res = await request('PATCH', `/api/students/${schoolA._id}`, { rawBody: '{bad', cookie: saCookie });
  console.assert(res.status === 400 && res.data && res.data.code === 'MALFORMED_JSON', 'L1: malformed JSON on an authenticated route returns 400');

  res = await request('POST', '/api/auth/login', { rawBody: JSON.stringify({ email: 'a@b.c', password: 'x'.repeat(200 * 1024) }) });
  console.assert(res.status === 413 && res.data && res.data.code === 'PAYLOAD_TOO_LARGE', 'L1: oversized body returns 413 JSON');

  res = await request('GET', '/api/does-not-exist', { cookie: baCookie });
  console.assert(res.status === 404 && res.data && res.data.code === 'NOT_FOUND', 'L1: unknown API route returns JSON 404');
  console.assert(!res.headers.get('x-powered-by'), 'L1: X-Powered-By header is not sent');

  // Unexpected errors: a throwing route on an isolated app using the same handlers.
  const probe = express();
  probe.get('/sync', () => { throw new Error('db password=hunter2 at mongodb+srv://secret-host'); });
  probe.get('/async', async () => { const e = new Error('E11000 duplicate key internals'); e.code = 11000; throw e; });
  probe.use(notFoundHandler);
  probe.use(errorHandler);
  const probeServer = await startServer(probe);
  const originalError = console.error;
  console.error = () => {}; // expected server-side logging of the probe errors
  let syncRes; let asyncRes;
  try {
    syncRes = await fetch(`${probeServer.baseUrl}/sync`);
    asyncRes = await fetch(`${probeServer.baseUrl}/async`);
  } finally {
    console.error = originalError;
  }
  const syncText = await syncRes.text();
  const asyncText = await asyncRes.text();
  console.assert(syncRes.status === 500 && JSON.parse(syncText).code === 'INTERNAL_ERROR', 'L1: unexpected sync error returns 500 INTERNAL_ERROR');
  console.assert(asyncRes.status === 500 && JSON.parse(asyncText).code === 'INTERNAL_ERROR', 'L1: unexpected async error returns 500 INTERNAL_ERROR');
  console.assert(!/hunter2|secret-host|mongodb|E11000|stack|at /.test(syncText + asyncText), 'L1: 500 responses leak no message, secret, database detail or stack');

  console.log('--- H3: demo seed guard ---');
  const refused = (opts) => { try { assertDemoSeedAllowed(opts); return false; } catch (e) { return e instanceof DemoSeedRefusedError; } };
  console.assert(refused({ env: { NODE_ENV: 'production' }, argv: ['node', 'seed.js', '--demo'] }), 'H3: production refuses demo seeding even with --demo');
  console.assert(refused({ env: { NODE_ENV: 'PRODUCTION' }, argv: ['node', 'seed.js', '--demo'] }), 'H3: production check is case-insensitive');
  console.assert(refused({ env: { NODE_ENV: 'development' }, argv: ['node', 'seed.js'] }), 'H3: demo seeding is never silent (requires --demo)');
  console.assert(!refused({ env: { NODE_ENV: 'development' }, argv: ['node', 'seed.js', '--demo'] }), 'H3: explicit development demo seeding is allowed');

  // End-to-end: the real script exits non-zero before connecting. The child gets an
  // unreachable MONGO_URI and no TEST_MONGO_URI, so it could not reach any real database.
  const childEnv = { ...process.env, MONGO_URI: 'mongodb://127.0.0.1:1/cardora_unreachable', NODE_ENV: 'production' };
  delete childEnv.TEST_MONGO_URI;
  delete childEnv.DOTENV_CONFIG_PATH;
  const seedPath = path.join(__dirname, 'seed.js');
  let run = spawnSync(process.execPath, [seedPath, '--demo'], { env: childEnv, encoding: 'utf8', timeout: 20000 });
  console.assert(run.status === 1 && /NODE_ENV is "production"/.test(run.stderr) && !/Created/.test(run.stdout), 'H3: seed.js --demo in production exits 1 without creating anything');
  run = spawnSync(process.execPath, [seedPath], { env: { ...childEnv, NODE_ENV: 'development' }, encoding: 'utf8', timeout: 20000 });
  console.assert(run.status === 1 && /--demo/.test(run.stderr) && !/Created/.test(run.stdout), 'H3: seed.js without --demo exits 1 without creating anything');

  console.log('--- SECURITY REMEDIATION TESTS COMPLETED ---');
});
