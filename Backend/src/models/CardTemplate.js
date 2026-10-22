const mongoose = require('mongoose');

const cardTemplateSchema = new mongoose.Schema({
  schoolId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'School',
    required: true
  },
  name: {
    type: String,
    required: true,
    trim: true
  },
  version: {
    type: Number,
    default: 1
  },
  status: {
    type: String,
    enum: ['draft', 'active', 'archived'],
    default: 'draft'
  },
  front: {
    width: Number,
    height: Number,
    elements: [mongoose.Schema.Types.Mixed]
  },
  back: {
    width: Number,
    height: Number,
    elements: [mongoose.Schema.Types.Mixed]
  },
  cardRequirementId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'CardRequirement'
  }
}, {
  timestamps: true,
  strict: true,
  strictQuery: true,
  optimisticConcurrency: true
});

// Enforce exactly one active template per school
cardTemplateSchema.index(
  { schoolId: 1 },
  { unique: true, partialFilterExpression: { status: 'active' } }
);

module.exports = mongoose.model('CardTemplate', cardTemplateSchema);
