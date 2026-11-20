const mongoose = require('mongoose');

const customFieldDefinitionSchema = new mongoose.Schema({
  schoolId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'School',
    required: true,
    index: true
  },
  name: {
    type: String,
    required: true,
    trim: true,
    maxlength: 255
  },
  // Immutable after creation (R5); enforced by the custom-field service.
  type: {
    type: String,
    enum: ['text', 'number', 'date', 'select', 'boolean'],
    required: true
  },
  required: {
    type: Boolean,
    default: false
  },
  options: [{
    type: String,
    trim: true
  }],
  status: {
    type: String,
    enum: ['active', 'archived'],
    default: 'active'
  },
  // R5 backfill: when a field becomes required, existing students get until this
  // date to receive a value (30 days by default). null = no backfill window
  // (field not required, or enforcement is immediate).
  backfillEndsAt: {
    type: Date,
    default: null
  }
}, {
  timestamps: true,
  strict: true,
  strictQuery: true,
  optimisticConcurrency: true
});

// R5: field names are unique per school, case-insensitively (collation strength 2).
customFieldDefinitionSchema.index(
  { schoolId: 1, name: 1 },
  { unique: true, collation: { locale: 'en', strength: 2 } }
);

module.exports = mongoose.model('CustomFieldDefinition', customFieldDefinitionSchema);
