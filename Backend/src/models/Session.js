const mongoose = require('mongoose');

const sessionSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  createdAt: {
    type: Date,
    default: Date.now,
    required: true
  },
  expiresAt: {
    type: Date,
    required: true,
    index: { expireAfterSeconds: 0 } // TTL index based on this field
  },
  lastActivityAt: {
    type: Date,
    default: Date.now,
    required: true
  }
}, {
  // Explicitly do not use Mongoose timestamps for Session to match exact schema
  // Although createdAt and lastActivityAt act as timestamps, 
  // keeping explicit control for the session semantics
  strict: true,
  strictQuery: true
});

module.exports = mongoose.model('Session', sessionSchema);
