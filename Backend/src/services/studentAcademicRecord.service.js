const StudentAcademicRecord = require('../models/StudentAcademicRecord');
const Student = require('../models/Student');
const AcademicSession = require('../models/AcademicSession');
const School = require('../models/School');
const { versionedUpdate } = require('../utils/versioning');

const getRecords = async (queryFilters, allowedSchoolIds) => {
  const query = { ...queryFilters };
  if (allowedSchoolIds) {
    query.schoolId = { $in: allowedSchoolIds };
  }
  return await StudentAcademicRecord.find(query).sort({ createdAt: -1 });
};

const getRecordByIdAndScope = async (recordId, allowedSchoolIds) => {
  return await StudentAcademicRecord.findOne({ _id: recordId, schoolId: { $in: allowedSchoolIds } });
};

const validateRelationships = async (studentId, academicSessionId, allowedSchoolIds) => {
  // Check student
  const student = await Student.findOne({ _id: studentId, schoolId: { $in: allowedSchoolIds } });
  if (!student) {
    return { error: 'Student not found or access denied' };
  }

  // Check academic session
  const session = await AcademicSession.findOne({ _id: academicSessionId, schoolId: student.schoolId });
  if (!session) {
    return { error: 'Academic session not found or does not belong to the student\'s school' };
  }

  return { student, session };
};

const createRecord = async (recordData) => {
  const record = new StudentAcademicRecord(recordData);
  return await record.save();
};

/**
 * R4: version-checked edit (expectedVersion required by the controller).
 * Returns null when missing/out of scope; throws 409 STALE_VERSION when stale.
 */
const updateRecord = async (recordId, allowedSchoolIds, updates, expectedVersion) => {
  const query = { _id: recordId, schoolId: { $in: allowedSchoolIds } };

  // Explicitly prevent changing immutable fields
  delete updates._id;
  delete updates.studentId;
  delete updates.schoolId;
  delete updates.academicSessionId;
  delete updates.__v;

  // Handle empty strings for optional fields to avoid index collision complexity.
  // We only $unset if the client explicitly sends an empty string to clear the field.
  // We must not touch them if they are simply omitted from the PATCH payload.
  if ('section' in updates && updates.section === '') {
    updates.$unset = updates.$unset || {};
    updates.$unset.section = 1;
    delete updates.section;
  }
  
  if ('rollNumber' in updates && updates.rollNumber === '') {
    updates.$unset = updates.$unset || {};
    updates.$unset.rollNumber = 1;
    delete updates.rollNumber;
  }

  const updateDoc = { $set: updates };
  if (updates.$unset) {
    updateDoc.$unset = updates.$unset;
    delete updates.$unset;
  }

  return await versionedUpdate(StudentAcademicRecord, query, expectedVersion, updateDoc);
};

// Helper to get full session info efficiently
const getSessionInfo = async (academicSessionId) => {
  return await AcademicSession.findById(academicSessionId);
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
  getRecords,
  getRecordByIdAndScope,
  validateRelationships,
  createRecord,
  updateRecord,
  getSessionInfo,
  getSchoolsByBusiness,
  isSchoolInBusiness
};
