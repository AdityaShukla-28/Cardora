const AcademicSession = require('../models/AcademicSession');
const School = require('../models/School');

const createSession = async (schoolId, sessionValue, status = 'active') => {
  const session = new AcademicSession({ schoolId, session: sessionValue, status });
  return await session.save();
};

const getSessions = async (allowedSchoolIds) => {
  return await AcademicSession.find({ schoolId: { $in: allowedSchoolIds } }).sort({ createdAt: -1 });
};

const getSessionByIdAndScope = async (sessionId, allowedSchoolIds) => {
  return await AcademicSession.findOne({ _id: sessionId, schoolId: { $in: allowedSchoolIds } });
};

const updateSession = async (sessionId, allowedSchoolIds, updates) => {
  // Explicitly prevent critical fields from being updated via normal PATCH
  delete updates.schoolId;
  delete updates.status;
  delete updates._id;

  return await AcademicSession.findOneAndUpdate(
    { _id: sessionId, schoolId: { $in: allowedSchoolIds } },
    { $set: updates },
    { returnDocument: 'after' }
  );
};

const activateSession = async (sessionId, allowedSchoolIds) => {
  // If we wanted to automatically archive others, we would do it here.
  // However, the database enforces the single-active rule via a unique partial index.
  // The controller will catch the 11000 error if another session is already active.
  return await AcademicSession.findOneAndUpdate(
    { _id: sessionId, schoolId: { $in: allowedSchoolIds } },
    { status: 'active' },
    { returnDocument: 'after' }
  );
};

const archiveSession = async (sessionId, allowedSchoolIds) => {
  return await AcademicSession.findOneAndUpdate(
    { _id: sessionId, schoolId: { $in: allowedSchoolIds } },
    { status: 'archived' },
    { returnDocument: 'after' }
  );
};

const getSchoolsByBusiness = async (businessId) => {
  const schools = await School.find({ businessId }, '_id');
  return schools.map(s => s._id);
};

const isSchoolInBusiness = async (schoolId, businessId) => {
  const school = await School.findOne({ _id: schoolId, businessId });
  return !!school;
};

module.exports = {
  createSession,
  getSessions,
  getSessionByIdAndScope,
  updateSession,
  activateSession,
  archiveSession,
  getSchoolsByBusiness,
  isSchoolInBusiness
};
