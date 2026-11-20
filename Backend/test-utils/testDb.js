/**
 * Cardora — shared test database helper (R2: Database and Test Isolation).
 *
 * Every integration test suite MUST obtain its database connection through this
 * module. It is the only place in the test code base that reads a MongoDB URI.
 *
 * Guarantees:
 *   - Connects only to the dedicated test database `cardora_test`, taken from
 *     TEST_MONGO_URI. There is NO fallback to MONGO_URI or to any default URI.
 *   - Validates the URI by parsing it (never by string replacement) before any
 *     connection attempt, and re-verifies the database name after connecting.
 *   - Disables automatic index creation on the test connection.
 *   - assertTestDb() is called immediately before every destructive cleanup op.
 *   - Cleanup deletes only documents created (and tracked) by the current run.
 *   - Test HTTP servers listen on an OS-assigned port (listen(0)).
 *   - console.assert failures are counted and turn the suite's exit code non-zero.
 */

const crypto = require('crypto');
const mongoose = require('mongoose');

const TEST_DB_NAME = 'cardora_test';

// Database names that may never be used as the test database.
// `test` is the MongoDB driver default (and the current application database);
// `cardora` is the proposed future application database name.
const FORBIDDEN_DB_NAMES = new Set(['test', 'cardora', 'admin', 'local', 'config']);

// Usernames that are known application credentials and must never run tests.
const FORBIDDEN_USERNAMES = new Set(['cardora_app']);

// Connection-string options accepted on TEST_MONGO_URI (compared lower-case).
// Anything else is treated as an unexpected configuration and refused.
const ALLOWED_QUERY_OPTIONS = new Set([
  'retrywrites', 'retryreads', 'w', 'wtimeoutms', 'journal', 'appname',
  'authsource', 'authmechanism', 'tls', 'ssl', 'replicaset', 'readpreference',
  'maxpoolsize', 'minpoolsize', 'maxidletimems', 'serverselectiontimeoutms',
  'connecttimeoutms', 'sockettimeoutms', 'heartbeatfrequencyms', 'compressors',
  'directconnection',
]);

// authSource identifies where the credentials live, not where data is written.
// Atlas users authenticate against `admin`; a database-local user against cardora_test.
const ALLOWED_AUTH_SOURCES = new Set(['admin', TEST_DB_NAME]);

class TestDbGuardError extends Error {
  constructor(code, message) {
    super(`[test-db-guard] REFUSED (${code}): ${message}`);
    this.name = 'TestDbGuardError';
    this.code = code;
  }
}

const refuse = (code, message) => { throw new TestDbGuardError(code, message); };

/**
 * Strictly parses a MongoDB connection string without modifying it.
 * Never returns credentials in error messages.
 * @returns {{ scheme, username, hosts: string[], dbName: string|null, options: Map<string,string> }}
 */
