const z = require('zod');
const studentAcademicRecordService = require('../services/studentAcademicRecord.service');
const { sendAppError } = require('../utils/appError');
const { readExpectedVersion } = require('../utils/versioning');

const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid ObjectId format');

const createRecordSchema = z.object({
  studentId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid studentId format'),
  academicSessionId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid academicSessionId format'),
  classGrade: z.string().trim().min(1, 'classGrade is required').max(50),
  section: z.string().trim().max(50).optional(),
  rollNumber: z.string().trim().max(50).optional(),
  status: z.enum(['active', 'inactive', 'completed']).optional()
});

const updateRecordSchema = z.object({
  classGrade: z.string().trim().min(1, 'classGrade cannot be empty').max(50).optional(),
  section: z.string().trim().max(50).optional(),
  rollNumber: z.string().trim().max(50).optional(),
  status: z.enum(['active', 'inactive', 'completed']).optional()
});

const getAllowedSchoolIds = async (req) => {
  if (req.user.role === 'business_admin') {
    return await studentAcademicRecordService.getSchoolsByBusiness(req.user.businessId);
  }
  return [req.user.schoolId];
};

const handleDuplicateError = (error, res) => {
  if (sendAppError(res, error)) return undefined;
  if (error.code === 11000) {
    if (error.keyPattern && error.keyPattern.studentId && error.keyPattern.academicSessionId) {
      return res.status(409).json({ error: 'Student already has an academic record for this session' });
    }
    if (error.keyPattern && error.keyPattern.rollNumber) {
      return res.status(409).json({ error: 'This roll number is already in use for this class and section in the selected session' });
    }
    return res.status(409).json({ error: 'A conflict occurred with an existing academic record' });
  }
  console.error('StudentAcademicRecord error:', error);
  return res.status(500).json({ error: 'Internal server error' });
};

const create = async (req, res) => {
  try {
    const parsed = createRecordSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }

    const data = parsed.data;
    const allowedSchoolIds = await getAllowedSchoolIds(req);

    // Validate relationships
    const { student, session, error } = await studentAcademicRecordService.validateRelationships(
      data.studentId,
      data.academicSessionId,
      allowedSchoolIds
    );

    if (error) {
      return res.status(404).json({ error });
    }

    // Historical records check for staff
    if (req.user.role === 'school_staff' && session.status !== 'active') {
      return res.status(403).json({ error: 'Forbidden: School Staff cannot create records for historical sessions' });
    }

    // Prepare payload
    const recordData = {
      ...data,
      schoolId: student.schoolId
    };

    // Clean optional fields
    if (!recordData.section) delete recordData.section;
    if (!recordData.rollNumber) delete recordData.rollNumber;

    const record = await studentAcademicRecordService.createRecord(recordData);
    return res.status(201).json({ record });
  } catch (error) {
    return handleDuplicateError(error, res);
  }
};

const list = async (req, res) => {
  try {
    const allowedSchoolIds = await getAllowedSchoolIds(req);
    
    // Construct query filters explicitly
    const queryFilters = {};
    const allowedQueryKeys = ['studentId', 'academicSessionId', 'classGrade', 'section', 'status'];
    
    for (const key of allowedQueryKeys) {
      if (req.query[key]) {
        if (key === 'studentId' || key === 'academicSessionId') {
          if (!objectIdSchema.safeParse(req.query[key]).success) {
            return res.status(400).json({ error: `Invalid ${key} format` });
          }
        }
        queryFilters[key] = req.query[key];
      }
    }

    const records = await studentAcademicRecordService.getRecords(queryFilters, allowedSchoolIds);
    return res.status(200).json({ records });
  } catch (error) {
    console.error('List records error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

const getById = async (req, res) => {
  try {
    const { recordId } = req.params;
    const parsedId = objectIdSchema.safeParse(recordId);
    if (!parsedId.success) {
      return res.status(400).json({ error: 'Invalid record ID format' });
    }

    const allowedSchoolIds = await getAllowedSchoolIds(req);
    const record = await studentAcademicRecordService.getRecordByIdAndScope(recordId, allowedSchoolIds);

    if (!record) {
      return res.status(404).json({ error: 'Academic record not found' });
    }

    return res.status(200).json({ record });
  } catch (error) {
    console.error('Get record error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

const update = async (req, res) => {
  try {
    const { recordId } = req.params;
    const parsedId = objectIdSchema.safeParse(recordId);
    if (!parsedId.success) {
      return res.status(400).json({ error: 'Invalid record ID format' });
    }

    // R4: the client's version is required for edits (400 if missing/invalid).
    const expectedVersion = readExpectedVersion(req.body);

    const parsedBody = updateRecordSchema.safeParse(req.body);
    if (!parsedBody.success) {
      return res.status(400).json({ error: parsedBody.error.issues[0].message });
    }

    if (Object.keys(parsedBody.data).length === 0) {
      return res.status(400).json({ error: 'No valid fields provided for update' });
    }

    const allowedSchoolIds = await getAllowedSchoolIds(req);
    const existingRecord = await studentAcademicRecordService.getRecordByIdAndScope(recordId, allowedSchoolIds);

    if (!existingRecord) {
      return res.status(404).json({ error: 'Academic record not found or access denied' });
    }

    // Historical records check for staff
    if (req.user.role === 'school_staff') {
      const session = await studentAcademicRecordService.getSessionInfo(existingRecord.academicSessionId);
      if (!session || session.status !== 'active') {
        return res.status(403).json({ error: 'Forbidden: School Staff cannot modify historical records' });
      }
    }

    const record = await studentAcademicRecordService.updateRecord(recordId, allowedSchoolIds, parsedBody.data, expectedVersion);
    if (!record) {
      return res.status(404).json({ error: 'Academic record not found or access denied' });
    }
    return res.status(200).json({ record });
  } catch (error) {
    return handleDuplicateError(error, res);
  }
};

module.exports = {
  create,
  list,
  getById,
  update
};
