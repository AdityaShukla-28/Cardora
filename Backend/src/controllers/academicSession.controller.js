const z = require('zod');
const academicSessionService = require('../services/academicSession.service');

const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid ObjectId format');

const createAcademicSessionSchema = z.object({
  schoolId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid schoolId').optional(),
  session: z.string().trim().min(1, 'Session is required').max(50, 'Session must be at most 50 characters'),
  status: z.enum(['active', 'archived']).optional()
});

const updateAcademicSessionSchema = z.object({
  session: z.string().trim().min(1, 'Session is required').max(50, 'Session must be at most 50 characters').optional()
});

const getAllowedSchoolIds = async (req) => {
  if (req.user.role === 'business_admin') {
    return await academicSessionService.getSchoolsByBusiness(req.user.businessId);
  }
  return [req.user.schoolId];
};

const handleDuplicateError = (error, res) => {
  if (error.code === 11000) {
    if (error.keyPattern && error.keyPattern.session) {
      return res.status(409).json({ error: 'This academic session already exists for this school' });
    }
    if (error.keyPattern && error.keyPattern.schoolId) {
      return res.status(409).json({ error: 'An active session already exists for this school. Please archive it first.' });
    }
    return res.status(409).json({ error: 'A conflict occurred with an existing academic session' });
  }
  console.error('Academic Session error:', error);
  return res.status(500).json({ error: 'Internal server error' });
};

const create = async (req, res) => {
  try {
    const parsed = createAcademicSessionSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }

    const data = parsed.data;

    let targetSchoolId;
    if (req.user.role === 'business_admin') {
      if (!data.schoolId) {
        return res.status(400).json({ error: 'schoolId is required for Business Admin' });
      }
      const isValid = await academicSessionService.isSchoolInBusiness(data.schoolId, req.user.businessId);
      if (!isValid) {
        return res.status(403).json({ error: 'Forbidden: School does not belong to this business' });
      }
      targetSchoolId = data.schoolId;
    } else {
      targetSchoolId = req.user.schoolId.toString();
    }

    const session = await academicSessionService.createSession(targetSchoolId, data.session, data.status);
    return res.status(201).json({ session });
  } catch (error) {
    return handleDuplicateError(error, res);
  }
};

const list = async (req, res) => {
  try {
    const allowedSchoolIds = await getAllowedSchoolIds(req);
    const sessions = await academicSessionService.getSessions(allowedSchoolIds);
    return res.status(200).json({ sessions });
  } catch (error) {
    console.error('List academic sessions error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

const getById = async (req, res) => {
  try {
    const { sessionId } = req.params;
    const parsedId = objectIdSchema.safeParse(sessionId);
    if (!parsedId.success) {
      return res.status(400).json({ error: 'Invalid session ID format' });
    }

    const allowedSchoolIds = await getAllowedSchoolIds(req);
    const session = await academicSessionService.getSessionByIdAndScope(sessionId, allowedSchoolIds);

    if (!session) {
      return res.status(404).json({ error: 'Academic session not found' });
    }

    return res.status(200).json({ session });
  } catch (error) {
    console.error('Get academic session error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

const update = async (req, res) => {
  try {
    const { sessionId } = req.params;
    const parsedId = objectIdSchema.safeParse(sessionId);
    if (!parsedId.success) {
      return res.status(400).json({ error: 'Invalid session ID format' });
    }

    const parsedBody = updateAcademicSessionSchema.safeParse(req.body);
    if (!parsedBody.success) {
      return res.status(400).json({ error: parsedBody.error.issues[0].message });
    }

    if (Object.keys(parsedBody.data).length === 0) {
      return res.status(400).json({ error: 'No valid fields provided for update' });
    }

    const allowedSchoolIds = await getAllowedSchoolIds(req);
    const session = await academicSessionService.updateSession(sessionId, allowedSchoolIds, parsedBody.data);

    if (!session) {
      return res.status(404).json({ error: 'Academic session not found or access denied' });
    }

    return res.status(200).json({ session });
  } catch (error) {
    return handleDuplicateError(error, res);
  }
};

const activate = async (req, res) => {
  try {
    const { sessionId } = req.params;
    const parsedId = objectIdSchema.safeParse(sessionId);
    if (!parsedId.success) {
      return res.status(400).json({ error: 'Invalid session ID format' });
    }

    const allowedSchoolIds = await getAllowedSchoolIds(req);
    const session = await academicSessionService.activateSession(sessionId, allowedSchoolIds);

    if (!session) {
      return res.status(404).json({ error: 'Academic session not found or access denied' });
    }

    return res.status(200).json({ session });
  } catch (error) {
    return handleDuplicateError(error, res);
  }
};

const archive = async (req, res) => {
  try {
    const { sessionId } = req.params;
    const parsedId = objectIdSchema.safeParse(sessionId);
    if (!parsedId.success) {
      return res.status(400).json({ error: 'Invalid session ID format' });
    }

    const allowedSchoolIds = await getAllowedSchoolIds(req);
    const session = await academicSessionService.archiveSession(sessionId, allowedSchoolIds);

    if (!session) {
      return res.status(404).json({ error: 'Academic session not found or access denied' });
    }

    return res.status(200).json({ session });
  } catch (error) {
    console.error('Archive session error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

module.exports = {
  create,
  list,
  getById,
  update,
  activate,
  archive
};
