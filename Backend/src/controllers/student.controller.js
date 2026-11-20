const z = require('zod');
const studentService = require('../services/student.service');
const customFieldService = require('../services/customField.service');
const { getCardReadiness } = require('../services/cardReadiness.service');
const { runInTransaction } = require('../utils/transaction');
const { AppError, sendAppError } = require('../utils/appError');
const { readExpectedVersion } = require('../utils/versioning');
const { getSingleQueryParam } = require('../utils/validation');
const { buildStudentListQuery } = require('../utils/studentSearch');

const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid ObjectId format');

const createStudentSchema = z.object({
  schoolId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid schoolId').optional(),
  // Batch 0 (L3): every free-text field has an upper bound.
  schoolStudentId: z.string().trim().min(1, 'School Student ID is required').max(50, 'School Student ID must be at most 50 characters'),
  firstName: z.string().trim().min(1, 'First name is required').max(100, 'First name must be at most 100 characters'),
  middleName: z.string().trim().max(100, 'Middle name must be at most 100 characters').optional(),
  lastName: z.string().trim().max(100, 'Last name must be at most 100 characters').optional(),
  dateOfBirth: z.string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format')
    .refine((val) => {
      const d = new Date(val);
      return !isNaN(d.getTime()) && d.toISOString().startsWith(val);
    }, { message: 'Invalid calendar date' })
    .refine((val) => new Date(val) < new Date(), { message: 'Date of birth must be in the past' }),
  fatherName: z.string().trim().max(100, 'Father name must be at most 100 characters').optional(),
  motherName: z.string().trim().max(100, 'Mother name must be at most 100 characters').optional(),
  guardianName: z.string().trim().max(100, 'Guardian name must be at most 100 characters').optional(),
  primaryContactName: z.string().trim().min(1, 'Primary contact name is required').max(100, 'Primary contact name must be at most 100 characters')
    .regex(/^[^0-9]+$/, 'Primary contact name cannot contain numbers'),
  primaryContactPhone: z.string().trim().regex(/^\d{10}$/, 'Primary contact phone must be exactly 10 digits'),
  email: z.string().trim().max(254, 'Email must be at most 254 characters').email('Invalid email format').optional().or(z.literal('')),
  address: z.string().trim().min(1, 'Address is required').max(500, 'Address must be at most 500 characters')
});

const updateStudentSchema = createStudentSchema.partial();

const getAllowedSchoolIds = async (req) => {
  if (req.user.role === 'business_admin') {
    return await studentService.getSchoolsByBusiness(req.user.businessId);
  }
  return [req.user.schoolId];
};

const isDuplicateSchoolStudentId = (error) =>
  error.code === 11000 && error.keyPattern && error.keyPattern.schoolId && error.keyPattern.schoolStudentId;

const isDuplicateCardoraStudentId = (error) =>
  error.code === 11000 && error.keyPattern && error.keyPattern.cardoraStudentId;

