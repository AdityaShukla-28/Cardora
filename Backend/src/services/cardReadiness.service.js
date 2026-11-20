const CardRequirement = require('../models/CardRequirement');
const CustomFieldDefinition = require('../models/CustomFieldDefinition');
const StudentCustomFieldValue = require('../models/StudentCustomFieldValue');
const AcademicSession = require('../models/AcademicSession');
const StudentAcademicRecord = require('../models/StudentAcademicRecord');

/**
 * R5 — reusable card-production readiness check.
 *
 * The school's ACTIVE CardRequirement is the single source of truth for what a
 * card needs (DEC-018/DEC-061). Templates must not duplicate these rules. Only
 * entries marked `required: true` block production. Custom-field backfill windows
 * do NOT apply here: a missing required value always blocks production.
 *
 * Card production (Phase 7/8) must call this before generating a card.
 *
 * @param {Document} student  a Student document already authorized for the caller
 * @returns {Promise<{ ready: boolean, code?: string, cardRequirementId?: ObjectId,
 *                     missing: Array<{ source, fieldKey?, customFieldDefinitionId?, name }> }>}
 */
const isBlank = (v) => v === null || v === undefined || (typeof v === 'string' && v.trim() === '');

const getCardReadiness = async (student) => {
  const requirement = await CardRequirement.findOne({ schoolId: student.schoolId, status: 'active' });
  if (!requirement) {
    return { ready: false, code: 'NO_ACTIVE_CARD_REQUIREMENT', missing: [] };
  }

  const required = requirement.requiredFields.filter((f) => f.required);
  const missing = [];

  // Academic fields come from the student's record in the school's active session.
  let record;
  const loadRecord = async () => {
    if (record !== undefined) return record;
    const session = await AcademicSession.findOne({ schoolId: student.schoolId, status: 'active' });
    record = session
      ? await StudentAcademicRecord.findOne({ studentId: student._id, schoolId: student.schoolId, academicSessionId: session._id })
      : null;
    return record;
  };

  const customIds = required.filter((f) => f.source === 'custom').map((f) => f.customFieldDefinitionId);
  const [definitions, values] = customIds.length
    ? await Promise.all([
      CustomFieldDefinition.find({ _id: { $in: customIds }, schoolId: student.schoolId }).lean(),
      StudentCustomFieldValue.find({ studentId: student._id, schoolId: student.schoolId, customFieldDefinitionId: { $in: customIds } }).lean()
    ])
    : [[], []];
  const nameById = new Map(definitions.map((d) => [String(d._id), d.name]));
  const valueById = new Map(values.map((v) => [String(v.customFieldDefinitionId), v.value]));

  for (const field of required) {
    if (field.source === 'core') {
      const value = field.fieldKey === 'photo' ? student.photo && student.photo.storageKey : student[field.fieldKey];
      if (isBlank(value)) missing.push({ source: 'core', fieldKey: field.fieldKey, name: field.fieldKey });
    } else if (field.source === 'academic') {
      const rec = await loadRecord();
      if (!rec || isBlank(rec[field.fieldKey])) missing.push({ source: 'academic', fieldKey: field.fieldKey, name: field.fieldKey });
    } else if (field.source === 'custom') {
      const id = String(field.customFieldDefinitionId);
      if (isBlank(valueById.get(id))) {
        missing.push({ source: 'custom', customFieldDefinitionId: field.customFieldDefinitionId, name: nameById.get(id) || id });
      }
    }
  }

  return { ready: missing.length === 0, cardRequirementId: requirement._id, missing };
};

module.exports = { getCardReadiness };
