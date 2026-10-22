const argon2 = require('argon2');
const z = require('zod');
const User = require('../models/User');
const School = require('../models/School');
const Session = require('../models/Session');

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1)
});

// Helper for generic login error
const respondGenericError = (res) => {
  return res.status(401).json({ error: 'Invalid email or password' });
};

const login = async (req, res) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return respondGenericError(res);
    }
    const { email, password } = parsed.data;

    // Find user
    const user = await User.findOne({ email: email.toLowerCase() });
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

    const session = await Session.create({
      userId: user._id,
      createdAt: now,
      expiresAt: expiresAt,
      lastActivityAt: now
    });

    // Set secure cookie
    res.cookie('sessionId', session._id.toString(), {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      expires: expiresAt
    });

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
    if (req.sessionId) {
      await Session.findByIdAndDelete(req.sessionId);
    }
    res.clearCookie('sessionId');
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
