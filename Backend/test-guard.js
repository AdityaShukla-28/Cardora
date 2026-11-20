/**
 * Cardora — non-destructive tests for the test-database guard (R2).
 *
 * Never connects to MongoDB: mongoose.connect is replaced with a recorder that
 * throws, and the real .env is NOT loaded. Every case uses placeholder URIs.
 *
 * Run from Backend/:  node test-guard.js
 */
const mongoose = require('mongoose');

// Hard stop: this file must never open a real connection.
const connectCalls = [];
mongoose.connect = async (...args) => {
  connectCalls.push(args[0]);
  throw new Error('test-guard.js must never connect to a database');
};

const {
  TEST_DB_NAME,
  TestDbGuardError,
  validateTestDbConfig,
  verifyConnectedDatabase,
  checkTestUserRoles,
  connectTestDb,
  assertTestDb,
  createCleanupRegistry,
} = require('./test-utils/testDb');
const Business = require('./src/models/Business');

const APP_URI = 'mongodb+srv://app_user:app_pass@cluster0.example.mongodb.net/?retryWrites=true&w=majority';
const TEST_URI = 'mongodb+srv://cardora_test_user:placeholder@cluster0.example.mongodb.net/cardora_test?retryWrites=true&w=majority&appName=Cluster0';

let passed = 0;
let failed = 0;
const check = (cond, label) => {
  if (cond) { passed += 1; console.log(`PASS - ${label}`); } else { failed += 1; console.error(`FAIL - ${label}`); }
};

function expectRefusal(env, expectedCode, label) {
  try {
    validateTestDbConfig(env);
    check(false, `${label} (was accepted)`);
  } catch (err) {
    const ok = err instanceof TestDbGuardError && (!expectedCode || err.code === expectedCode);
    check(ok, `${label} -> ${err.code || err.message}`);
    // Error messages must never echo credentials.
    if (/placeholder|app_pass/.test(err.message)) check(false, `${label}: error message leaked a password`);
  }
}

function expectAccept(env, label) {
  try {
    const r = validateTestDbConfig(env);
    check(r.dbName === TEST_DB_NAME, `${label} -> accepted (${r.dbName})`);
  } catch (err) {
    check(false, `${label} (refused: ${err.message})`);
  }
}

