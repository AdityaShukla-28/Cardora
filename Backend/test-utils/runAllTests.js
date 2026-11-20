/**
 * Cardora — unified regression runner (`npm test`).
 *
 * Runs every approved suite sequentially, each in its own Node process, so the
 * R2 guards (testDb.js) apply to every suite exactly as when it is run alone.
 *
 * A suite counts as PASSED only if BOTH hold:
 *   - its process exits with code 0, and
 *   - it printed its own verdict line `[test] <suite>: PASS`.
 * A suite that is missing, crashes, times out or prints no verdict is FAILED.
 * Nothing is skipped silently: the list below is explicit and every entry is run.
 *
 * Usage (from Backend/):
 *   npm test                       all suites
 *   npm test -- test-user test-r3  only the named suites (still verdict-checked)
 */
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const SUITES = [
  // R2 guard self-test (no database)
  'test-guard',
  // Phases 1–6
  'test-auth',
  'test-invalidation',
  'test-school',
  'test-user',
  'test-student',
  'test-academic-session',
  'test-student-academic-record',
  'test-card-requirement',
  'test-objectId',
  // R1
  'test-session-token',
  // Security remediation (H1, L1, H3, M3) and R-series
  'test-security',
  'test-security-foundation',
  'test-login-business',
  'test-business-admin',
  'test-concurrency',
  'test-custom-fields',
  'test-student-search',
];

const SUITE_TIMEOUT_MS = 5 * 60 * 1000;
const backendDir = path.resolve(__dirname, '..');

function runOne(name) {
  return new Promise((resolve) => {
    const file = path.join(backendDir, `${name}.js`);
    if (!fs.existsSync(file)) {
      resolve({ name, status: 'FAIL', reason: 'suite file not found', exitCode: null });
      return;
    }
    const started = Date.now();
    const child = spawn(process.execPath, [file], { cwd: backendDir, env: process.env, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    const onData = (stream) => (chunk) => { out += chunk; stream.write(chunk); };
    child.stdout.on('data', onData(process.stdout));
    child.stderr.on('data', onData(process.stderr));
    const timer = setTimeout(() => { child.kill(); }, SUITE_TIMEOUT_MS);
    child.on('close', (exitCode) => {
      clearTimeout(timer);
      let verdict = out.match(new RegExp(`\\[test\\] ${name}: (PASS|FAIL) — (\\d+) assertion\\(s\\), (\\d+) failed`));
      // test-guard (R2, no database) prints its own summary line instead of the runSuite verdict.
      const guard = name === 'test-guard' && out.match(/--- GUARD TESTS: (\d+) passed, (\d+) failed ---/);
      if (!verdict && guard) {
        const failedCount = Number(guard[2]);
        verdict = [null, failedCount === 0 ? 'PASS' : 'FAIL', String(Number(guard[1]) + failedCount), String(failedCount)];
      }
      const passed = exitCode === 0 && verdict && verdict[1] === 'PASS';
      resolve({
        name,
        status: passed ? 'PASS' : 'FAIL',
        assertions: verdict ? Number(verdict[2]) : null,
        failedAssertions: verdict ? Number(verdict[3]) : null,
        exitCode,
        seconds: Math.round((Date.now() - started) / 1000),
        reason: passed ? '' : (!verdict ? 'no verdict line printed' : `verdict ${verdict[1]}, exit ${exitCode}`),
      });
    });
  });
}

(async () => {
  const requested = process.argv.slice(2).map((s) => s.replace(/\.js$/, ''));
  const unknown = requested.filter((s) => !SUITES.includes(s));
  if (unknown.length) {
    console.error(`[runner] Unknown suite(s): ${unknown.join(', ')}`);
    process.exitCode = 1;
    return;
  }
  const list = requested.length ? requested : SUITES;
  const results = [];
  for (const name of list) {
    console.log(`\n[runner] ===== ${name} =====`);
    results.push(await runOne(name));
  }
  console.log('\n[runner] ===== SUMMARY =====');
  let total = 0;
  for (const r of results) {
    total += r.assertions || 0;
    console.log(`[runner] ${r.status}  ${r.name.padEnd(30)} ${r.assertions === null ? '-' : r.assertions} assertion(s)` +
      `${r.reason ? `  (${r.reason})` : ''}`);
  }
  const failed = results.filter((r) => r.status !== 'PASS');
  console.log(`[runner] ${results.length - failed.length}/${results.length} suites passed; ${total} assertions executed.`);
  process.exitCode = failed.length ? 1 : 0;
})();
