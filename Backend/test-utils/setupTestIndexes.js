/**
 * Cardora — explicit, reviewed index setup for the TEST database only (R2).
 *
 * Automatic index creation is disabled on every connection. The integration
 * tests rely on schema-declared unique / partial-unique indexes (duplicate
 * detection returns 409, one-active-per-school rules, etc.), so cardora_test
 * must have them created deliberately.
 *
 * Usage (from Backend/):
 *   node test-utils/setupTestIndexes.js           Dry run: list missing indexes. No writes.
 *   node test-utils/setupTestIndexes.js --apply   Create ONLY the missing indexes in cardora_test.
 *
 * Safety:
 *   - Connects through the shared guard (TEST_MONGO_URI → cardora_test only).
 *   - Uses collection.createIndex() per missing index. Never syncIndexes(),
 *     never dropIndex(), never touches the application database.
 */
require('dotenv').config({ quiet: true });
const {
  connectTestDb,
  disconnectTestDb,
  assertTestDb,
  findMissingTestIndexes,
  testModels,
} = require('./testDb');

async function main() {
  const apply = process.argv.includes('--apply');
  await connectTestDb({ verifyIndexes: false });
  try {
    const missing = await findMissingTestIndexes();
    if (missing.length === 0) {
      console.log('[setup-test-indexes] cardora_test already has every schema-declared index. Nothing to do.');
      return;
    }
    console.log(`[setup-test-indexes] ${missing.length} missing index(es) in cardora_test:`);
    for (const m of missing) console.log(`  - ${m.collection} ${JSON.stringify(m.key)} ${JSON.stringify(m.options)}`);

    if (!apply) {
      console.log('[setup-test-indexes] Dry run only. Re-run with --apply to create them in cardora_test.');
      return;
    }

    const byCollection = new Map(testModels().map((M) => [M.collection.collectionName, M]));
    for (const m of missing) {
      const Model = byCollection.get(m.collection);
      const { background, ...options } = m.options; // `background` is ignored by MongoDB 4.2+
      assertTestDb();
      const name = await Model.collection.createIndex(m.key, options);
      console.log(`  created ${m.collection}.${name}`);
    }
    const remaining = await findMissingTestIndexes();
    console.log(`[setup-test-indexes] Done. Missing after apply: ${remaining.length}.`);
    if (remaining.length > 0) process.exitCode = 1;
  } finally {
    await disconnectTestDb();
  }
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
