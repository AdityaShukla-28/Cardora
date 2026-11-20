const Business = require('../models/Business');
const User = require('../models/User');
const School = require('../models/School');
const Student = require('../models/Student');
const Session = require('../models/Session');
const { invalidateUserSessions, invalidateSchoolSessions } = require('./session.service');
const { runInTransaction, isTransientTransactionError } = require('../utils/transaction');
const { AppError } = require('../utils/appError');

/**
 * Deactivates a user and explicitly invalidates their sessions.
 * @param {string|ObjectId} userId 
 */
const deactivateUser = async (userId) => {
  const updatedUser = await User.findByIdAndUpdate(userId, { status: 'inactive' }, { returnDocument: 'after' });
  if (updatedUser) {
    await invalidateUserSessions(userId);
  }
  return updatedUser;
};

/**
 * R3: deactivates an ACTIVE Business Admin while guaranteeing that the business
 * keeps at least one active Business Admin (this also covers self-deactivation).
 *
 * Atomicity: one transaction that
 *   1. increments the owning Business document's `__v`. Every concurrent Business
 *      Admin deactivation in the same business writes this same document, so
 *      concurrent transactions conflict (WriteConflict) instead of each reading a
 *      stale "another admin remains" count (write skew). The loser is retried;
 *   2. deactivates the target only if it is still an active Business Admin of
 *      this business;
 *   3. counts the remaining active Business Admins and aborts if none remain;
 *   4. deletes the target's sessions.
 *
 * @param {ObjectId|string} userId
 * @param {ObjectId|string} businessId
 * @param {{ beforeCommit?: () => Promise<void>, onRetry?: (attempt, err) => void }} [hooks]
 *        Test-only synchronization points (barrier tests); never exposed over HTTP.
 * @returns {Promise<User|null>} the deactivated user, or null if no such active Business Admin.
 */
const deactivateBusinessAdmin = async (userId, businessId, hooks = {}) => {
  try {
    return await runInTransaction(async (session) => {
      const lock = await Business.updateOne({ _id: businessId }, { $inc: { __v: 1 } }, { session });
      if (lock.matchedCount !== 1) return null;

      const user = await User.findOneAndUpdate(
        { _id: userId, businessId, role: 'business_admin', status: 'active' },
        { $set: { status: 'inactive' }, $inc: { __v: 1 } },
        { returnDocument: 'after', session }
      );
      if (!user) return null;

      const remaining = await User.countDocuments(
        { businessId, role: 'business_admin', status: 'active' },
        { session }
      );
      if (remaining < 1) {
        throw new AppError(409, 'LAST_ACTIVE_BUSINESS_ADMIN',
          'The last active Business Admin of a business cannot be deactivated');
      }

      await Session.deleteMany({ userId: user._id }, { session });
      if (hooks.beforeCommit) await hooks.beforeCommit();
      return user;
    }, { maxAttempts: 10, onRetry: hooks.onRetry });
  } catch (err) {
    if (isTransientTransactionError(err)) {
      throw new AppError(409, 'CONCURRENT_UPDATE', 'A concurrent update conflict occurred. Please retry.');
    }
    throw err;
  }
};

/**
 * Deactivates a school and explicitly invalidates sessions for its school_admin and school_staff users.
 * @param {string|ObjectId} schoolId 
 */
const deactivateSchool = async (schoolId) => {
  const updatedSchool = await School.findByIdAndUpdate(schoolId, { status: 'inactive' }, { returnDocument: 'after' });
  if (updatedSchool) {
    await invalidateSchoolSessions(schoolId);
    // R4: bulk status change increments __v so edits based on older versions are rejected.
    await Student.updateMany({ schoolId }, { $set: { status: 'inactive' }, $inc: { __v: 1 } });
  }
  return updatedSchool;
};

module.exports = {
  deactivateUser,
  deactivateBusinessAdmin,
  deactivateSchool
};
