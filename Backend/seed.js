require('dotenv').config();
const mongoose = require('mongoose');
const argon2 = require('argon2');
const Business = require('./src/models/Business');
const User = require('./src/models/User');

async function seed() {
  await require('./db/db')();
  
  // Create a business if none exists
  let business = await Business.findOne();
  if (!business) {
    business = await Business.create({ name: 'Demo Business' });
  }

  // Create BA
  const email = 'admin@demo.com';
  let admin = await User.findOne({ email });
  if (!admin) {
    const passwordHash = await argon2.hash('password123');
    await User.create({
      businessId: business._id,
      role: 'business_admin',
      name: 'Demo Admin',
      email,
      passwordHash,
      status: 'active'
    });
    console.log('Created admin@demo.com / password123');
  } else {
    console.log('Admin already exists');
  }
  
  process.exit(0);
}
seed().catch(console.error);