async function main() {
  console.log('--- REQUIRED REFUSALS ---');
  expectRefusal({ MONGO_URI: APP_URI }, 'MISSING_TEST_URI', 'Missing TEST_MONGO_URI');
  expectRefusal({ MONGO_URI: APP_URI, TEST_MONGO_URI: '   ' }, 'MISSING_TEST_URI', 'Blank TEST_MONGO_URI');
  expectRefusal({ MONGO_URI: APP_URI, TEST_MONGO_URI: TEST_URI.replace('/cardora_test?', '/cardora?') }, 'FORBIDDEN_DB_NAME', 'Database name "cardora"');
  expectRefusal({ MONGO_URI: APP_URI, TEST_MONGO_URI: TEST_URI.replace('/cardora_test?', '/test?') }, 'FORBIDDEN_DB_NAME', 'Database name "test"');
  expectRefusal({ MONGO_URI: APP_URI, TEST_MONGO_URI: TEST_URI.replace('/cardora_test?', '/?') }, 'MISSING_DB_NAME', 'Missing database name (trailing slash + query)');
  expectRefusal({ MONGO_URI: APP_URI, TEST_MONGO_URI: 'mongodb+srv://u:placeholder@cluster0.example.mongodb.net' }, 'MISSING_DB_NAME', 'Missing database name (no path)');
  expectRefusal({ MONGO_URI: APP_URI, TEST_MONGO_URI: 'not-a-uri' }, 'MALFORMED_URI', 'Malformed URI (no scheme)');
  expectRefusal({ MONGO_URI: APP_URI, TEST_MONGO_URI: 'http://cluster0.example.mongodb.net/cardora_test' }, 'MALFORMED_URI', 'Malformed URI (wrong scheme)');
  expectRefusal({ MONGO_URI: APP_URI, TEST_MONGO_URI: 'mongodb+srv:///cardora_test' }, 'MALFORMED_URI', 'Malformed URI (no host)');
  expectRefusal({ MONGO_URI: APP_URI, TEST_MONGO_URI: 'mongodb://h1:27017/cardora_test/extra' }, 'MALFORMED_URI', 'Malformed URI (nested path)');
  expectRefusal({ MONGO_URI: APP_URI, TEST_MONGO_URI: 'mongodb://h1:27017/cardora_test#frag' }, 'MALFORMED_URI', 'Malformed URI (fragment)');
  expectRefusal({ MONGO_URI: APP_URI, TEST_MONGO_URI: 'mongodb://u:placeholder@h1/%E0%A4%A' }, 'MALFORMED_URI', 'Malformed URI (bad percent-encoding)');
  expectRefusal({ MONGO_URI: APP_URI, TEST_MONGO_URI: 'mongodb+srv://u:placeholder@a.example.net,b.example.net/cardora_test' }, 'MALFORMED_URI', 'Malformed URI (srv with multiple hosts)');
  expectRefusal({ MONGO_URI: APP_URI, TEST_MONGO_URI: APP_URI }, 'SAME_AS_APP_URI', 'TEST_MONGO_URI equal to MONGO_URI');
  expectRefusal({ MONGO_URI: TEST_URI, TEST_MONGO_URI: TEST_URI }, 'SAME_AS_APP_URI', 'TEST_MONGO_URI equal to MONGO_URI (both cardora_test)');
  expectRefusal({ NODE_ENV: 'production', MONGO_URI: APP_URI, TEST_MONGO_URI: TEST_URI }, 'PRODUCTION_ENV', 'NODE_ENV=production with an otherwise valid URI');
  expectRefusal({ NODE_ENV: ' Production ', MONGO_URI: APP_URI, TEST_MONGO_URI: TEST_URI }, 'PRODUCTION_ENV', 'NODE_ENV=" Production " (case/whitespace)');

  console.log('--- ADDITIONAL REFUSALS ---');
  // The exact URI the pre-R2 `MONGO_URI.replace(/\/?$/, '/cardora_test')` produced for an Atlas URI with a query string.
  const legacyReplaceResult = APP_URI.replace(/\/?$/, '/cardora_test');
  expectRefusal({ MONGO_URI: APP_URI, TEST_MONGO_URI: legacyReplaceResult }, 'MISSING_DB_NAME', 'Legacy string-replacement URI (db name lost in query string)');
  expectRefusal({ MONGO_URI: APP_URI, TEST_MONGO_URI: TEST_URI.replace('/cardora_test?', '/cardora_test2?') }, 'WRONG_DB_NAME', 'Database name "cardora_test2"');
  expectRefusal({ MONGO_URI: APP_URI, TEST_MONGO_URI: TEST_URI.replace('/cardora_test?', '/Cardora_Test?') }, 'WRONG_DB_NAME', 'Database name "Cardora_Test" (case differs)');
  expectRefusal({ MONGO_URI: APP_URI, TEST_MONGO_URI: TEST_URI.replace('/cardora_test?', '/admin?') }, 'FORBIDDEN_DB_NAME', 'Database name "admin"');
  expectRefusal({ MONGO_URI: APP_URI, TEST_MONGO_URI: `${TEST_URI}&dbName=test` }, 'UNEXPECTED_CONFIG', 'Unsupported query option (dbName)');
  expectRefusal({ MONGO_URI: APP_URI, TEST_MONGO_URI: `${TEST_URI}&retryWrites=false` }, 'UNEXPECTED_CONFIG', 'Repeated query option');
  expectRefusal({ MONGO_URI: APP_URI, TEST_MONGO_URI: `${TEST_URI}&authSource=test` }, 'UNEXPECTED_CONFIG', 'authSource pointing at "test"');
  expectRefusal({ MONGO_URI: APP_URI, TEST_MONGO_URI: 'mongodb+srv://app_user:other@cluster0.example.mongodb.net/cardora_test' }, 'APP_CREDENTIALS', 'Reusing the application database user');
  expectRefusal({ MONGO_URI: APP_URI, TEST_MONGO_URI: 'mongodb+srv://cardora_app:placeholder@cluster0.example.mongodb.net/cardora_test' }, 'APP_CREDENTIALS', 'Using the cardora_app user');
  expectRefusal({ MONGO_URI: 'garbage', TEST_MONGO_URI: TEST_URI }, 'UNEXPECTED_CONFIG', 'Unparseable MONGO_URI (cannot prove isolation)');
  expectRefusal({ MONGO_URI: 'mongodb://h1:27017/cardora_test', TEST_MONGO_URI: 'mongodb://h1:27017/cardora_test?appName=x' }, 'SAME_AS_APP_DB', 'Application already pointed at cardora_test');
  expectRefusal({ MONGO_URI: APP_URI, TEST_MONGO_URI: ` ${TEST_URI}` }, 'MALFORMED_URI', 'Leading whitespace');

  console.log('--- ACCEPTED CONFIGURATIONS ---');
  expectAccept({ MONGO_URI: APP_URI, TEST_MONGO_URI: TEST_URI }, 'Atlas SRV URI with /cardora_test and standard options');
  expectAccept({ MONGO_URI: APP_URI, TEST_MONGO_URI: `${TEST_URI}&authSource=admin` }, 'Atlas URI with authSource=admin');
  expectAccept({ TEST_MONGO_URI: 'mongodb://127.0.0.1:27017/cardora_test' }, 'Local URI with no MONGO_URI configured');
  expectAccept({ NODE_ENV: 'test', MONGO_URI: APP_URI, TEST_MONGO_URI: 'mongodb://u:placeholder@h1:27017,h2:27018/cardora_test?replicaSet=rs0' }, 'Replica set host list');

  console.log('--- CONNECTION-LEVEL CHECKS (no database contact) ---');
  const savedEnv = { ...process.env };
  try {
    process.env.MONGO_URI = APP_URI;
    delete process.env.TEST_MONGO_URI;
    let threw = null;
    try { await connectTestDb(); } catch (e) { threw = e; }
    check(threw instanceof TestDbGuardError && threw.code === 'MISSING_TEST_URI', 'connectTestDb() refuses before connecting when TEST_MONGO_URI is missing');

    process.env.TEST_MONGO_URI = APP_URI.replace('/?', '/test?');
    threw = null;
    try { await connectTestDb(); } catch (e) { threw = e; }
    check(threw instanceof TestDbGuardError && threw.code === 'FORBIDDEN_DB_NAME', 'connectTestDb() refuses before connecting for database "test"');

    process.env.TEST_MONGO_URI = TEST_URI;
    process.env.NODE_ENV = 'production';
    threw = null;
    try { await connectTestDb(); } catch (e) { threw = e; }
    check(threw instanceof TestDbGuardError && threw.code === 'PRODUCTION_ENV', 'connectTestDb() refuses before connecting under NODE_ENV=production');
    check(connectCalls.length === 0, 'mongoose.connect was never invoked by refused configurations');

    delete process.env.NODE_ENV;
    threw = null;
    try { assertTestDb(); } catch (e) { threw = e; }
    check(threw instanceof TestDbGuardError && threw.code === 'UNVERIFIED_CONNECTION', 'assertTestDb() refuses when no verified test connection exists');

    // Post-connect verification with fake connections.
    let disconnected = 0;
    threw = null;
    try { await verifyConnectedDatabase({ db: { databaseName: 'test' } }, async () => { disconnected += 1; }); } catch (e) { threw = e; }
    check(threw && threw.code === 'POST_CONNECT_DB_MISMATCH' && disconnected === 1, 'Post-connect check disconnects and fails when connected to "test"');

    threw = null;
    try { await verifyConnectedDatabase({ db: { databaseName: 'cardora' } }, async () => { disconnected += 1; }); } catch (e) { threw = e; }
    check(threw && threw.code === 'POST_CONNECT_DB_MISMATCH' && disconnected === 2, 'Post-connect check disconnects and fails when connected to "cardora"');

    threw = null;
    try { await verifyConnectedDatabase({ db: { databaseName: TEST_DB_NAME } }, async () => { disconnected += 1; }); } catch (e) { threw = e; }
    check(!threw && disconnected === 2, 'Post-connect check accepts "cardora_test"');

    // Database-user privilege check (pure function over connectionStatus roles).
    const rolesCheck = (roles) => { try { checkTestUserRoles(roles); return 'ok'; } catch (e) { return e.code; } };
    check(rolesCheck([{ role: 'readWrite', db: 'cardora_test' }]) === 'ok', 'Privilege check accepts readWrite@cardora_test only');
    check(rolesCheck([]) === 'ok', 'Privilege check accepts an unauthenticated local server (no roles)');
    check(rolesCheck([{ role: 'readWrite', db: 'cardora_test' }, { role: 'readWrite', db: 'test' }]) === 'OVER_PRIVILEGED_USER', 'Privilege check refuses an extra readWrite@test role');
    check(rolesCheck([{ role: 'readWriteAnyDatabase', db: 'admin' }]) === 'OVER_PRIVILEGED_USER', 'Privilege check refuses readWriteAnyDatabase@admin');
    check(rolesCheck([{ role: 'atlasAdmin', db: 'admin' }]) === 'OVER_PRIVILEGED_USER', 'Privilege check refuses atlasAdmin@admin');
    check(rolesCheck([{ role: 'dbOwner', db: 'cardora_test' }]) === 'OVER_PRIVILEGED_USER', 'Privilege check refuses dbOwner@cardora_test');

    // Cleanup must refuse to delete without a verified test connection.
    const originalDeleteMany = Business.deleteMany;
    let deleteCalls = 0;
    Business.deleteMany = async () => { deleteCalls += 1; return { deletedCount: 0 }; };
    try {
      const registry = createCleanupRegistry();
      registry.track(Business, new mongoose.Types.ObjectId());
      threw = null;
      try { await registry.cleanup(); } catch (e) { threw = e; }
      check(threw instanceof TestDbGuardError && deleteCalls === 0, 'Cleanup registry refuses to delete without a verified test connection');
    } finally {
      Business.deleteMany = originalDeleteMany;
    }
  } finally {
    for (const k of Object.keys(process.env)) if (!(k in savedEnv)) delete process.env[k];
    Object.assign(process.env, savedEnv);
  }

  check(mongoose.connection.readyState === 0, 'No database connection was opened during guard tests');

  console.log(`--- GUARD TESTS: ${passed} passed, ${failed} failed ---`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
