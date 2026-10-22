const z = require('zod');
const studentService = require('../services/student.service');

const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid ObjectId format');

const createStudentSchema = z.object({
  schoolId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid schoolId').optional(),
  schoolStudentId: z.string().trim().min(1, 'School Student ID is required'),
  firstName: z.string().trim().min(1, 'First name is required'),
  middleName: z.string().trim().optional(),
  lastName: z.string().trim().optional(),
  dateOfBirth: z.string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format')
    .refine((val) => {
      const d = new Date(val);
      return !isNaN(d.getTime()) && d.toISOString().startsWith(val);
    }, { message: 'Invalid calendar date' })
    .refine((val) => new Date(val) < new Date(), { message: 'Date of birth must be in the past' }),
  fatherName: z.string().trim().optional(),
  motherName: z.string().trim().optional(),
  guardianName: z.string().trim().optional(),
  primaryContactName: z.string().trim().min(1, 'Primary contact name is required')
    .regex(/^[^0-9]+$/, 'Primary contact name cannot contain numbers'),
  primaryContactPhone: z.string().trim().regex(/^\d{10}$/, 'Primary contact phone must be exactly 10 digits'),
  email: z.string().trim().email('Invalid email format').optional().or(z.literal('')),
  address: z.string().trim().min(1, 'Address is required')
});

const updateStudentSchema = createStudentSchema.partial();

const getAllowedSchoolIds = async (req) => {
  if (req.user.role === 'business_admin') {
    return await studentService.getSchoolsByBusiness(req.user.businessId);
  }
  return [req.user.schoolId];
};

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

    const student = await studentService.createStudent(data);
    return res.status(201).json({ student });
  } catch (error) {
    if (error.code === 11000 && error.keyPattern && error.keyPattern.schoolId && error.keyPattern.schoolStudentId) {
      return res.status(409).json({ error: 'A student with this School Student ID already exists in this school' });
    }
    console.error('Create student error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

const list = async (req, res) => {
  try {
    const allowedSchoolIds = await getAllowedSchoolIds(req);
    
    const { name, cardoraStudentId, schoolStudentId, status } = req.query;
    const filters = {};

    if (name) {
      // Basic regex search across first/last names
      filters.$or = [
        { firstName: { $regex: name, $options: 'i' } },
        { lastName: { $regex: name, $options: 'i' } }
      ];
    }
    if (cardoraStudentId) filters.cardoraStudentId = cardoraStudentId;
    if (schoolStudentId) filters.schoolStudentId = schoolStudentId;
    if (status) filters.status = status;

    const students = await studentService.getStudents(filters, allowedSchoolIds);
    return res.status(200).json({ students });
  } catch (error) {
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

    return res.status(200).json({ student });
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

    const parsedBody = updateStudentSchema.safeParse(req.body);
    if (!parsedBody.success) {
      return res.status(400).json({ error: parsedBody.error.issues[0].message });
    }
    
    // Disallow moving student across schools
    delete parsedBody.data.schoolId;

    if (parsedBody.data.dateOfBirth) {
        parsedBody.data.dateOfBirth = new Date(parsedBody.data.dateOfBirth);
    }

    const allowedSchoolIds = await getAllowedSchoolIds(req);
    const student = await studentService.updateStudent(studentId, allowedSchoolIds, parsedBody.data);

    if (!student) {
      return res.status(404).json({ error: 'Student not found or access denied' });
    }

    return res.status(200).json({ student });
  } catch (error) {
    if (error.code === 11000 && error.keyPattern && error.keyPattern.schoolId && error.keyPattern.schoolStudentId) {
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
    const student = await studentService.activateStudent(studentId, allowedSchoolIds);

    if (!student) {
      return res.status(404).json({ error: 'Student not found or access denied' });
    }

    return res.status(200).json({ student });
  } catch (error) {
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
    const student = await studentService.deactivateStudent(studentId, allowedSchoolIds);

    if (!student) {
      return res.status(404).json({ error: 'Student not found or access denied' });
    }

    return res.status(200).json({ student });
  } catch (error) {
    console.error('Deactivate student error:', error);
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
