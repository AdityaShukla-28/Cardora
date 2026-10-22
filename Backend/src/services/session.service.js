const Session = require('../models/Session');
const User = require('../models/User');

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
  invalidateUserSessions,
  invalidateSchoolSessions
};
