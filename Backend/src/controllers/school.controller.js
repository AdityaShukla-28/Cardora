const z = require('zod');
const schoolService = require('../services/school.service');
const { deactivateSchool } = require('../services/deactivation.service');

const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid ObjectId format');

const createSchoolSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(255, 'Name must be at most 255 characters')
});

const updateSchoolSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(255, 'Name must be at most 255 characters')
});

const create = async (req, res) => {
  try {
    const parsed = createSchoolSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }

    const { name } = parsed.data;
    const school = await schoolService.createSchool(req.user.businessId, name);
    return res.status(201).json({ school });
  } catch (error) {
    console.error('Create school error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

const list = async (req, res) => {
  try {
    const schools = await schoolService.getSchoolsByBusiness(req.user.businessId);
    return res.status(200).json({ schools });
  } catch (error) {
    console.error('List schools error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

const getById = async (req, res) => {
  try {
    const { schoolId } = req.params;
    const parsedId = objectIdSchema.safeParse(schoolId);
    if (!parsedId.success) {
      return res.status(400).json({ error: 'Invalid school ID format' });
    }

    const school = await schoolService.getSchoolByIdAndBusiness(schoolId, req.user.businessId);
    if (!school) {
      return res.status(404).json({ error: 'School not found' });
    }

    return res.status(200).json({ school });
  } catch (error) {
    console.error('Get school error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

const update = async (req, res) => {
  try {
    const { schoolId } = req.params;
    const parsedId = objectIdSchema.safeParse(schoolId);
    if (!parsedId.success) {
      return res.status(400).json({ error: 'Invalid school ID format' });
    }

    const parsedBody = updateSchoolSchema.safeParse(req.body);
    if (!parsedBody.success) {
      return res.status(400).json({ error: parsedBody.error.issues[0].message });
    }

    const school = await schoolService.updateSchool(schoolId, req.user.businessId, parsedBody.data);
    if (!school) {
      return res.status(404).json({ error: 'School not found' });
    }

    return res.status(200).json({ school });
  } catch (error) {
    console.error('Update school error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

const activate = async (req, res) => {
  try {
    const { schoolId } = req.params;
    const parsedId = objectIdSchema.safeParse(schoolId);
    if (!parsedId.success) {
      return res.status(400).json({ error: 'Invalid school ID format' });
    }

    // Verify school belongs to business
    const school = await schoolService.getSchoolByIdAndBusiness(schoolId, req.user.businessId);
    if (!school) {
      return res.status(404).json({ error: 'School not found' });
    }

    const updatedSchool = await schoolService.activateSchool(schoolId, req.user.businessId);
    return res.status(200).json({ school: updatedSchool });
  } catch (error) {
    console.error('Activate school error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

const deactivate = async (req, res) => {
  try {
    const { schoolId } = req.params;
    const parsedId = objectIdSchema.safeParse(schoolId);
    if (!parsedId.success) {
      return res.status(400).json({ error: 'Invalid school ID format' });
    }

    // Verify school belongs to business
    const school = await schoolService.getSchoolByIdAndBusiness(schoolId, req.user.businessId);
    if (!school) {
      return res.status(404).json({ error: 'School not found' });
    }

    const updatedSchool = await deactivateSchool(schoolId);
    return res.status(200).json({ school: updatedSchool });
  } catch (error) {
    console.error('Deactivate school error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

module.exports = {
  create,
  list,
  getById,
  update,
  activate,
  deactivate
};
