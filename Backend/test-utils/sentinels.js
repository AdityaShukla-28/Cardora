/**
 * Cardora — sentinel verification for test isolation (R2, verification Step 4).
 *
 * Creates "sentinel" documents in cardora_test that do NOT belong to any test run,
 * in every collection the suites touch. Several sentinels deliberately reuse the
 * names / emails / patterns that the OLD cleanup code deleted (e.g. "Test Business",
 * "admin@bus.com", "TestStu", "tu_user_", "@acad.com"), so a regression to broad
 * cleanup would destroy them.
 *
 * Usage (from Backend/):
 *   node test-utils/sentinels.js create    Insert sentinels, write manifest (ids + fingerprints).
 *   node test-utils/sentinels.js verify    Confirm every sentinel still exists and is unchanged.
 *   node test-utils/sentinels.js remove    Delete exactly the sentinel ids from the manifest.
 *
 * Options:  --manifest <path>  (default: <os tmpdir>/cardora-test-sentinels.json)
 */
require('dotenv').config({ quiet: true });
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { connectTestDb, disconnectTestDb, assertTestDb, testModels } = require('./testDb');
const { generateSessionToken, hashSessionToken } = require('../src/services/session.service');

const [Business, School, User, Session, Student, AcademicSession, StudentAcademicRecord, CustomFieldDefinition, CardRequirement] = testModels();
const MODELS = { Business, School, User, Session, Student, AcademicSession, StudentAcademicRecord, CustomFieldDefinition, CardRequirement };

const argIndex = process.argv.indexOf('--manifest');
const MANIFEST = argIndex > -1 ? process.argv[argIndex + 1] : path.join(os.tmpdir(), 'cardora-test-sentinels.json');

const fingerprint = (doc) => crypto.createHash('sha256').update(JSON.stringify(doc)).digest('hex');

async function create() {
  if (fs.existsSync(MANIFEST)) throw new Error(`Manifest already exists at ${MANIFEST}. Verify or remove the existing sentinels first.`);
  const tag = crypto.randomBytes(4).toString('hex');
  const created = [];
  const add = async (Model, data) => {
    assertTestDb();
    const doc = await Model.create(data);
    created.push({ model: Model.modelName, id: String(doc._id) });
    return doc;
  };

  // Names below intentionally match the patterns the pre-R2 cleanup deleted.
  const bizA = await add(Business, { name: 'Test Business' });
  const bizB = await add(Business, { name: 'TU Business SENTINEL' });
  const schoolA = await add(School, { name: 'Acad School 1', businessId: bizA._id, status: 'active' });
  const schoolB = await add(School, { name: 'Test School 1', businessId: bizB._id, status: 'active' });

  const passwordHash = '$argon2id$sentinel-not-a-real-hash';
  const userA = await add(User, { businessId: bizA._id, role: 'business_admin', name: 'Sentinel BA', email: 'admin@bus.com', passwordHash });
  await add(User, { businessId: bizA._id, schoolId: schoolA._id, role: 'school_admin', name: 'Sentinel SA', email: 'ba1@acad.com', passwordHash });
  await add(User, { businessId: bizB._id, schoolId: schoolB._id, role: 'school_staff', name: 'Sentinel SS', email: 'tu_user_sentinel@school.com', passwordHash });
  await add(User, { businessId: bizB._id, role: 'business_admin', name: 'Sentinel BA2', email: 'ba1@rec.com', passwordHash });

  const farFuture = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  // R1 (D12, U5): newly created session sentinels carry a valid token hash; the raw token is
  // random, never persisted, and discarded. The pre-R1 hashless sentinel is never touched.
  await add(Session, { userId: userA._id, tokenHash: hashSessionToken(generateSessionToken()), lastActivityAt: new Date(), expiresAt: farFuture });

  const student = await add(Student, {
    schoolId: schoolA._id, cardoraStudentId: `SENTINEL-${tag}`, schoolStudentId: 'SENTINEL-1',
    firstName: 'TestStu Sentinel', dateOfBirth: new Date('2010-01-01'), primaryContactName: 'Sentinel',
    primaryContactPhone: '1234567890', address: 'Sentinel Address', email: 's1@recstudent.com',
  });
  const acad = await add(AcademicSession, { schoolId: schoolA._id, session: '2026-27', status: 'active' });
  await add(StudentAcademicRecord, { schoolId: schoolA._id, studentId: student._id, academicSessionId: acad._id, classGrade: '10', section: 'A', rollNumber: '1' });
  const cfd = await add(CustomFieldDefinition, { schoolId: schoolA._id, name: 'Blood Group', type: 'select', status: 'active' });
  await add(CardRequirement, {
    schoolId: schoolA._id, name: 'Standard ID Card', status: 'active',
    requiredFields: [{ source: 'custom', customFieldDefinitionId: cfd._id, required: true }],
  });

  const entries = [];
  for (const c of created) {
    const doc = await MODELS[c.model].findById(c.id).lean();
    entries.push({ ...c, fingerprint: fingerprint(doc) });
  }
  fs.writeFileSync(MANIFEST, JSON.stringify({ createdAt: new Date().toISOString(), database: 'cardora_test', entries }, null, 2));
  console.log(`[sentinels] Created ${entries.length} sentinel documents in cardora_test.`);
  for (const e of entries) console.log(`  ${e.model.padEnd(22)} ${e.id}`);
  console.log(`[sentinels] Manifest: ${MANIFEST}`);
}

function readManifest() {
  if (!fs.existsSync(MANIFEST)) throw new Error(`No sentinel manifest at ${MANIFEST}. Run "create" first.`);
  return JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
}

async function verify() {
  const { entries } = readManifest();
  let ok = 0;
  const problems = [];
  for (const e of entries) {
    const doc = await MODELS[e.model].findById(e.id).lean();
    if (!doc) problems.push(`${e.model} ${e.id}: MISSING`);
    else if (fingerprint(doc) !== e.fingerprint) problems.push(`${e.model} ${e.id}: MODIFIED`);
    else ok += 1;
  }
  console.log(`[sentinels] ${ok}/${entries.length} sentinel documents intact.`);
  for (const p of problems) console.error(`  ${p}`);
  if (problems.length) process.exitCode = 1;
}

async function remove() {
  const { entries } = readManifest();
  const byModel = {};
  for (const e of entries) (byModel[e.model] = byModel[e.model] || []).push(e.id);
  for (const [model, ids] of Object.entries(byModel)) {
    assertTestDb();
    const r = await MODELS[model].deleteMany({ _id: { $in: ids } });
    console.log(`  ${model}: removed ${r.deletedCount}/${ids.length}`);
  }
  fs.unlinkSync(MANIFEST);
  console.log('[sentinels] Sentinels removed and manifest deleted.');
}

async function main() {
  const cmd = process.argv[2];
  const actions = { create, verify, remove };
  if (!actions[cmd]) {
    console.error('Usage: node test-utils/sentinels.js <create|verify|remove> [--manifest <path>]');
    process.exit(2);
  }
  await connectTestDb({ verifyIndexes: cmd !== 'remove' });
  try {
    await actions[cmd]();
  } finally {
    await disconnectTestDb();
  }
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
