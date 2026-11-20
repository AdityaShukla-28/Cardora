const crypto = require('crypto');
const Session = require('../models/Session');
const User = require('../models/User');

// ---------------------------------------------------------------------------
// R1 — Session token security (D1, D2, D8, D11, U2)
// ---------------------------------------------------------------------------

const SESSION_COOKIE_NAME = 'sessionId';           // D11: name unchanged
const SESSION_TOKEN_BYTES = 32;                     // D1: 32 random bytes
const SESSION_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/; // D1: base64url, no padding
const TOKEN_HASH_PATTERN = /^[0-9a-f]{64}$/;        // D2: SHA-256 lowercase hex

/**
 * Generates a new raw session token. The raw value is only ever placed in the
 * session cookie; it must never be stored or logged.
 */
const generateSessionToken = () => crypto.randomBytes(SESSION_TOKEN_BYTES).toString('base64url');

const isValidSessionTokenFormat = (value) => typeof value === 'string' && SESSION_TOKEN_PATTERN.test(value);

/**
 * SHA-256 hex digest of a format-valid raw token (D2). Throws on invalid input
 * so that a hash is never derived from an unvalidated value.
 */
const hashSessionToken = (token) => {
  if (!isValidSessionTokenFormat(token)) {
    throw new Error('Invalid session token format');
  }
  return crypto.createHash('sha256').update(token, 'utf8').digest('hex');
};

/**
 * Resolves the session for a raw token by hash lookup.
 * S10 / U2: the query only ever runs with a 64-character hex digest computed from
 * a format-valid token — never with null, undefined, an empty value or a raw value.
 */
const findSessionByToken = async (token) => {
  if (!isValidSessionTokenFormat(token)) return null;
  const tokenHash = hashSessionToken(token);
  if (typeof tokenHash !== 'string' || !TOKEN_HASH_PATTERN.test(tokenHash)) return null;
  return Session.findOne({ tokenHash });
};

/**
 * D8: the single source of options for setting AND clearing the session cookie.
 * Flag values are the approved ones (DEC-025): HttpOnly, SameSite=Lax, Secure in production.
 */
const sessionCookieOptions = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax',
  path: '/'
});

const setSessionCookie = (res, token, expiresAt) => {
  res.cookie(SESSION_COOKIE_NAME, token, { ...sessionCookieOptions(), expires: expiresAt });
};

const clearSessionCookie = (res) => {
  res.clearCookie(SESSION_COOKIE_NAME, sessionCookieOptions());
};

// ---------------------------------------------------------------------------
// Session invalidation (unchanged behavior: DEC-029, DEC-030, DEC-046)
// ---------------------------------------------------------------------------

/**
 * Immediately invalidates all active sessions for a specific user.
 * @param {string|ObjectId} userId
 */
const invalidateUserSessions = async (userId) => {
  try {
    await Session.deleteMany({ userId });
  } catch (error) {
    console.error(`Failed to invalidate sessions for user ${userId}:`, error);
    throw error;
  }
};

/**
 * Immediately invalidates all active sessions for School Admins and School Staff
 * belonging to a specific school. Does not affect Business Admin sessions.
 * @param {string|ObjectId} schoolId
 */
const invalidateSchoolSessions = async (schoolId) => {
  try {
    // Find all users belonging to this school
    const users = await User.find({ schoolId }, '_id role');

    // As a defense-in-depth measure, ensure we only target school roles,
    // though business_admin should have schoolId = null anyway.
    const schoolUserIds = users
      .filter(user => user.role === 'school_admin' || user.role === 'school_staff')
      .map(user => user._id);

    if (schoolUserIds.length > 0) {
      await Session.deleteMany({ userId: { $in: schoolUserIds } });
    }
  } catch (error) {
    console.error(`Failed to invalidate sessions for school ${schoolId}:`, error);
    throw error;
  }
};

module.exports = {
  SESSION_COOKIE_NAME,
  generateSessionToken,
  isValidSessionTokenFormat,
  hashSessionToken,
  findSessionByToken,
  sessionCookieOptions,
  setSessionCookie,
  clearSessionCookie,
  invalidateUserSessions,
  invalidateSchoolSessions
};
