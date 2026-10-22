const mongoose = require('mongoose');

const cardRequirementSchema = new mongoose.Schema({
  schoolId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'School',
    required: true
  },
  name: {
    type: String,
    required: true,
    trim: true,
    maxlength: 255
  },
  status: {
    type: String,
    enum: ['active', 'archived'],
    required: true,
    default: 'archived'
  },
  requiredFields: [{
    source: {
      type: String,
      enum: ['core', 'academic', 'custom'],
      required: true
    },
    fieldKey: {
      type: String,
      trim: true
    },
    customFieldDefinitionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CustomFieldDefinition'
    },
    required: {
      type: Boolean,
      required: true
    }
  }]
}, {
  timestamps: true,
  strict: true,
  strictQuery: true,
  optimisticConcurrency: true
});

cardRequirementSchema.index(
  { schoolId: 1 },
  { unique: true, partialFilterExpression: { status: 'active' } }
);

module.exports = mongoose.model('CardRequirement', cardRequirementSchema);
