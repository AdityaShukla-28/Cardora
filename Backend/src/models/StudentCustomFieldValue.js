const mongoose = require('mongoose');

const studentCustomFieldValueSchema = new mongoose.Schema({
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
  customFieldDefinitionId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'CustomFieldDefinition',
    required: true
  },
  value: {
    type: mongoose.Schema.Types.Mixed,
    required: true
  }
}, {
  timestamps: true,
  strict: true,
  strictQuery: true,
  optimisticConcurrency: true
});

studentCustomFieldValueSchema.index({ studentId: 1, customFieldDefinitionId: 1 }, { unique: true });

module.exports = mongoose.model('StudentCustomFieldValue', studentCustomFieldValueSchema);
