const express = require('express');
const cookieParser = require('cookie-parser');
const mongoose = require('mongoose');
const authRoutes = require('./src/routes/auth.routes');
const { requireAuth, requireSchoolAccess } = require('./src/middlewares/auth.middleware');
const { runSuite } = require('./test-utils/testDb');

// This suite never touches a database: model reads are stubbed in-process.
// runSuite(..., { db: false }) fails the suite if any connection is opened.

const app = express();
app.use(express.json());
app.use(cookieParser());
app.use('/api/auth', authRoutes);

// Dummy route for school access
app.get('/api/test-school/:schoolId', requireAuth, requireSchoolAccess, (req, res) => res.json({ success: true }));

runSuite('test-objectId', async ({ startServer }) => {
  const { baseUrl } = await startServer(app);

  const request = async (method, path, cookie = '') => {
    const options = {
      method,
      headers: { 'Content-Type': 'application/json' },
    };
    if (cookie) options.headers['Cookie'] = cookie;

    const res = await fetch(`${baseUrl}${path}`, options);
    const data = await res.json();
    return { status: res.status, data };
  };

  console.log('--- RUNNING OBJECTID VALIDATION TESTS ---');

  // Test 1: Invalid ObjectId in sessionId cookie
  // We send 'invalid-session-id' which is not 24 hex chars.
  let res = await request('GET', '/api/auth/me', 'sessionId=invalid-session-id');
  console.assert(res.status === 400, `Expected 400 for invalid sessionId, got ${res.status}`);
  console.assert(res.data.error === 'Bad Request: Invalid session ID format', 'Expected specific error message');
  console.log('PASS - invalid ObjectId in sessionId cookie');

  // Test 2: Short ObjectId in sessionId cookie
  res = await request('GET', '/api/auth/me', 'sessionId=123456');
  console.assert(res.status === 400, `Expected 400 for short sessionId, got ${res.status}`);
  console.log('PASS - short ObjectId in sessionId cookie');

  // R1: session cookies carry a random 43-char base64url token (D1). Session lookup is by
  // SHA-256 hash (D2), so the stubs below replace Session.findOne instead of findById.
  // Test tokens are random per run and never persisted (U5).
  const Session = require('./src/models/Session');
  const { generateSessionToken, hashSessionToken } = require('./src/services/session.service');
  const token = generateSessionToken();

  // Test 3: Well-formed token passes format validation and reaches the (stubbed) session lookup
  Session.findOne = async () => null; // stub: no matching session
  mongoose.Model.findById = async () => null; // stub

  res = await request('GET', '/api/auth/me', `sessionId=${token}`);
  console.assert(res.status === 401, `Expected 401 (Invalid session) for well-formed unknown token, got ${res.status}`);
  console.log('PASS - well-formed session token passes format validation and reaches session lookup');

  // Test 4: Invalid ObjectId in targetSchoolId param
  // requireAuth runs first, so provide a valid mock session resolved by token hash.
  Session.findOne = async (query) => {
    if (query && query.tokenHash === hashSessionToken(token)) {
      return {
        _id: '5f8d0d55b54764421b7156d9',
        userId: '5f8d0d55b54764421b7156da',
        expiresAt: new Date(Date.now() + 100000),
        lastActivityAt: new Date(),
        save: async () => {},
      };
    }
    return null;
  };
  mongoose.Model.findById = async (id) => {
    if (id === '5f8d0d55b54764421b7156da') {
      return { status: 'active', role: 'school_admin', schoolId: '5f8d0d55b54764421b7156db' };
    }
    if (id === '5f8d0d55b54764421b7156db') {
      return { status: 'active' };
    }
    return null;
  };

  // Mock Session.findByIdAndUpdate
  Session.findByIdAndUpdate = async () => {};

  res = await request('GET', '/api/test-school/invalid-school-id', `sessionId=${token}`);
  console.assert(res.status === 400, `Expected 400 for invalid schoolId, got ${res.status}`);
  console.assert(res.data.error === 'Bad Request: Invalid school ID format', 'Expected specific error message');
  console.log('PASS - invalid ObjectId in schoolId param');

  console.log('--- ALL TESTS COMPLETED ---');
}, { db: false });
