const User = require('../models/User');
const School = require('../models/School');
const Student = require('../models/Student');
const { invalidateUserSessions, invalidateSchoolSessions } = require('./session.service');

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
 * Deactivates a school and explicitly invalidates sessions for its school_admin and school_staff users.
 * @param {string|ObjectId} schoolId 
 */
const deactivateSchool = async (schoolId) => {
  const updatedSchool = await School.findByIdAndUpdate(schoolId, { status: 'inactive' }, { returnDocument: 'after' });
  if (updatedSchool) {
    await invalidateSchoolSessions(schoolId);
    await Student.updateMany({ schoolId }, { status: 'inactive' });
  }
  return updatedSchool;
};

module.exports = {
  deactivateUser,
  deactivateSchool
};
