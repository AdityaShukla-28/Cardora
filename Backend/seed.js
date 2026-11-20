/**
 * DEVELOPMENT-ONLY demo seed (security finding H3).
 *
 * Creates the "Demo Business" and its demo Business Admin with a publicly known
 * password. It must never run against production, and never silently:
 *   - refuses when NODE_ENV=production
 *   - refuses unless the explicit `--demo` flag is given
 *   - only ever attaches the demo admin to a business named "Demo Business"
 *     (never to an arbitrary existing business)
 *
 * Usage (development only):  node seed.js --demo
 * Real businesses are provisioned with `node scripts/provision-business.js` (R3).
 */
require('dotenv').config({ quiet: true });

const DEMO_BUSINESS_NAME = 'Demo Business';
const DEMO_EMAIL = 'admin@demo.com';
const DEMO_PASSWORD = 'password123';

class DemoSeedRefusedError extends Error {}

/** Throws unless demo seeding is explicitly requested outside production. */
function assertDemoSeedAllowed({ env = process.env, argv = process.argv } = {}) {
  if (String(env.NODE_ENV || '').toLowerCase() === 'production') {
    throw new DemoSeedRefusedError('Refusing to seed demo credentials: NODE_ENV is "production".');
  }
  if (!argv.includes('--demo')) {
    throw new DemoSeedRefusedError('Refusing to seed demo credentials without the explicit --demo flag (development only).');
  }
}

async function seed() {
  // Guard first: nothing is loaded or connected before this check passes.
  assertDemoSeedAllowed();

  const argon2 = require('argon2');
  const mongoose = require('mongoose');
  const Business = require('./src/models/Business');
  const User = require('./src/models/User');
  await require('./db/db')();

  try {
    let business = await Business.findOne({ name: DEMO_BUSINESS_NAME });
    if (!business) {
      business = await Business.create({ name: DEMO_BUSINESS_NAME });
    }

    const admin = await User.findOne({ businessId: business._id, email: DEMO_EMAIL });
    if (!admin) {
      const passwordHash = await argon2.hash(DEMO_PASSWORD);
      await User.create({
        businessId: business._id,
        role: 'business_admin',
        name: 'Demo Admin',
        email: DEMO_EMAIL,
        passwordHash,
        status: 'active'
      });
      console.log(`Created development demo admin ${DEMO_EMAIL} (known password; development only).`);
    } else {
      console.log('Demo admin already exists');
    }
  } finally {
    await mongoose.disconnect();
  }
}

if (require.main === module) {
  seed().catch((err) => {
    console.error(err instanceof DemoSeedRefusedError ? err.message : err);
    process.exitCode = 1;
  });
}

module.exports = { assertDemoSeedAllowed, DemoSeedRefusedError };