function parseMongoUri(uri, label = 'URI') {
  if (typeof uri !== 'string' || uri.length === 0) {
    refuse('MALFORMED_URI', `${label} is empty or not a string.`);
  }
  if (uri !== uri.trim() || /\s/.test(uri)) {
    refuse('MALFORMED_URI', `${label} contains whitespace.`);
  }

  const match = /^(mongodb(?:\+srv)?):\/\/([^/?#]+)(\/[^?#]*)?(\?[^#]*)?$/.exec(uri);
  if (!match) {
    refuse('MALFORMED_URI', `${label} is not a valid mongodb:// or mongodb+srv:// connection string.`);
  }
  const [, scheme, authority, rawPath, rawQuery] = match;

  // Credentials: everything before the LAST '@' in the authority section.
  const at = authority.lastIndexOf('@');
  const userInfo = at >= 0 ? authority.slice(0, at) : null;
  const hostPart = at >= 0 ? authority.slice(at + 1) : authority;

  let username = null;
  if (userInfo !== null) {
    const rawUser = userInfo.split(':')[0];
    if (!rawUser) refuse('MALFORMED_URI', `${label} has an empty username.`);
    try {
      username = decodeURIComponent(rawUser);
    } catch (e) {
      refuse('MALFORMED_URI', `${label} has an invalid percent-encoded username.`);
    }
  }

  const hosts = hostPart.split(',');
  if (hosts.some((h) => !/^[A-Za-z0-9.\-_]+(:\d{1,5})?$/.test(h) && !/^\[[0-9A-Fa-f:.]+\](:\d{1,5})?$/.test(h))) {
    refuse('MALFORMED_URI', `${label} has an invalid host list.`);
  }
  if (scheme === 'mongodb+srv' && (hosts.length !== 1 || hosts[0].includes(':'))) {
    refuse('MALFORMED_URI', `${label} uses mongodb+srv with more than one host or an explicit port.`);
  }

  let dbName = null;
  if (rawPath && rawPath !== '/') {
    try {
      dbName = decodeURIComponent(rawPath.slice(1));
    } catch (e) {
      refuse('MALFORMED_URI', `${label} has an invalid percent-encoded database name.`);
    }
    if (!/^[A-Za-z0-9_-]{1,63}$/.test(dbName)) {
      refuse('MALFORMED_URI', `${label} has an invalid database name.`);
    }
  }

  const options = new Map();
  if (rawQuery && rawQuery.length > 1) {
    for (const [key, value] of new URLSearchParams(rawQuery.slice(1))) {
      const k = key.toLowerCase();
      if (options.has(k)) refuse('UNEXPECTED_CONFIG', `${label} repeats the option "${key}".`);
      options.set(k, value);
    }
  }

  return { scheme, username, hosts: hosts.map((h) => h.toLowerCase()), dbName, options };
}

/**
 * Validates the test database configuration WITHOUT connecting.
 * Pure function of the supplied environment object (defaults to process.env).
 * @returns {{ uri: string, dbName: string }}
 */
function validateTestDbConfig(env = process.env) {
  // 1. Never run against production.
  if (String(env.NODE_ENV || '').trim().toLowerCase() === 'production') {
    refuse('PRODUCTION_ENV', 'NODE_ENV is "production". Tests must never run in production.');
  }

  // 2. A dedicated TEST_MONGO_URI is mandatory. There is no fallback.
  const testUri = env.TEST_MONGO_URI;
  if (typeof testUri !== 'string' || testUri.trim() === '') {
    refuse('MISSING_TEST_URI', 'TEST_MONGO_URI is not set. There is no fallback to MONGO_URI.');
  }

  // 3. Must not be the application connection string.
  const appUri = env.MONGO_URI;
  if (typeof appUri === 'string' && appUri.trim() !== '' && testUri.trim() === appUri.trim()) {
    refuse('SAME_AS_APP_URI', 'TEST_MONGO_URI is identical to MONGO_URI.');
  }

  // 4–6. Parse and verify the database name explicitly.
  const test = parseMongoUri(testUri, 'TEST_MONGO_URI');

  if (!test.dbName) {
    refuse('MISSING_DB_NAME', `TEST_MONGO_URI does not name a database. It must end with "/${TEST_DB_NAME}".`);
  }
  if (FORBIDDEN_DB_NAMES.has(test.dbName.toLowerCase())) {
    refuse('FORBIDDEN_DB_NAME', `TEST_MONGO_URI targets the forbidden database "${test.dbName}".`);
  }
  if (test.dbName !== TEST_DB_NAME) {
    refuse('WRONG_DB_NAME', `TEST_MONGO_URI targets "${test.dbName}", expected exactly "${TEST_DB_NAME}".`);
  }

  for (const [key, value] of test.options) {
    if (!ALLOWED_QUERY_OPTIONS.has(key)) {
      refuse('UNEXPECTED_CONFIG', `TEST_MONGO_URI contains the unsupported option "${key}".`);
    }
    if (key === 'authsource' && !ALLOWED_AUTH_SOURCES.has(value)) {
      refuse('UNEXPECTED_CONFIG', `TEST_MONGO_URI authSource must be "admin" or "${TEST_DB_NAME}".`);
    }
  }

  if (test.username && FORBIDDEN_USERNAMES.has(test.username.toLowerCase())) {
    refuse('APP_CREDENTIALS', `TEST_MONGO_URI uses the application database user "${test.username}".`);
  }

  // Compare against the application connection when it is configured.
  if (typeof appUri === 'string' && appUri.trim() !== '') {
    let app;
    try {
      app = parseMongoUri(appUri, 'MONGO_URI');
    } catch (e) {
      refuse('UNEXPECTED_CONFIG', 'MONGO_URI could not be parsed, so the test target cannot be proven distinct from the application database.');
    }
    const appDbName = app.dbName || 'test'; // driver default when no database is named
    if (appDbName.toLowerCase() === test.dbName.toLowerCase()) {
      refuse('SAME_AS_APP_DB', `TEST_MONGO_URI targets the application database "${appDbName}".`);
    }
    const sameCluster = app.hosts.join(',') === test.hosts.join(',');
    if (sameCluster && app.username && test.username && app.username === test.username) {
      refuse('APP_CREDENTIALS', 'TEST_MONGO_URI reuses the application database user. Create a dedicated test user.');
    }
  }

  return { uri: testUri, dbName: test.dbName };
}

// ---------------------------------------------------------------------------
// Connection management
// ---------------------------------------------------------------------------

const guardState = { verifiedConnection: null };

/**
 * Independently verifies a live connection's database name. On mismatch the
 * connection is closed and an error is thrown.
 */
async function verifyConnectedDatabase(connection, disconnect = () => mongoose.disconnect()) {
  const actual = connection && connection.db ? connection.db.databaseName : undefined;
  if (actual !== TEST_DB_NAME) {
    try { await disconnect(); } catch (e) { /* already failing */ }
    refuse('POST_CONNECT_DB_MISMATCH', `Connected database is "${actual}", expected "${TEST_DB_NAME}". Disconnected.`);
  }
}

/**
 * Pure check of the authenticated user's roles (from the connectionStatus command).
 * Every role must be read/readWrite on cardora_test. An unauthenticated connection
 * (local development server without auth) has no roles and is allowed.
 */
function checkTestUserRoles(roles) {
  const allowed = new Set(['read', 'readWrite']);
  const offending = (roles || []).filter((r) => r.db !== TEST_DB_NAME || !allowed.has(r.role));
  if (offending.length > 0) {
    refuse('OVER_PRIVILEGED_USER',
      `The test database user has roles beyond read/readWrite on "${TEST_DB_NAME}": ` +
      offending.map((r) => `${r.role}@${r.db}`).join(', ') +
      '. Restrict the Atlas user to readWrite on cardora_test only.');
  }
}

async function verifyTestUserPrivileges(connection, disconnect = () => mongoose.disconnect()) {
  try {
    const status = await connection.db.admin().command({ connectionStatus: 1 });
    checkTestUserRoles(status.authInfo && status.authInfo.authenticatedUserRoles);
  } catch (err) {
    try { await disconnect(); } catch (e) { /* already failing */ }
    throw err;
  }
}

/**
 * Throws unless the default mongoose connection is the verified cardora_test connection.
 * Call immediately before every destructive operation.
 */
function assertTestDb() {
  validateTestDbConfig(process.env);
  const conn = mongoose.connection;
  if (guardState.verifiedConnection !== conn) {
    refuse('UNVERIFIED_CONNECTION', 'The active connection was not opened by connectTestDb().');
  }
  if (conn.readyState !== 1) {
    refuse('NOT_CONNECTED', 'The test database connection is not open.');
  }
  if (!conn.db || conn.db.databaseName !== TEST_DB_NAME || conn.name !== TEST_DB_NAME) {
    refuse('DB_MISMATCH', `Active database is "${conn.db && conn.db.databaseName}", expected "${TEST_DB_NAME}".`);
  }
}

/** Schema-declared indexes of the models exercised by the test suites. */
function testModels() {
  return [
    require('../src/models/Business'),
    require('../src/models/School'),
    require('../src/models/User'),
    require('../src/models/Session'),
    require('../src/models/Student'),
    require('../src/models/AcademicSession'),
    require('../src/models/StudentAcademicRecord'),
    require('../src/models/CustomFieldDefinition'),
    require('../src/models/CardRequirement'),
    // R5 (appended so positional destructuring elsewhere is unchanged)
    require('../src/models/StudentCustomFieldValue'),
  ];
}

const indexSignature = (key, options = {}) =>
  JSON.stringify({
    key,
    unique: !!options.unique,
    partial: options.partialFilterExpression || null,
    ttl: options.expireAfterSeconds === undefined ? null : options.expireAfterSeconds,
    // R5: a case-insensitive unique index is only equivalent with the same collation.
    collation: options.collation ? { locale: options.collation.locale, strength: options.collation.strength } : null,
  });

/**
 * Read-only: lists schema-declared indexes that do not exist in cardora_test.
 * @returns {Promise<Array<{ collection: string, key: object, options: object }>>}
 */
async function findMissingTestIndexes() {
  assertTestDb();
  const missing = [];
  for (const Model of testModels()) {
    let existing = [];
    try {
      existing = await Model.collection.listIndexes().toArray();
    } catch (e) {
      if (e.codeName !== 'NamespaceNotFound') throw e;
    }
    const present = new Set(existing.map((ix) => indexSignature(ix.key, ix)));
    for (const [key, options] of Model.schema.indexes()) {
      if (!present.has(indexSignature(key, options))) {
        missing.push({ collection: Model.collection.collectionName, key, options });
      }
    }
  }
  return missing;
}

/**
 * Opens the guarded test connection. Refuses before connecting if the
 * configuration is unsafe; verifies the database name after connecting.
 */
async function connectTestDb({ verifyIndexes = true } = {}) {
  const { uri } = validateTestDbConfig(process.env);

  if (mongoose.connection.readyState !== 0) {
    refuse('ALREADY_CONNECTED', 'A mongoose connection is already open; refusing to reuse an unverified connection.');
  }

  // Approved global policy: no automatic index creation on test connections.
  mongoose.set('autoIndex', false);
  await mongoose.connect(uri, { autoIndex: false, serverSelectionTimeoutMS: 15000 });

  await verifyConnectedDatabase(mongoose.connection);
  await verifyTestUserPrivileges(mongoose.connection);
  guardState.verifiedConnection = mongoose.connection;
  assertTestDb();

  if (verifyIndexes) {
    const missing = await findMissingTestIndexes();
    if (missing.length > 0) {
      const list = missing.map((m) => `  - ${m.collection} ${JSON.stringify(m.key)}`).join('\n');
      await disconnectTestDb();
      throw new Error(
        `[test-db-guard] cardora_test is missing ${missing.length} schema index(es) the tests depend on:\n${list}\n` +
        'Automatic index creation is disabled. Run the reviewed setup procedure:\n' +
        '  node test-utils/setupTestIndexes.js            (dry run)\n' +
        '  node test-utils/setupTestIndexes.js --apply    (create missing indexes in cardora_test only)'
      );
    }
  }
  return mongoose.connection;
}

async function disconnectTestDb() {
  guardState.verifiedConnection = null;
  if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
}

// ---------------------------------------------------------------------------
// Cleanup registry — deletes only documents owned by the current run
// ---------------------------------------------------------------------------

const idKey = (id) => String(id);

function toIds(value) {
  if (value === null || value === undefined) return [];
  if (Array.isArray(value)) return value.flatMap(toIds);
  if (typeof value === 'object' && value._id !== undefined) return [value._id];
  return [value];
}

function createCleanupRegistry() {
  const tracked = new Map(); // modelName -> { Model, ids: Map<string, ObjectId> }
  const order = [];          // registration order (parents first); deleted in reverse
  const ownership = [];      // { Model, field, Parent }

  const entry = (Model) => {
    if (!tracked.has(Model.modelName)) {
      tracked.set(Model.modelName, { Model, ids: new Map() });
      order.push(Model.modelName);
    }
    return tracked.get(Model.modelName);
  };

  const registry = {
    /** Track a document, an id, or an array of either. Returns the input for chaining. */
    track(Model, docOrId) {
      const e = entry(Model);
      for (const id of toIds(docOrId)) {
        if (!mongoose.isValidObjectId(id)) {
          console.warn(`[test-db] ignoring non-ObjectId value passed to track(${Model.modelName})`);
          continue;
        }
        const oid = id instanceof mongoose.Types.ObjectId ? id : new mongoose.Types.ObjectId(String(id));
        e.ids.set(idKey(oid), oid);
      }
      return docOrId;
    },

    /**
     * Declare that documents of `Model` whose `field` references a tracked `Parent`
     * id belong to this run (e.g. records created through the API under a test school,
     * or sessions of test users). Resolved to concrete _ids at cleanup time.
     */
    ownedBy(Model, field, Parent) {
      entry(Parent);
      entry(Model);
      ownership.push({ Model, field, Parent });
      return registry;
    },

    idsFor(Model) {
      const e = tracked.get(Model.modelName);
      return e ? [...e.ids.values()] : [];
    },

    /** Resolve ownership rules to concrete ids (read-only queries). */
    async resolve() {
      let changed = true;
      let passes = 0;
      while (changed && passes < 10) {
        changed = false;
        passes += 1;
        for (const { Model, field, Parent } of ownership) {
          const parentIds = registry.idsFor(Parent);
          if (parentIds.length === 0) continue;
          const children = await Model.find({ [field]: { $in: parentIds } }, { _id: 1 }).lean();
          const e = entry(Model);
          for (const c of children) {
            if (!e.ids.has(idKey(c._id))) {
              e.ids.set(idKey(c._id), c._id);
              changed = true;
            }
          }
        }
      }
    },

    /** Delete every tracked document by exact _id. Children before parents. */
    async cleanup() {
      await registry.resolve();
      const summary = {};
      for (const name of [...order].reverse()) {
        const { Model, ids } = tracked.get(name);
        if (ids.size === 0) continue;
        assertTestDb(); // immediate guard before each destructive operation
        const result = await Model.deleteMany({ _id: { $in: [...ids.values()] } });
        summary[name] = result.deletedCount;
        ids.clear();
      }
      return summary;
    },
  };
  return registry;
}

/** Standard ownership graph for Cardora test data. */
function registerCardoraOwnership(registry) {
  const [Business, School, User, Session, Student, AcademicSession, StudentAcademicRecord, CustomFieldDefinition, CardRequirement, StudentCustomFieldValue] = testModels();
  registry
    .ownedBy(School, 'businessId', Business)
    .ownedBy(User, 'businessId', Business)
    .ownedBy(User, 'schoolId', School)
    .ownedBy(Student, 'schoolId', School)
    .ownedBy(AcademicSession, 'schoolId', School)
    .ownedBy(CustomFieldDefinition, 'schoolId', School)
    .ownedBy(CardRequirement, 'schoolId', School)
    .ownedBy(StudentAcademicRecord, 'schoolId', School)
    .ownedBy(StudentAcademicRecord, 'studentId', Student)
    .ownedBy(StudentCustomFieldValue, 'schoolId', School)
    .ownedBy(StudentCustomFieldValue, 'studentId', Student)
    .ownedBy(Session, 'userId', User);
  return registry;
}

// ---------------------------------------------------------------------------
// Run identity, HTTP servers, assertion tracking and suite runner
// ---------------------------------------------------------------------------

function createRunId() {
  return `r${Date.now().toString(36)}${crypto.randomBytes(3).toString('hex')}`;
}

async function startTestServer(app) {
  return new Promise((resolve, reject) => {
    const server = app.listen(0, '127.0.0.1');
    server.once('error', reject);
    server.once('listening', () => {
      const { port } = server.address();
      resolve({ server, port, baseUrl: `http://127.0.0.1:${port}` });
    });
  });
}

async function closeTestServer(server) {
  if (!server || !server.listening) return;
  if (server.closeAllConnections) server.closeAllConnections();
  await new Promise((resolve) => server.close(() => resolve()));
}

function trackAssertions() {
  const original = console.assert;
  const state = { total: 0, failures: [] };
  console.assert = (condition, ...message) => {
    state.total += 1;
    if (!condition) {
      state.failures.push(message.join(' '));
      original.call(console, condition, ...message);
    }
  };
  state.restore = () => { console.assert = original; };
  return state;
}

/**
 * Runs a test suite with guarded setup and guaranteed cleanup.
 *
 * @param {string} name
 * @param {(ctx) => Promise<void>} body
 * @param {{ db?: boolean }} options  db:false asserts the suite never opens a database connection.
 *
 * ctx = { runId, tag(label), email(local, domain), registry, startServer(app), Models }
 */
async function runSuite(name, body, { db = true } = {}) {
  const runId = createRunId();
  const assertions = trackAssertions();
  const servers = [];
  const registry = createCleanupRegistry();
  let error = null;
  let cleanupSummary = null;

  const ctx = {
    runId,
    tag: (label) => `${label} [${runId}]`,
    email: (local, domain = 'cardora-test.example') => `${local}.${runId}@${domain}`.toLowerCase(),
    registry,
    async startServer(app) {
      const s = await startTestServer(app);
      servers.push(s.server);
      return s;
    },
  };

  try {
    if (db) {
      await connectTestDb();
      registerCardoraOwnership(registry);
      console.log(`[test-db] ${name}: connected to "${mongoose.connection.db.databaseName}" (run ${runId})`);
    } else if (mongoose.connection.readyState !== 0) {
      refuse('UNEXPECTED_CONNECTION', `${name} is a no-database suite but a connection is open.`);
    }
    await body(ctx);
  } catch (err) {
    error = err;
  } finally {
    for (const s of servers) {
      try { await closeTestServer(s); } catch (e) { /* ignore */ }
    }
    if (db && guardState.verifiedConnection) {
      try {
        cleanupSummary = await registry.cleanup();
        console.log(`[test-db] ${name}: cleanup removed test-owned documents ${JSON.stringify(cleanupSummary)}`);
      } catch (e) {
        console.error(`[test-db] ${name}: CLEANUP FAILED`, e);
        error = error || e;
      }
      try { await disconnectTestDb(); } catch (e) { /* ignore */ }
    }
    if (!db && mongoose.connection.readyState !== 0) {
      error = error || new Error(`${name} unexpectedly opened a database connection.`);
    }
    assertions.restore();
  }

  if (error) console.error(`[test] ${name}: ERROR`, error);
  const failed = !!error || assertions.failures.length > 0;
  console.log(
    `[test] ${name}: ${failed ? 'FAIL' : 'PASS'} — ${assertions.total} assertion(s), ` +
    `${assertions.failures.length} failed${error ? ', run aborted with an error' : ''}`
  );
  // Let the event loop drain naturally (an immediate process.exit() while sockets are
  // still closing trips a libuv assertion on Windows). The unref'd timer only forces
  // the exit if some handle keeps the process alive.
  process.exitCode = failed ? 1 : 0;
  setTimeout(() => process.exit(process.exitCode), 10000).unref();
}

module.exports = {
  TEST_DB_NAME,
  TestDbGuardError,
  parseMongoUri,
  validateTestDbConfig,
  verifyConnectedDatabase,
  checkTestUserRoles,
  verifyTestUserPrivileges,
  connectTestDb,
  disconnectTestDb,
  assertTestDb,
  findMissingTestIndexes,
  testModels,
  createCleanupRegistry,
  registerCardoraOwnership,
  createRunId,
  startTestServer,
  closeTestServer,
  runSuite,
};
