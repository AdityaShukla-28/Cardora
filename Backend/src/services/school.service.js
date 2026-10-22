const School = require('../models/School');

const createSchool = async (businessId, name) => {
  const school = new School({ businessId, name });
  return await school.save();
};

const getSchoolsByBusiness = async (businessId) => {
  return await School.find({ businessId }).sort({ createdAt: -1 });
};

const getSchoolByIdAndBusiness = async (schoolId, businessId) => {
  return await School.findOne({ _id: schoolId, businessId });
};

const updateSchool = async (schoolId, businessId, updates) => {
  return await School.findOneAndUpdate(
    { _id: schoolId, businessId },
    { $set: updates },
    { returnDocument: 'after' }
  );
};

const activateSchool = async (schoolId, businessId) => {
  return await School.findOneAndUpdate(
    { _id: schoolId, businessId },
    { status: 'active' },
    { returnDocument: 'after' }
  );
};

module.exports = {
  createSchool,
  getSchoolsByBusiness,
  getSchoolByIdAndBusiness,
  updateSchool,
  activateSchool
};
