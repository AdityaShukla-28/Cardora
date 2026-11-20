const argon2 = require('argon2');
const z = require('zod');
const User = require('../models/User');
const School = require('../models/School');
const Session = require('../models/Session');
const {
  generateSessionToken,
  hashSessionToken,
  setSessionCookie,
  clearSessionCookie
} = require('../services/session.service');

// M3 (DEC-096/DEC-097): email is unique only within a business (DEC-013), so the
// login identifies the business by its existing `_id`. A missing or malformed
// businessId gets the same generic 401 as any other failed login.
const loginSchema = z.object({
  businessId: z.string().regex(/^[0-9a-fA-F]{24}$/),
  // Batch 0 (L3): bounded so oversized input is rejected before any hashing.
  email: z.string().max(254).email(),
  password: z.string().min(1).max(256)
});

// Helper for generic login error. Never reveals whether the business or the
// account exists, or which credential was wrong.
const respondGenericError = (res) => {
  return res.status(401).json({ error: 'Invalid business ID, email or password' });
};

const login = async (req, res) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return respondGenericError(res);
    }
    const { businessId, email, password } = parsed.data;

    // Business-scoped lookup on the existing unique { businessId, email } index.
    const user = await User.findOne({ businessId, email: email.toLowerCase() });
    if (!user) {
      return respondGenericError(res);
    }

    // Verify password
    const isMatch = await argon2.verify(user.passwordHash, password);
    if (!isMatch) {
      return respondGenericError(res);
    }

    // Check user status
    if (user.status !== 'active') {
      return res.status(403).json({ error: 'Account is inactive' });
    }

    // Check school status if applicable
    if (user.role === 'school_admin' || user.role === 'school_staff') {
      if (!user.schoolId) {
        return res.status(403).json({ error: 'School association missing' });
      }
      const school = await School.findById(user.schoolId);
      if (!school || school.status !== 'active') {
        return res.status(403).json({ error: 'School is inactive' });
      }
    }

    // Create session
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000); // 7 days

    // R1: a fresh random token per login (D1, D3). Only its SHA-256 hash is stored (D2).
    const token = generateSessionToken();

    await Session.create({
      userId: user._id,
      tokenHash: hashSessionToken(token),
      createdAt: now,
      expiresAt: expiresAt,
      lastActivityAt: now
    });

    // Set secure cookie carrying the raw token (shared cookie options, D8)
    setSessionCookie(res, token, expiresAt);

    // Return safe user info
    const safeUser = {
      _id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      businessId: user.businessId,
      schoolId: user.schoolId
    };

    return res.status(200).json({ user: safeUser });
  } catch (error) {
    console.error('Login error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

const getMe = async (req, res) => {
  // req.user is populated by authMiddleware
  const safeUser = {
    _id: req.user._id,
    name: req.user.name,
    email: req.user.email,
    role: req.user.role,
    businessId: req.user.businessId,
    schoolId: req.user.schoolId
  };

  return res.status(200).json({ user: safeUser });
};

const logout = async (req, res) => {
  try {
    // req.sessionId is the internal Session _id resolved by requireAuth (F9), never the raw token.
    if (req.sessionId) {
      await Session.findByIdAndDelete(req.sessionId);
    }
    clearSessionCookie(res);
    return res.status(200).json({ message: 'Logged out successfully' });
  } catch (error) {
    console.error('Logout error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

module.exports = {
  login,
  getMe,
  logout
};
