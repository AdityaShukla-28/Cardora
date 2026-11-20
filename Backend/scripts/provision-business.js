/**
 * Cardora — operator command: provision a new Business and its first Business Admin (R3).
 *
 * Usage (from Backend/):
 *   CARDORA_PROVISION_PASSWORD=<initial password> \
 *     node scripts/provision-business.js --business-name "<name>" --admin-name "<name>" --admin-email <email>
 *
 * Security:
 *   - Server-side only; requires the application's database credentials (MONGO_URI).
 *     There is no HTTP endpoint and no public registration.
 *   - The password is read from the environment, never from the command line
 *     (command lines are visible in process listings and shell history), and is
 *     never printed. Only the Argon2id hash is stored.
 *   - Business and admin are created in one transaction.
 *   - The admin should change the initial password after first login once password
 *     change exists (not yet implemented; see CURRENT_STATE technical debt).
 */
require('dotenv').config({ quiet: true });
const mongoose = require('mongoose');

const argValue = (flag) => {
  const i = process.argv.indexOf(flag);
  return i > -1 ? process.argv[i + 1] : undefined;
};

async function main() {
  const input = {
    businessName: argValue('--business-name'),
    adminName: argValue('--admin-name'),
    adminEmail: argValue('--admin-email'),
    adminPassword: process.env.CARDORA_PROVISION_PASSWORD
  };
  if (!input.businessName || !input.adminName || !input.adminEmail || !input.adminPassword) {
    throw new Error('Usage: CARDORA_PROVISION_PASSWORD=... node scripts/provision-business.js --business-name <name> --admin-name <name> --admin-email <email>');
  }

  const { provisionBusiness } = require('../src/services/provisioning.service');
  await require('../db/db')();
  try {
    const result = await provisionBusiness(input);
    console.log(`Provisioned business "${result.business.name}" (${result.business._id}) with Business Admin ${result.admin.email} (${result.admin._id}).`);
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((err) => {
  console.error(err.code === 11000 ? 'Provisioning failed: duplicate email in this business.' : `Provisioning failed: ${err.message}`);
  process.exitCode = 1;
});
