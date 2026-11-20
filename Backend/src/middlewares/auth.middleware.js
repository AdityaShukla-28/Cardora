const Session = require('../models/Session');
const User = require('../models/User');
const School = require('../models/School');
const z = require('zod');
const {
  SESSION_COOKIE_NAME,
  isValidSessionTokenFormat,
  findSessionByToken,
  clearSessionCookie
} = require('../services/session.service');

const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid ObjectId format');

const requireAuth = async (req, res, next) => {
  try {
    // R1: the cookie carries a raw random token (D1). It is never logged or stored.
    const token = req.cookies[SESSION_COOKIE_NAME];

    if (!token) {
      return res.status(401).json({ error: 'Unauthorized: No session' });
    }

    // Reject malformed values (incl. legacy ObjectId cookies) before any DB query (DEC-028, D10)
    if (!isValidSessionTokenFormat(token)) {
      clearSessionCookie(res);
      return res.status(400).json({ error: 'Bad Request: Invalid session ID format' });
    }

    // Hash lookup with S10 safeguards (D2, U2)
    const session = await findSessionByToken(token);
    if (!session) {
      clearSessionCookie(res);
      return res.status(401).json({ error: 'Unauthorized: Invalid session' });
    }

    // From here on the session is addressed only by its internal _id (F9)
    const sessionId = session._id;
    const now = new Date();

    // Check absolute expiry
    if (now > session.expiresAt) {
      await Session.findByIdAndDelete(sessionId);
      clearSessionCookie(res);
      return res.status(401).json({ error: 'Unauthorized: Session expired' });
    }

    // Check idle timeout (2 hours)
    const twoHoursMs = 2 * 60 * 60 * 1000;
    if (now - session.lastActivityAt > twoHoursMs) {
      await Session.findByIdAndDelete(sessionId);
      clearSessionCookie(res);
      return res.status(401).json({ error: 'Unauthorized: Session idle timeout' });
    }

    // Resolve User
    const user = await User.findById(session.userId);
    if (!user || user.status !== 'active') {
      await Session.findByIdAndDelete(sessionId);
      clearSessionCookie(res);
      return res.status(401).json({ error: 'Unauthorized: User inactive or not found' });
    }

    // For school users, check if school is active
    if (user.role === 'school_admin' || user.role === 'school_staff') {
      if (!user.schoolId) {
        // D7: clean up like every other rejection path
        await Session.findByIdAndDelete(sessionId);
        clearSessionCookie(res);
        return res.status(401).json({ error: 'Unauthorized: School association missing' });
      }
      const school = await School.findById(user.schoolId);
      if (!school || school.status !== 'active') {
        await Session.findByIdAndDelete(sessionId);
        clearSessionCookie(res);
        return res.status(401).json({ error: 'Unauthorized: School inactive' });
      }
      req.school = school;
    }

    // Update lastActivityAt asynchronously
    Session.findByIdAndUpdate(sessionId, { lastActivityAt: now }).catch(err => {
      console.error('Failed to update session activity:', err);
    });

    req.user = user;
    req.sessionId = sessionId;
    next();
  } catch (error) {
    console.error('Auth middleware error:', error);
    res.status(500).json({ error: 'Internal server error during authentication' });
  }
};

const authorizeRoles = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Forbidden: Insufficient permissions' });
    }
    next();
  };
};

const requireSchoolAccess = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  
  const targetSchoolId = req.params.schoolId || req.body.schoolId || req.query.schoolId;
  
  if (targetSchoolId) {
    const parsedTarget = objectIdSchema.safeParse(targetSchoolId);
    if (!parsedTarget.success) {
      return res.status(400).json({ error: 'Bad Request: Invalid school ID format' });
    }
  }
  
  if (req.user.role === 'business_admin') {
    // Business admin can access any school under their business
    // (Assuming the target school actually belongs to this business - 
    // real business logic should check School.businessId === req.user.businessId, 
    // but for basic access we let it pass or check it explicitly)
    return next();
  }
  
  // School Admin and School Staff can only access their own school
  if (!targetSchoolId || req.user.schoolId.toString() !== targetSchoolId.toString()) {
    return res.status(403).json({ error: 'Forbidden: Cross-school access rejected' });
  }
  
  next();
};

module.exports = {
  requireAuth,
  authorizeRoles,
  requireSchoolAccess
};
