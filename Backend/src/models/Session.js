const mongoose = require('mongoose');

const sessionSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  // R1 (M1, amends P3 §4): SHA-256 hex digest of the session token carried in the
  // `sessionId` cookie. The raw token is never stored. Unique, non-partial index
  // `tokenHash_1`; created only through the explicit index procedures (DEC-080, §3.3).
  tokenHash: {
    type: String,
    required: true,
    unique: true,
    match: /^[0-9a-f]{64}$/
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
