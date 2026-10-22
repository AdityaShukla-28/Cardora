const crypto = require('crypto');
const Student = require('../models/Student');
const School = require('../models/School');

const generateCardoraStudentId = () => {
  return `CSTU-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
};

const createStudent = async (studentData) => {
  let retries = 3;
  while (retries > 0) {
    try {
      studentData.cardoraStudentId = generateCardoraStudentId();
      const student = new Student(studentData);
      return await student.save();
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

const getStudents = async (queryFilters, allowedSchoolIds) => {
  const query = { ...queryFilters };
  if (allowedSchoolIds) {
    query.schoolId = { $in: allowedSchoolIds };
  }
  return await Student.find(query).sort({ createdAt: -1 });
};

const getStudentByIdAndScope = async (studentId, allowedSchoolIds) => {
  const query = { _id: studentId };
  if (allowedSchoolIds) {
    query.schoolId = { $in: allowedSchoolIds };
  }
  return await Student.findOne(query);
};

const updateStudent = async (studentId, allowedSchoolIds, updates) => {
  const query = { _id: studentId };
  if (allowedSchoolIds) {
    query.schoolId = { $in: allowedSchoolIds };
  }
  
  // Explicitly prevent cardoraStudentId from being updated
  delete updates.cardoraStudentId;
  delete updates._id;

  return await Student.findOneAndUpdate(
    query,
    { $set: updates },
    { returnDocument: 'after' }
  );
};

const activateStudent = async (studentId, allowedSchoolIds) => {
  const query = { _id: studentId };
  if (allowedSchoolIds) {
    query.schoolId = { $in: allowedSchoolIds };
  }
  return await Student.findOneAndUpdate(
    query,
    { status: 'active' },
    { returnDocument: 'after' }
  );
};

const deactivateStudent = async (studentId, allowedSchoolIds) => {
  const query = { _id: studentId };
  if (allowedSchoolIds) {
    query.schoolId = { $in: allowedSchoolIds };
  }
  return await Student.findOneAndUpdate(
    query,
    { status: 'inactive' },
    { returnDocument: 'after' }
  );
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
  getStudentByIdAndScope,
  updateStudent,
  activateStudent,
  deactivateStudent,
  getSchoolsByBusiness,
  isSchoolInBusiness
};
