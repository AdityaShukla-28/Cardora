const mongoose = require('mongoose');

const studentAcademicRecordSchema = new mongoose.Schema({
  schoolId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'School',
    required: true
  },
  studentId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Student',
    required: true
  },
  academicSessionId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'AcademicSession',
    required: true
  },
  classGrade: {
    type: String,
    required: true,
    trim: true
  },
  section: {
    type: String,
    trim: true
  },
  rollNumber: {
    type: String,
    trim: true
  },
  status: {
    type: String,
    enum: ['active', 'inactive', 'completed'],
    default: 'active'
  }
}, {
  timestamps: true,
  strict: true,
  strictQuery: true,
  optimisticConcurrency: true
});

studentAcademicRecordSchema.index({ studentId: 1, academicSessionId: 1 }, { unique: true });

// Roll-number uniqueness must respect schoolId + academicSessionId + classGrade + section + rollNumber.
studentAcademicRecordSchema.index(
  { schoolId: 1, academicSessionId: 1, classGrade: 1, section: 1, rollNumber: 1 },
  { unique: true, partialFilterExpression: { rollNumber: { $exists: true, $type: "string" } } }
);

module.exports = mongoose.model('StudentAcademicRecord', studentAcademicRecordSchema);
