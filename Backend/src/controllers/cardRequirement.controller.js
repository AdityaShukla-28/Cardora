const z = require('zod');
const cardRequirementService = require('../services/cardRequirement.service');

const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid ObjectId format');

const requiredFieldSchema = z.object({
  source: z.enum(['core', 'academic', 'custom']),
  fieldKey: z.string().trim().max(100).optional(),
  customFieldDefinitionId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid customFieldDefinitionId').optional(),
  required: z.boolean()
});

const createRequirementSchema = z.object({
  schoolId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid schoolId format'),
  name: z.string().trim().min(1, 'Name is required').max(255),
  requiredFields: z.array(requiredFieldSchema).max(200, 'Too many required fields')
});

const updateRequirementSchema = z.object({
  name: z.string().trim().min(1).max(255).optional(),
  status: z.any().optional(),
  requiredFields: z.array(requiredFieldSchema).max(200, 'Too many required fields').optional()
}).refine(data => data.status === undefined, {
  message: 'Status cannot be updated through generic PATCH',
  path: ['status']
});

const handleDuplicateError = (error, res) => {
  if (error.code === 11000) {
    return res.status(409).json({ error: 'An active card requirement already exists for this school. Please archive it first.' });
  }
  if (error.code === 112 || (error.hasErrorLabel && error.hasErrorLabel('TransientTransactionError'))) {
    return res.status(409).json({ error: 'A concurrent update conflict occurred. Please retry.' });
  }
  console.error('Card Requirement error:', error);
  return res.status(500).json({ error: 'Internal server error' });
};

const create = async (req, res) => {
  try {
    const parsed = createRequirementSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }

    const data = parsed.data;

    // Must be Business Admin
    if (req.user.role !== 'business_admin') {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const isAuthorized = await cardRequirementService.isSchoolInBusiness(data.schoolId, req.user.businessId);
    if (!isAuthorized) {
      return res.status(403).json({ error: 'Forbidden: School does not belong to this business' });
    }

    // Validate requirements structure
    const validation = await cardRequirementService.validateRequiredFields(data.requiredFields, data.schoolId);
    if (validation.error) {
      return res.status(400).json({ error: validation.error });
    }

    const requirement = await cardRequirementService.createRequirement(data.schoolId, data.name, data.requiredFields);
    return res.status(201).json({ requirement });
  } catch (error) {
    return handleDuplicateError(error, res);
  }
};

const list = async (req, res) => {
  try {
    const { schoolId } = req.query;
    
    if (req.user.role !== 'business_admin') {
      return res.status(403).json({ error: 'Forbidden' });
    }

    if (!schoolId) {
      return res.status(400).json({ error: 'schoolId query parameter is required' });
    }

    if (!objectIdSchema.safeParse(schoolId).success) {
      return res.status(400).json({ error: 'Invalid schoolId format' });
    }

    const isAuthorized = await cardRequirementService.isSchoolInBusiness(schoolId, req.user.businessId);
    if (!isAuthorized) {
      return res.status(403).json({ error: 'Forbidden: School does not belong to this business' });
    }

    const requirements = await cardRequirementService.getRequirements(schoolId);
    return res.status(200).json({ requirements });
  } catch (error) {
    console.error('List Card Requirements error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

const getById = async (req, res) => {
  try {
    if (req.user.role !== 'business_admin') {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const { requirementId } = req.params;
    if (!objectIdSchema.safeParse(requirementId).success) {
      return res.status(400).json({ error: 'Invalid requirement ID format' });
    }

    const requirement = await cardRequirementService.getRequirementByIdAndScope(requirementId, req.user.businessId);
    if (!requirement) {
      return res.status(404).json({ error: 'Requirement not found or access denied' });
    }

    return res.status(200).json({ requirement });
  } catch (error) {
    console.error('Get Card Requirement error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

const update = async (req, res) => {
  try {
    if (req.user.role !== 'business_admin') {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const { requirementId } = req.params;
    if (!objectIdSchema.safeParse(requirementId).success) {
      return res.status(400).json({ error: 'Invalid requirement ID format' });
    }

    const parsedBody = updateRequirementSchema.safeParse(req.body);
    if (!parsedBody.success) {
      return res.status(400).json({ error: parsedBody.error.issues[0].message });
    }

    delete parsedBody.data.status;

    if (Object.keys(parsedBody.data).length === 0) {
      return res.status(400).json({ error: 'No valid fields provided for update' });
    }

    const existingRequirement = await cardRequirementService.getRequirementByIdAndScope(requirementId, req.user.businessId);
    if (!existingRequirement) {
      return res.status(404).json({ error: 'Requirement not found or access denied' });
    }

    if (parsedBody.data.requiredFields) {
      const validation = await cardRequirementService.validateRequiredFields(parsedBody.data.requiredFields, existingRequirement.schoolId.toString());
      if (validation.error) {
        return res.status(400).json({ error: validation.error });
      }
    }

    const requirement = await cardRequirementService.updateRequirement(requirementId, parsedBody.data);
    return res.status(200).json({ requirement });
  } catch (error) {
    if (error.statusCode === 400) {
      return res.status(400).json({ error: error.message });
    }
    console.error('Update Card Requirement error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

const activate = async (req, res) => {
  try {
    if (req.user.role !== 'business_admin') {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const { requirementId } = req.params;
    if (!objectIdSchema.safeParse(requirementId).success) {
      return res.status(400).json({ error: 'Invalid requirement ID format' });
    }

    const requirement = await cardRequirementService.activateRequirement(requirementId, req.user.businessId);
    return res.status(200).json({ requirement });
  } catch (error) {
    if (error.statusCode === 404 || error.message.includes('not found')) {
      return res.status(404).json({ error: error.message });
    }
    if (error.statusCode === 400 || error.message.includes('Custom field') || error.message.includes('fieldKey') || error.message.includes('is archived')) {
      return res.status(400).json({ error: error.message });
    }
    if (error.statusCode === 403 || error.message.includes('Forbidden')) {
      return res.status(403).json({ error: error.message });
    }
    return handleDuplicateError(error, res);
  }
};

module.exports = {
  create,
  list,
  getById,
  update,
  activate
};
