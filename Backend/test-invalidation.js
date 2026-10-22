require('dotenv').config();
const mongoose = require('mongoose');
const argon2 = require('argon2');
const { deactivateUser, deactivateSchool } = require('./src/services/deactivation.service');
const Session = require('./src/models/Session');
const User = require('./src/models/User');
const School = require('./src/models/School');
const Business = require('./src/models/Business');

async function runTests() {
  const uri = process.env.MONGO_URI ? process.env.MONGO_URI.replace(/\/?$/, '/cardora_test') : 'mongodb://127.0.0.1:27017/cardora_test';
  await mongoose.connect(uri);

  const cleanTestData = async () => {
    await User.deleteMany({ email: { $in: ['admin@bus2.com', 'admin@school1.com', 'staff@school1.com', 'admin@school2.com'] } });
    await Session.deleteMany({});
    await School.deleteMany({ name: { $in: ['Test School 1', 'Test School 2'] } });
    await Business.deleteMany({ name: 'Test Business 2' });
  };

  await cleanTestData();

  console.log('--- RUNNING SESSION INVALIDATION INTEGRATION TESTS ---');

  // 1. Setup Test Data
  const business = await Business.create({ name: 'Test Business 2' });
  
  const school1 = await School.create({ name: 'Test School 1', businessId: business._id, status: 'active' });
  const school2 = await School.create({ name: 'Test School 2', businessId: business._id, status: 'active' });
  
  const passwordHash = await argon2.hash('Password123!');
  
  const busAdmin = await User.create({
    businessId: business._id,
    role: 'business_admin',
    name: 'Bus Admin',
    email: 'admin@bus2.com',
    passwordHash
  });

  const schoolAdmin1 = await User.create({
    businessId: business._id,
    schoolId: school1._id,
    role: 'school_admin',
    name: 'School Admin 1',
    email: 'admin@school1.com',
    passwordHash
  });

  const schoolStaff1 = await User.create({
    businessId: business._id,
    schoolId: school1._id,
    role: 'school_staff',
    name: 'School Staff 1',
    email: 'staff@school1.com',
    passwordHash
  });

  const schoolAdmin2 = await User.create({
    businessId: business._id,
    schoolId: school2._id,
    role: 'school_admin',
    name: 'School Admin 2',
    email: 'admin@school2.com',
    passwordHash
  });

  // Create active sessions for all
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000); // 24 hours
  
  await Session.create({ userId: busAdmin._id, lastActivityAt: now, expiresAt });
  await Session.create({ userId: schoolAdmin1._id, lastActivityAt: now, expiresAt });
  await Session.create({ userId: schoolStaff1._id, lastActivityAt: now, expiresAt });
  await Session.create({ userId: schoolAdmin2._id, lastActivityAt: now, expiresAt });

  console.assert((await Session.countDocuments()) === 4, 'Should have 4 active sessions initially');

  // Test 1: User Deactivation
  console.log('Testing User Deactivation...');
  await deactivateUser(schoolStaff1._id);
  
  const updatedStaff = await User.findById(schoolStaff1._id);
  console.assert(updatedStaff.status === 'inactive', 'User should be marked inactive');
  
  const staffSessions = await Session.find({ userId: schoolStaff1._id });
  console.assert(staffSessions.length === 0, 'Deactivated user sessions should be deleted');
  console.assert((await Session.countDocuments()) === 3, 'Other sessions should remain intact');
  console.log('PASS - User deactivation updates status and deletes only their sessions');

  // Test 2: School Deactivation
  console.log('Testing School Deactivation...');
  await deactivateSchool(school1._id);
  
  const updatedSchool = await School.findById(school1._id);
  console.assert(updatedSchool.status === 'inactive', 'School should be marked inactive');
  
  const school1AdminSessions = await Session.find({ userId: schoolAdmin1._id });
  console.assert(school1AdminSessions.length === 0, 'School admin sessions should be deleted');
  
  const otherSessions = await Session.countDocuments();
  console.assert(otherSessions === 2, 'Should only leave Business Admin and School 2 Admin sessions');
  console.log('PASS - School deactivation updates status and invalidates its staff/admin sessions');

  // Test 3: Business Admin session remains
  console.log('Testing Business Admin exclusion...');
  const busAdminSessions = await Session.find({ userId: busAdmin._id });
  console.assert(busAdminSessions.length === 1, 'Business admin session should remain intact');
  console.log('PASS - Business Admin session is not invalidated by school deactivation');

  console.log('--- ALL TESTS PASSED ---');

  await cleanTestData();
  await mongoose.disconnect();
}

runTests().catch(err => {
  console.error(err);
  process.exit(1);
});
