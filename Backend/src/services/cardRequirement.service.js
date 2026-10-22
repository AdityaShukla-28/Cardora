const CardRequirement = require('../models/CardRequirement');
const CustomFieldDefinition = require('../models/CustomFieldDefinition');
const School = require('../models/School');
const mongoose = require('mongoose');

const CORE_FIELDS = [
  'firstName', 'middleName', 'lastName', 'dateOfBirth',
  'primaryContactName', 'primaryContactPhone', 'address',
  'fatherName', 'motherName', 'guardianName', 'email', 'photo'
];

const ACADEMIC_FIELDS = [
  'classGrade', 'section', 'rollNumber'
];

const getRequirements = async (schoolId) => {
  return await CardRequirement.find({ schoolId }).sort({ createdAt: -1 });
};

const getRequirementByIdAndScope = async (requirementId, businessId) => {
  // First get the requirement
  const requirement = await CardRequirement.findById(requirementId);
  if (!requirement) return null;

  // Validate that the school belongs to the business
  const school = await School.findOne({ _id: requirement.schoolId, businessId });
  if (!school) return null;

  return requirement;
};

const validateRequiredFields = async (requiredFields, schoolId) => {
  if (!Array.isArray(requiredFields)) return { error: 'requiredFields must be an array' };

  const seenCore = new Set();
  const seenAcademic = new Set();
  const seenCustom = new Set();

  for (const field of requiredFields) {
    if (typeof field.required !== 'boolean') {
      return { error: 'required must be a boolean' };
    }

    if (field.source === 'core') {
      if (field.customFieldDefinitionId) {
        return { error: 'customFieldDefinitionId is not allowed for core fields' };
      }
      if (!field.fieldKey || !CORE_FIELDS.includes(field.fieldKey)) {
        return { error: `Invalid core fieldKey: ${field.fieldKey}` };
      }
      if (seenCore.has(field.fieldKey)) {
        return { error: `Duplicate core fieldKey: ${field.fieldKey}` };
      }
      seenCore.add(field.fieldKey);
    } else if (field.source === 'academic') {
      if (field.customFieldDefinitionId) {
        return { error: 'customFieldDefinitionId is not allowed for academic fields' };
      }
      if (!field.fieldKey || !ACADEMIC_FIELDS.includes(field.fieldKey)) {
        return { error: `Invalid academic fieldKey: ${field.fieldKey}` };
      }
      if (seenAcademic.has(field.fieldKey)) {
        return { error: `Duplicate academic fieldKey: ${field.fieldKey}` };
      }
      seenAcademic.add(field.fieldKey);
    } else if (field.source === 'custom') {
      if (field.fieldKey) {
        return { error: 'fieldKey is not allowed for custom fields' };
      }
      if (!field.customFieldDefinitionId) {
        return { error: 'customFieldDefinitionId is required for custom fields' };
      }
      const customIdStr = field.customFieldDefinitionId.toString();
      if (seenCustom.has(customIdStr)) {
        return { error: `Duplicate custom field reference: ${customIdStr}` };
      }
      seenCustom.add(customIdStr);

      const customDef = await CustomFieldDefinition.findOne({
        _id: field.customFieldDefinitionId,
        schoolId: schoolId
      });

      if (!customDef) {
        return { error: `Custom field ${customIdStr} not found or does not belong to this school` };
      }
      if (customDef.status === 'archived') {
        return { error: `Custom field ${customIdStr} is archived and cannot be added` };
      }
    } else {
      return { error: `Invalid source: ${field.source}` };
    }
  }

  return { success: true };
};

const createRequirement = async (schoolId, name, requiredFields) => {
  const req = new CardRequirement({
    schoolId,
    name,
    requiredFields,
    status: 'archived'
  });
  return await req.save();
};

const updateRequirement = async (requirementId, updates) => {
  if (updates.status !== undefined) {
    const err = new Error('Status cannot be updated through generic PATCH');
    err.statusCode = 400;
    throw err;
  }
  delete updates.schoolId;
  delete updates._id;

  return await CardRequirement.findByIdAndUpdate(
    requirementId,
    { $set: updates },
    { returnDocument: 'after', runValidators: true }
  );
};

const activateRequirement = async (requirementId, businessId) => {
  const requirement = await CardRequirement.findById(requirementId);
  if (!requirement) {
    const err = new Error('Requirement not found');
    err.statusCode = 404;
    throw err;
  }
  
  const school = await School.findOne({ _id: requirement.schoolId, businessId });
  if (!school) {
    const err = new Error('Forbidden: School does not belong to this business');
    err.statusCode = 403;
    throw err;
  }

  const schoolId = requirement.schoolId;

  // Validate that all custom fields in this requirement are still eligible (active and belong to school)
  const validation = await validateRequiredFields(requirement.requiredFields, schoolId);
  if (validation.error) {
    const err = new Error(validation.error);
    err.statusCode = 400;
    throw err;
  }

  if (requirement.status === 'active') return requirement;

  const maxRetries = 3;
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    // Use MongoDB Native Transactions (Supported on Atlas/Replica Sets)
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
      // Archive the currently active requirement(s) for this school
      await CardRequirement.updateMany(
        { schoolId, status: 'active' },
        { $set: { status: 'archived' } },
        { session }
      );

      // Activate the requested requirement
      const updated = await CardRequirement.findByIdAndUpdate(
        requirementId,
        { $set: { status: 'active' } },
        { returnDocument: 'after', session }
      );

      await session.commitTransaction();
      session.endSession();
      return updated;
    } catch (err) {
      await session.abortTransaction();
      session.endSession();
      const isTransient = (err.hasErrorLabel && err.hasErrorLabel('TransientTransactionError')) || err.code === 112;
      if (isTransient && attempt < maxRetries) {
        await new Promise(resolve => setTimeout(resolve, 50 * attempt));
        continue;
      }
      throw err;
    }
  }
};

const isSchoolInBusiness = async (schoolId, businessId) => {
  const school = await School.findOne({ _id: schoolId, businessId });
  return !!school;
};

module.exports = {
  getRequirements,
  getRequirementByIdAndScope,
  validateRequiredFields,
  createRequirement,
  updateRequirement,
  activateRequirement,
  isSchoolInBusiness
};
