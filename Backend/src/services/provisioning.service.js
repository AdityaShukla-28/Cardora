const argon2 = require('argon2');
const z = require('zod');
const Business = require('../models/Business');
const User = require('../models/User');
const { runInTransaction } = require('../utils/transaction');
const { AppError } = require('../utils/appError');

/**
 * R3: initial (main) Business Admin provisioning.
 *
 * Cardora has no platform-operator role and no public registration (not approved).
 * The authorized platform-level mechanism is a
 * server-side operator command run with database access
 * (`scripts/provision-business.js`). It creates the Business and its first Business
 * Admin in ONE transaction, so a business can never exist without an admin.
 */
const provisionSchema = z.object({
  businessName: z.string().trim().min(1, 'Business name is required').max(255),
  adminName: z.string().trim().min(1, 'Admin name is required').max(255),
  adminEmail: z.string().trim().max(254).email('Invalid admin email').toLowerCase(),
  adminPassword: z.string().min(8, 'Password must be at least 8 characters long').max(256, 'Password must be at most 256 characters')
});

/**
 * @returns {Promise<{ business: { _id, name }, admin: { _id, name, email, role } }>}
 *          No password or hash is ever returned.
 */
const provisionBusiness = async (input) => {
  const parsed = provisionSchema.safeParse(input || {});
  if (!parsed.success) {
    throw new AppError(400, 'INVALID_PROVISIONING_INPUT', parsed.error.issues[0].message);
  }
  const { businessName, adminName, adminEmail, adminPassword } = parsed.data;
  const passwordHash = await argon2.hash(adminPassword);

  return runInTransaction(async (session) => {
    const [business] = await Business.create([{ name: businessName }], { session });
    const [admin] = await User.create([{
      businessId: business._id,
      schoolId: null,
      role: 'business_admin',
      name: adminName,
      email: adminEmail,
      passwordHash,
      status: 'active'
    }], { session });
    return {
      business: { _id: business._id, name: business.name },
      admin: { _id: admin._id, name: admin.name, email: admin.email, role: admin.role }
    };
  });
};

module.exports = { provisionBusiness };
