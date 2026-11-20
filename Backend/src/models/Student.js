const mongoose = require('mongoose');

const studentSchema = new mongoose.Schema({
  schoolId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'School',
    required: true,
    index: true
  },
  cardoraStudentId: {
    type: String,
    required: true,
    unique: true,
    trim: true
  },
  schoolStudentId: {
    type: String,
    required: true,
    trim: true
  },
  firstName: {
    type: String,
    required: true,
    trim: true
  },
  middleName: {
    type: String,
    trim: true
  },
  lastName: {
    type: String,
    trim: true
  },
  dateOfBirth: {
    type: Date,
    required: true
  },
  fatherName: {
    type: String,
    trim: true
  },
  motherName: {
    type: String,
    trim: true
  },
  guardianName: {
    type: String,
    trim: true
  },
  primaryContactName: {
    type: String,
    required: true,
    trim: true
  },
  primaryContactPhone: {
    type: String,
    required: true,
    trim: true
  },
  email: {
    type: String,
    lowercase: true,
    trim: true
  },
  address: {
    type: String,
    required: true,
    trim: true
  },
  photo: {
    storageKey: { type: String, trim: true },
    mimeType: { type: String, trim: true },
    size: { type: Number },
    uploadedAt: { type: Date }
  },
  status: {
    type: String,
    enum: ['active', 'inactive', 'archived'],
    default: 'active'
  }
}, {
  timestamps: true,
  strict: true,
  strictQuery: true,
  optimisticConcurrency: true
});

studentSchema.index({ schoolId: 1, schoolStudentId: 1 }, { unique: true });
// R6: school-scoped listing sorted newest first (pagination).
studentSchema.index({ schoolId: 1, createdAt: -1, _id: -1 });

module.exports = mongoose.model('Student', studentSchema);
