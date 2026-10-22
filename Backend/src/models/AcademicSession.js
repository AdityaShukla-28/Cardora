const mongoose = require('mongoose');

const academicSessionSchema = new mongoose.Schema({
  schoolId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'School',
    required: true
  },
  session: {
    type: String,
    required: true,
    trim: true
  },
  status: {
    type: String,
    enum: ['active', 'archived'],
    default: 'active'
  }
}, {
  timestamps: true,
  strict: true,
  strictQuery: true,
  optimisticConcurrency: true
});

academicSessionSchema.index({ schoolId: 1, session: 1 }, { unique: true });
// Enforce exactly one active session per school
academicSessionSchema.index(
  { schoolId: 1 },
  { unique: true, partialFilterExpression: { status: 'active' } }
);

module.exports = mongoose.model('AcademicSession', academicSessionSchema);