const create = async (req, res) => {
  try {
    const parsed = createStudentSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0].message });
    }

    const data = parsed.data;

    // Resolve schoolId securely
    let targetSchoolId;
    if (req.user.role === 'business_admin') {
      if (!data.schoolId) {
        return res.status(400).json({ error: 'schoolId is required for Business Admin' });
      }
      const isValid = await studentService.isSchoolInBusiness(data.schoolId, req.user.businessId);
      if (!isValid) {
        return res.status(403).json({ error: 'Forbidden: School does not belong to this business' });
      }
      targetSchoolId = data.schoolId;
    } else {
      targetSchoolId = req.user.schoolId.toString();
    }

    data.schoolId = targetSchoolId;
    data.dateOfBirth = new Date(data.dateOfBirth);

    // R5: new students must satisfy every active required custom field immediately.
    const prepared = await customFieldService.prepareStudentValues({
      schoolId: targetSchoolId, studentId: null, input: req.body.customFieldValues, isNew: true
    });
    if (prepared.errors.length) throw customFieldService.validationError(prepared.errors);

    // Student and its values are written in one transaction (all or nothing).
    let student;
    for (let attempt = 1; ; attempt += 1) {
      try {
        student = await runInTransaction(async (session) => {
          const created = await studentService.createStudent({ ...data }, { session });
          await customFieldService.applyStudentValues({ schoolId: created.schoolId, studentId: created._id, ops: prepared.ops, session });
          return created;
        });
        break;
      } catch (error) {
        // Globally unique cardoraStudentId collision: regenerate (whole transaction).
        if (isDuplicateCardoraStudentId(error) && attempt < 3) continue;
        throw error;
      }
    }

    const customFieldValues = await customFieldService.getStudentValues(student._id, student.schoolId);
    return res.status(201).json({ student, customFieldValues, warnings: prepared.warnings });
  } catch (error) {
    if (sendAppError(res, error)) return undefined;
    if (isDuplicateSchoolStudentId(error)) {
      return res.status(409).json({ error: 'A student with this School Student ID already exists in this school' });
    }
    console.error('Create student error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

/**
 * R6: server-side search and pagination. Every query parameter must appear at
 * most once; tenant scope ($in of the caller's schools) is always applied last.
 */
const list = async (req, res) => {
  try {
    const params = {};
    for (const key of ['name', 'page', 'pageSize', 'status', 'cardoraStudentId', 'schoolStudentId']) {
      const p = getSingleQueryParam(req.query, key);
      if (!p.ok) throw new AppError(400, 'REPEATED_PARAMETER', p.error);
      params[key] = p.value;
    }
    const { filter, page, pageSize } = buildStudentListQuery(params);

    const allowedSchoolIds = await getAllowedSchoolIds(req);
    const { students, total } = await studentService.listStudentsPage(filter, allowedSchoolIds, { page, pageSize });
    return res.status(200).json({
      students,
      pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) }
    });
  } catch (error) {
    if (sendAppError(res, error)) return undefined;
    console.error('List students error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

const getById = async (req, res) => {
  try {
    const { studentId } = req.params;
    const parsedId = objectIdSchema.safeParse(studentId);
    if (!parsedId.success) {
      return res.status(400).json({ error: 'Invalid student ID format' });
    }

    const allowedSchoolIds = await getAllowedSchoolIds(req);
    const student = await studentService.getStudentByIdAndScope(studentId, allowedSchoolIds);

    if (!student) {
      return res.status(404).json({ error: 'Student not found' });
    }

    // R5: values of archived fields are included (read-only history).
    const customFieldValues = await customFieldService.getStudentValues(student._id, student.schoolId);
    return res.status(200).json({ student, customFieldValues });
  } catch (error) {
    console.error('Get student error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

const update = async (req, res) => {
  try {
    const { studentId } = req.params;
    const parsedId = objectIdSchema.safeParse(studentId);
    if (!parsedId.success) {
      return res.status(400).json({ error: 'Invalid student ID format' });
    }

    // R4: the client's version is required for edits (400 if missing/invalid).
    const expectedVersion = readExpectedVersion(req.body);

    const parsedBody = updateStudentSchema.safeParse(req.body);
    if (!parsedBody.success) {
      return res.status(400).json({ error: parsedBody.error.issues[0].message });
    }

    // Disallow moving student across schools
    delete parsedBody.data.schoolId;

    const hasCustomValues = req.body.customFieldValues !== undefined;
    if (Object.keys(parsedBody.data).length === 0 && !hasCustomValues) {
      return res.status(400).json({ error: 'No valid fields provided for update' });
    }

    if (parsedBody.data.dateOfBirth) {
        parsedBody.data.dateOfBirth = new Date(parsedBody.data.dateOfBirth);
    }

    const allowedSchoolIds = await getAllowedSchoolIds(req);
    const existing = await studentService.getStudentByIdAndScope(studentId, allowedSchoolIds);
    if (!existing) {
      return res.status(404).json({ error: 'Student not found or access denied' });
    }

    // R5: validate every custom value before writing anything.
    const prepared = await customFieldService.prepareStudentValues({
      schoolId: existing.schoolId, studentId: existing._id, input: req.body.customFieldValues, isNew: false
    });
    if (prepared.errors.length) throw customFieldService.validationError(prepared.errors);

    // R4 + R5: the version-checked Student write and the value writes commit together.
    const student = await runInTransaction(async (session) => {
      const updated = await studentService.updateStudent(studentId, allowedSchoolIds, parsedBody.data, expectedVersion, { session });
      if (!updated) return null;
      await customFieldService.applyStudentValues({ schoolId: updated.schoolId, studentId: updated._id, ops: prepared.ops, session });
      return updated;
    });

    if (!student) {
      return res.status(404).json({ error: 'Student not found or access denied' });
    }

    const customFieldValues = await customFieldService.getStudentValues(student._id, student.schoolId);
    return res.status(200).json({ student, customFieldValues, warnings: prepared.warnings });
  } catch (error) {
    if (sendAppError(res, error)) return undefined;
    if (isDuplicateSchoolStudentId(error)) {
      return res.status(409).json({ error: 'A student with this School Student ID already exists in this school' });
    }
    console.error('Update student error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

const activate = async (req, res) => {
  try {
    const { studentId } = req.params;
    const parsedId = objectIdSchema.safeParse(studentId);
    if (!parsedId.success) {
      return res.status(400).json({ error: 'Invalid student ID format' });
    }

    const allowedSchoolIds = await getAllowedSchoolIds(req);
    const expectedVersion = readExpectedVersion(req.body, { required: false });
    const student = await studentService.activateStudent(studentId, allowedSchoolIds, expectedVersion);

    if (!student) {
      return res.status(404).json({ error: 'Student not found or access denied' });
    }

    return res.status(200).json({ student });
  } catch (error) {
    if (sendAppError(res, error)) return undefined;
    console.error('Activate student error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

const deactivate = async (req, res) => {
  try {
    const { studentId } = req.params;
    const parsedId = objectIdSchema.safeParse(studentId);
    if (!parsedId.success) {
      return res.status(400).json({ error: 'Invalid student ID format' });
    }

    const allowedSchoolIds = await getAllowedSchoolIds(req);
    const expectedVersion = readExpectedVersion(req.body, { required: false });
    const student = await studentService.deactivateStudent(studentId, allowedSchoolIds, expectedVersion);

    if (!student) {
      return res.status(404).json({ error: 'Student not found or access denied' });
    }

    return res.status(200).json({ student });
  } catch (error) {
    if (sendAppError(res, error)) return undefined;
    console.error('Deactivate student error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

/** R5: card-production readiness against the school's active CardRequirement. */
const cardReadiness = async (req, res) => {
  try {
    const { studentId } = req.params;
    if (!objectIdSchema.safeParse(studentId).success) {
      return res.status(400).json({ error: 'Invalid student ID format' });
    }
    const allowedSchoolIds = await getAllowedSchoolIds(req);
    const student = await studentService.getStudentByIdAndScope(studentId, allowedSchoolIds);
    if (!student) {
      return res.status(404).json({ error: 'Student not found' });
    }
    const readiness = await getCardReadiness(student);
    return res.status(200).json({ readiness });
  } catch (error) {
    console.error('Card readiness error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

module.exports = {
  create,
  list,
  getById,
  update,
  activate,
  deactivate,
  cardReadiness
};
