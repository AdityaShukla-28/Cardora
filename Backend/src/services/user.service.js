const argon2 = require('argon2');
const User = require('../models/User');
const School = require('../models/School');
const { deactivateUser: deactivateUserService, deactivateBusinessAdmin } = require('./deactivation.service');

const createUser = async (userData) => {
  if (userData.password) {
    userData.passwordHash = await argon2.hash(userData.password);
    delete userData.password;
  }
  const user = new User(userData);
  return await user.save();
};

const getUsers = async (queryFilters) => {
  return await User.find(queryFilters).select('-passwordHash').sort({ createdAt: -1 });
};

const getUserByIdAndScope = async (userId, queryFilters) => {
  const query = { _id: userId, ...queryFilters };
  return await User.findOne(query).select('-passwordHash');
};

const updateUser = async (userId, queryFilters, updates) => {
  const query = { _id: userId, ...queryFilters };
  
  // Explicitly prevent critical fields from being updated
  delete updates.role;
  delete updates.schoolId;
  delete updates.businessId;
  delete updates.passwordHash;
  delete updates.password;
  delete updates.status;
  delete updates._id;

  return await User.findOneAndUpdate(
    query,
    { $set: updates },
    { returnDocument: 'after' }
  ).select('-passwordHash');
};

const activateUser = async (userId, queryFilters) => {
  const query = { _id: userId, ...queryFilters };
  return await User.findOneAndUpdate(
    query,
    { status: 'active' },
    { returnDocument: 'after' }
  ).select('-passwordHash');
};

const deactivateUser = async (userId, queryFilters) => {
  const query = { _id: userId, ...queryFilters };
  const user = await User.findOne(query);
  if (!user) return null;
  if (user.role === 'business_admin') {
    // Already inactive: unchanged, idempotent response (no guard needed).
    if (user.status !== 'active') return user;
    // R3: last-active-admin protection, enforced atomically.
    return await deactivateBusinessAdmin(user._id, user.businessId);
  }
  // Use explicit deactivation service
  return await deactivateUserService(user._id);
};

// Helper to check school ownership
const isSchoolInBusiness = async (schoolId, businessId) => {
  const school = await School.findOne({ _id: schoolId, businessId });
  return !!school;
};

module.exports = {
  createUser,
  getUsers,
  getUserByIdAndScope,
  updateUser,
  activateUser,
  deactivateUser,
  isSchoolInBusiness
};
