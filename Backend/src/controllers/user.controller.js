const z = require('zod');
const userService = require('../services/user.service');
const { sendAppError } = require('../utils/appError');

const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid ObjectId format');

const createUserSchema = z.object({
  schoolId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid schoolId').optional(),
  name: z.string().trim().min(1, 'Name is required').max(255),
  email: z.string().trim().max(254, 'Email must be at most 254 characters').email('Invalid email format').toLowerCase(),
  // Batch 0 (L3): upper bound only, so oversized input is never hashed. The
  // password policy itself is an open owner decision (OD-11).
  password: z.string().min(8, 'Password must be at least 8 characters long').max(256, 'Password must be at most 256 characters')
});

const updateUserSchema = z.object({
  name: z.string().trim().min(1).max(255).optional(),
  email: z.string().trim().max(254).email().toLowerCase().optional()
});

const createSchoolAdmin = async (req, res) => {
  try {
    const parsed = createUserSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }

    const data = parsed.data;

    if (!data.schoolId) {
      return res.status(400).json({ error: 'schoolId is required for creating School Admin' });
    }

    const isValidSchool = await userService.isSchoolInBusiness(data.schoolId, req.user.businessId);
    if (!isValidSchool) {
      return res.status(403).json({ error: 'Forbidden: School does not belong to this business' });
    }

    const userData = {
      businessId: req.user.businessId,
      schoolId: data.schoolId,
      role: 'school_admin',
      name: data.name,
      email: data.email,
      password: data.password
    };

    const user = await userService.createUser(userData);
    const userResponse = user.toObject();
    delete userResponse.passwordHash;
    
    return res.status(201).json({ user: userResponse });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ error: 'User with this email already exists in this business' });
    }
    console.error('Create school admin error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

// R3: Business Admins create additional Business Admins for their OWN business only.
// businessId always comes from the authenticated session; any client-supplied
// businessId/schoolId/role is stripped by the schema and never used.
const createBusinessAdminSchema = createUserSchema.omit({ schoolId: true });

const createBusinessAdmin = async (req, res) => {
  try {
    const parsed = createBusinessAdminSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }

    const user = await userService.createUser({
      businessId: req.user.businessId,
      schoolId: null,
      role: 'business_admin',
      name: parsed.data.name,
      email: parsed.data.email,
      password: parsed.data.password
    });
    const userResponse = user.toObject();
    delete userResponse.passwordHash;

    return res.status(201).json({ user: userResponse });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ error: 'User with this email already exists in this business' });
    }
    console.error('Create business admin error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

const createStaff = async (req, res) => {
  try {
    const parsed = createUserSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }

    const data = parsed.data;

    let targetSchoolId;
    if (req.user.role === 'business_admin') {
      if (!data.schoolId) {
        return res.status(400).json({ error: 'schoolId is required for Business Admin creating Staff' });
      }
      const isValidSchool = await userService.isSchoolInBusiness(data.schoolId, req.user.businessId);
      if (!isValidSchool) {
        return res.status(403).json({ error: 'Forbidden: School does not belong to this business' });
      }
      targetSchoolId = data.schoolId;
    } else {
      // School Admin
      targetSchoolId = req.user.schoolId;
    }

    const userData = {
      businessId: req.user.businessId,
      schoolId: targetSchoolId,
      role: 'school_staff',
      name: data.name,
      email: data.email,
      password: data.password
    };

    const user = await userService.createUser(userData);
    const userResponse = user.toObject();
    delete userResponse.passwordHash;
    
    return res.status(201).json({ user: userResponse });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ error: 'User with this email already exists in this business' });
    }
    console.error('Create staff error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

const getQueryFiltersForRead = (req) => {
  if (req.user.role === 'business_admin') {
    return { businessId: req.user.businessId };
  }
  return { schoolId: req.user.schoolId };
};

const getQueryFiltersForWrite = (req) => {
  if (req.user.role === 'business_admin') {
    return { businessId: req.user.businessId };
  }
  // School Admin can only write to school_staff
  return { schoolId: req.user.schoolId, role: 'school_staff' };
};

const list = async (req, res) => {
  try {
    const filters = getQueryFiltersForRead(req);
    if (req.query.role) {
      filters.role = req.query.role;
    }
    const users = await userService.getUsers(filters);
    return res.status(200).json({ users });
  } catch (error) {
    console.error('List users error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

const getById = async (req, res) => {
  try {
    const { userId } = req.params;
    const parsedId = objectIdSchema.safeParse(userId);
    if (!parsedId.success) {
      return res.status(400).json({ error: 'Invalid user ID format' });
    }

    const filters = getQueryFiltersForRead(req);
    const user = await userService.getUserByIdAndScope(userId, filters);

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    return res.status(200).json({ user });
  } catch (error) {
    console.error('Get user error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

const update = async (req, res) => {
  try {
    const { userId } = req.params;
    const parsedId = objectIdSchema.safeParse(userId);
    if (!parsedId.success) {
      return res.status(400).json({ error: 'Invalid user ID format' });
    }

    const parsedBody = updateUserSchema.safeParse(req.body);
    if (!parsedBody.success) {
      return res.status(400).json({ error: parsedBody.error.issues[0].message });
    }

    if (Object.keys(parsedBody.data).length === 0) {
      return res.status(400).json({ error: 'No valid fields provided for update' });
    }

    const filters = getQueryFiltersForWrite(req);
    const user = await userService.updateUser(userId, filters, parsedBody.data);

    if (!user) {
      return res.status(404).json({ error: 'User not found or access denied' });
    }

    return res.status(200).json({ user });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ error: 'User with this email already exists in this business' });
    }
    console.error('Update user error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

const activate = async (req, res) => {
  try {
    const { userId } = req.params;
    const parsedId = objectIdSchema.safeParse(userId);
    if (!parsedId.success) {
      return res.status(400).json({ error: 'Invalid user ID format' });
    }

    const filters = getQueryFiltersForWrite(req);
    const user = await userService.activateUser(userId, filters);

    if (!user) {
      return res.status(404).json({ error: 'User not found or access denied' });
    }

    return res.status(200).json({ user });
  } catch (error) {
    console.error('Activate user error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

const deactivate = async (req, res) => {
  try {
    const { userId } = req.params;
    const parsedId = objectIdSchema.safeParse(userId);
    if (!parsedId.success) {
      return res.status(400).json({ error: 'Invalid user ID format' });
    }

    const filters = getQueryFiltersForWrite(req);
    const user = await userService.deactivateUser(userId, filters);

    if (!user) {
      return res.status(404).json({ error: 'User not found or access denied' });
    }
    
    // Ensure the response excludes passwordHash, handled by the service typically but deactivateUserService returns model
    const userResponse = user.toObject ? user.toObject() : user;
    delete userResponse.passwordHash;

    return res.status(200).json({ user: userResponse });
  } catch (error) {
    if (sendAppError(res, error)) return undefined;
    console.error('Deactivate user error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

module.exports = {
  createSchoolAdmin,
  createBusinessAdmin,
  createStaff,
  list,
  getById,
  update,
  activate,
  deactivate
};
