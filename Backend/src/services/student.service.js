const crypto = require('crypto');
const Student = require('../models/Student');
const School = require('../models/School');
const { versionedUpdate } = require('../utils/versioning');

const generateCardoraStudentId = () => {
  return `CSTU-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
};

const createStudent = async (studentData, { session } = {}) => {
  // Inside a transaction a duplicate-key error aborts the transaction, so the
  // caller retries the whole transaction instead (student.controller create).
  if (session) {
    studentData.cardoraStudentId = generateCardoraStudentId();
    return await new Student(studentData).save({ session });
  }
  let retries = 3;
  while (retries > 0) {
    try {
      studentData.cardoraStudentId = generateCardoraStudentId();
      const student = new Student(studentData);
      return await student.save(session ? { session } : undefined);
    } catch (error) {
      // If we collide on the globally unique cardoraStudentId, retry generating it.
      if (error.code === 11000 && error.keyPattern && error.keyPattern.cardoraStudentId) {
        retries -= 1;
        if (retries === 0) throw error;
      } else {
        throw error;
      }
    }
  }
};

/**
 * R6: one page of students. The tenant scope is applied last so it can never be
 * overridden by the search filter. Sort: newest first, _id as tie-breaker.
 */
const listStudentsPage = async (filter, allowedSchoolIds, { page, pageSize }) => {
  const query = { $and: [filter, { schoolId: { $in: allowedSchoolIds } }] };
  const [students, total] = await Promise.all([
    Student.find(query).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * pageSize).limit(pageSize),
    Student.countDocuments(query)
  ]);
  return { students, total };
};

const getStudents = async (queryFilters, allowedSchoolIds) => {
  const query = { ...queryFilters };
  if (allowedSchoolIds) {
    query.schoolId = { $in: allowedSchoolIds };
  }
  return await Student.find(query).sort({ createdAt: -1 });
};

const scopedFilter = (studentId, allowedSchoolIds) => {
  const query = { _id: studentId };
  if (allowedSchoolIds) {
    query.schoolId = { $in: allowedSchoolIds };
  }
  return query;
};

const getStudentByIdAndScope = async (studentId, allowedSchoolIds) => {
  return await Student.findOne(scopedFilter(studentId, allowedSchoolIds));
};

/**
 * R4: version-checked edit. `expectedVersion` is required by the controller.
 * Returns null when the student is missing or outside the caller's scope;
 * throws 409 STALE_VERSION when the version moved on.
 */
const updateStudent = async (studentId, allowedSchoolIds, updates, expectedVersion, { session } = {}) => {
  // Explicitly prevent cardoraStudentId from being updated
  delete updates.cardoraStudentId;
  delete updates._id;
  delete updates.__v;

  // An edit that only changes custom-field values still bumps the student's version.
  const update = Object.keys(updates).length ? { $set: updates } : {};
  return await versionedUpdate(Student, scopedFilter(studentId, allowedSchoolIds), expectedVersion, update, { session });
};

/**
 * R4: status changes always increment __v (so edits based on an older version are
 * rejected afterwards) and honour an optional expected version from the client.
 */
const activateStudent = async (studentId, allowedSchoolIds, expectedVersion) => {
  return await versionedUpdate(Student, scopedFilter(studentId, allowedSchoolIds), expectedVersion, { $set: { status: 'active' } });
};

const deactivateStudent = async (studentId, allowedSchoolIds, expectedVersion) => {
  return await versionedUpdate(Student, scopedFilter(studentId, allowedSchoolIds), expectedVersion, { $set: { status: 'inactive' } });
};

// Helper for business admin validation
const getSchoolsByBusiness = async (businessId) => {
  const schools = await School.find({ businessId }, '_id');
  return schools.map(s => s._id);
};

const isSchoolInBusiness = async (schoolId, businessId) => {
  const school = await School.findOne({ _id: schoolId, businessId });
  return !!school;
};

module.exports = {
  createStudent,
  getStudents,
  listStudentsPage,
  getStudentByIdAndScope,
  updateStudent,
  activateStudent,
  deactivateStudent,
  getSchoolsByBusiness,
  isSchoolInBusiness
};
