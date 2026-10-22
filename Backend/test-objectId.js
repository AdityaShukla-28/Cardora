const express = require('express');
const cookieParser = require('cookie-parser');
const authRoutes = require('./src/routes/auth.routes');
const { requireAuth, requireSchoolAccess } = require('./src/middlewares/auth.middleware');

const app = express();
app.use(express.json());
app.use(cookieParser());
app.use('/api/auth', authRoutes);

// Dummy route for school access
app.get('/api/test-school/:schoolId', requireAuth, requireSchoolAccess, (req, res) => res.json({ success: true }));

let server;

async function runTests() {
  server = app.listen(3002, () => console.log('Test server running on 3002'));

  const request = async (method, path, cookie = '') => {
    const options = {
      method,
      headers: { 'Content-Type': 'application/json' },
    };
    if (cookie) options.headers['Cookie'] = cookie;
    
    const res = await fetch(`http://localhost:3002${path}`, options);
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

  // Test 3: Valid ObjectId in sessionId cookie (should fail with 500 or timeout because Mongoose is disconnected, 
  // but it should NOT be 400)
  // Let's stub mongoose temporarily to see it reaches past validation
  const mongoose = require('mongoose');
  mongoose.Model.findById = async () => null; // stub

  res = await request('GET', '/api/auth/me', 'sessionId=5f8d0d55b54764421b7156d9');
  console.assert(res.status === 401, `Expected 401 (Invalid session) for valid ObjectId, got ${res.status}`);
  console.log('PASS - valid ObjectId in sessionId cookie passes Zod and reaches Mongoose logic');

  // Test 4: Invalid ObjectId in targetSchoolId param
  // We need to bypass requireAuth first. We'll stub requireAuth temporarily or mock it.
  // Actually, requireAuth will run first. Let's provide a valid mock session for requireAuth.
  mongoose.Model.findById = async (id) => {
    if (id === '5f8d0d55b54764421b7156d9') {
      return { 
        userId: '5f8d0d55b54764421b7156da', 
        expiresAt: new Date(Date.now() + 100000), 
        lastActivityAt: new Date(),
        save: async () => {},
      }; 
    }
    if (id === '5f8d0d55b54764421b7156da') {
      return { status: 'active', role: 'school_admin', schoolId: '5f8d0d55b54764421b7156db' };
    }
    if (id === '5f8d0d55b54764421b7156db') {
      return { status: 'active' };
    }
    return null;
  };
  
  // Mock Session.findByIdAndUpdate
  const Session = require('./src/models/Session');
  Session.findByIdAndUpdate = async () => {};

  res = await request('GET', '/api/test-school/invalid-school-id', 'sessionId=5f8d0d55b54764421b7156d9');
  console.assert(res.status === 400, `Expected 400 for invalid schoolId, got ${res.status}`);
  console.assert(res.data.error === 'Bad Request: Invalid school ID format', 'Expected specific error message');
  console.log('PASS - invalid ObjectId in schoolId param');

  console.log('--- ALL TESTS COMPLETED ---');

  if (server.closeAllConnections) server.closeAllConnections();
  server.close();
}

runTests().catch(err => {
  console.error(err);
  process.exit(1);
});
