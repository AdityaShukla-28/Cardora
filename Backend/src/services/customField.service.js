const z = require('zod');
const CustomFieldDefinition = require('../models/CustomFieldDefinition');
const StudentCustomFieldValue = require('../models/StudentCustomFieldValue');
const CardRequirement = require('../models/CardRequirement');
const Student = require('../models/Student');
const { AppError } = require('../utils/appError');
const { objectIdSchema } = require('../utils/validation');

/**
 * R5 — custom fields (DEC-005, DEC-017, Recovery §18–20).
 *
 * Definitions are school-specific and archived, never hard-deleted. Values live in
 * StudentCustomFieldValue (one per student per definition) and are written only
 * together with a version-checked Student write (R4), inside one transaction.
 */

const TEXT_MAX_LENGTH = 500;
const BACKFILL_DAYS = 30;
const MAX_EXTEND_DAYS = 365;
const DAY_MS = 24 * 60 * 60 * 1000;
const FIELD_TYPES = ['text', 'number', 'date', 'select', 'boolean'];

// ---------------------------------------------------------------------------
// Definitions
// ---------------------------------------------------------------------------

const nameSchema = z.string().trim().min(1, 'Field name is required').max(255, 'Field name must be at most 255 characters');
const optionsSchema = z.array(z.string().trim().min(1, 'Options cannot be empty').max(255, 'Options must be at most 255 characters'))
  .max(100, 'A select field can have at most 100 options');

const createDefinitionSchema = z.object({
  name: nameSchema,
  type: z.enum(FIELD_TYPES, { message: `type must be one of: ${FIELD_TYPES.join(', ')}` }),
  required: z.boolean().optional(),
  options: optionsSchema.optional()
});

const updateDefinitionSchema = z.object({
  name: nameSchema.optional(),
  type: z.string().optional(), // accepted only to give a clear "immutable" error
  required: z.boolean().optional(),
  options: optionsSchema.optional()
});

const backfillActionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('enforce') }),
  z.object({ action: z.literal('extend'), days: z.number().int().min(1).max(MAX_EXTEND_DAYS) })
]);

const firstIssue = (parsed) => parsed.error.issues[0].message;

/** Select options: required and unique (case-insensitive) for select; forbidden otherwise. */
const normalizeOptions = (type, options) => {
  if (type !== 'select') {
    if (options && options.length > 0) throw new AppError(400, 'INVALID_FIELD_DEFINITION', 'Options are only allowed for select fields');
    return [];
  }
  if (!options || options.length === 0) throw new AppError(400, 'INVALID_FIELD_DEFINITION', 'A select field needs at least one option');
  const seen = new Set();
  for (const o of options) {
    const key = o.toLowerCase();
    if (seen.has(key)) throw new AppError(400, 'INVALID_FIELD_DEFINITION', `Duplicate option: ${o}`);
    seen.add(key);
  }
  return options;
};

const duplicateNameError = () => new AppError(409, 'DUPLICATE_FIELD_NAME', 'A custom field with this name already exists in this school');

const newBackfillEnd = (now = new Date()) => new Date(now.getTime() + BACKFILL_DAYS * DAY_MS);

const listDefinitions = async (schoolId, { status } = {}) => {
  const filter = { schoolId };
  if (status) filter.status = status;
  return CustomFieldDefinition.find(filter).sort({ createdAt: 1, _id: 1 });
};

const findDefinitionInSchool = async (definitionId, schoolId) =>
  CustomFieldDefinition.findOne({ _id: definitionId, schoolId });

const createDefinition = async (schoolId, body) => {
  const parsed = createDefinitionSchema.safeParse(body || {});
  if (!parsed.success) throw new AppError(400, 'INVALID_FIELD_DEFINITION', firstIssue(parsed));
  const { name, type, required = false } = parsed.data;
  const options = normalizeOptions(type, parsed.data.options);
  try {
    return await CustomFieldDefinition.create({
      schoolId, name, type, required, options, status: 'active',
      // A field that is required from creation gives existing students the backfill window;
      // new students must satisfy it immediately.
      backfillEndsAt: required ? newBackfillEnd() : null
    });
  } catch (err) {
    if (err.code === 11000) throw duplicateNameError();
    throw err;
  }
};

const updateDefinition = async (definition, body) => {
  const parsed = updateDefinitionSchema.safeParse(body || {});
  if (!parsed.success) throw new AppError(400, 'INVALID_FIELD_DEFINITION', firstIssue(parsed));
  const data = parsed.data;
  if (definition.status !== 'active') {
    throw new AppError(409, 'FIELD_ARCHIVED', 'Archived custom fields cannot be changed');
  }
  if (data.type !== undefined && data.type !== definition.type) {
    throw new AppError(400, 'FIELD_TYPE_IMMUTABLE', 'The type of a custom field cannot be changed after creation');
  }

  const set = {};
  if (data.name !== undefined) set.name = data.name;
  if (data.options !== undefined) set.options = normalizeOptions(definition.type, data.options);
  if (data.required !== undefined && data.required !== definition.required) {
    set.required = data.required;
    // Newly required → 30-day backfill for existing students; no longer required → no window.
    set.backfillEndsAt = data.required ? newBackfillEnd() : null;
  }
  if (Object.keys(set).length === 0) {
    throw new AppError(400, 'NO_CHANGES', 'No valid fields provided for update');
  }

  try {
    const updated = await CustomFieldDefinition.findOneAndUpdate(
      { _id: definition._id, schoolId: definition.schoolId, status: 'active' },
      { $set: set, $inc: { __v: 1 } },
      { returnDocument: 'after', runValidators: true }
    );
    if (!updated) throw new AppError(409, 'FIELD_ARCHIVED', 'Archived custom fields cannot be changed');
    return updated;
  } catch (err) {
    if (err.code === 11000) throw duplicateNameError();
    throw err;
  }
};

const archiveDefinition = async (definition) => {
  if (definition.status === 'archived') return definition;
  // A field referenced by the school's ACTIVE CardRequirement must stay active,
  // otherwise the active requirement would point at an archived field (DEC-062/069).
  const inUse = await CardRequirement.exists({
    schoolId: definition.schoolId,
    status: 'active',
    'requiredFields.customFieldDefinitionId': definition._id
  });
  if (inUse) {
    throw new AppError(409, 'FIELD_IN_ACTIVE_REQUIREMENT', 'This field is used by the active card requirement. Update or replace the requirement first.');
  }
  // Values are preserved (history); the field simply stops accepting new values.
  return CustomFieldDefinition.findOneAndUpdate(
    { _id: definition._id, schoolId: definition.schoolId },
    { $set: { status: 'archived', backfillEndsAt: null }, $inc: { __v: 1 } },
    { returnDocument: 'after' }
  );
};

/** BA/SA: end the backfill now ("enforce") or extend it by N days. */
const changeBackfill = async (definition, body) => {
  const parsed = backfillActionSchema.safeParse(body || {});
  if (!parsed.success) throw new AppError(400, 'INVALID_BACKFILL_ACTION', 'action must be "enforce", or "extend" with days between 1 and 365');
  if (definition.status !== 'active' || !definition.required) {
    throw new AppError(409, 'NOT_A_REQUIRED_FIELD', 'Backfill applies only to active required fields');
  }
  const now = new Date();
  let backfillEndsAt;
  if (parsed.data.action === 'enforce') {
    backfillEndsAt = now;
  } else {
    const base = definition.backfillEndsAt && definition.backfillEndsAt > now ? definition.backfillEndsAt : now;
    backfillEndsAt = new Date(base.getTime() + parsed.data.days * DAY_MS);
  }
  return CustomFieldDefinition.findOneAndUpdate(
    { _id: definition._id, schoolId: definition.schoolId, status: 'active', required: true },
    { $set: { backfillEndsAt }, $inc: { __v: 1 } },
    { returnDocument: 'after' }
  );
};

const isInBackfill = (definition, now = new Date()) =>
  !!definition.backfillEndsAt && definition.backfillEndsAt > now;

/**
 * Backfill progress for active required fields. Only ACTIVE students count;
 * inactive and archived students are excluded from totals and completions.
 */
const backfillStatus = async (schoolId) => {
  const defs = await CustomFieldDefinition.find({ schoolId, status: 'active', required: true }).sort({ createdAt: 1, _id: 1 });
  const activeStudents = await Student.countDocuments({ schoolId, status: 'active' });
  const now = new Date();
  const result = [];
  for (const def of defs) {
    const [row] = await StudentCustomFieldValue.aggregate([
      { $match: { schoolId: def.schoolId, customFieldDefinitionId: def._id } },
      { $lookup: { from: Student.collection.collectionName, localField: 'studentId', foreignField: '_id', as: 'student' } },
      { $match: { 'student.status': 'active', 'student.schoolId': def.schoolId } },
      { $count: 'completed' }
    ]);
    const completed = row ? row.completed : 0;
    result.push({
      customFieldDefinitionId: def._id,
      name: def.name,
      backfillEndsAt: def.backfillEndsAt,
      inBackfill: isInBackfill(def, now),
      activeStudents,
      completed,
      missing: Math.max(activeStudents - completed, 0)
    });
  }
  return result;
};

// ---------------------------------------------------------------------------
// Values
// ---------------------------------------------------------------------------

const valueInputSchema = z.array(z.object({
  customFieldDefinitionId: objectIdSchema,
  value: z.any()
})).max(200, 'Too many custom field values');

const isEmpty = (v) => v === null || v === undefined || (typeof v === 'string' && v.trim() === '');

const sameValue = (a, b) => {
  if (a instanceof Date || b instanceof Date) {
    return a instanceof Date && b instanceof Date && a.getTime() === b.getTime();
  }
  return a === b;
};

/** Validates one value against its definition. Returns the value to store, or null to clear. */
const coerceValue = (def, raw) => {
  if (isEmpty(raw)) return { value: null };
  switch (def.type) {
    case 'text': {
      if (typeof raw !== 'string') return { error: 'must be text' };
      const v = raw.trim();
      if (v.length > TEXT_MAX_LENGTH) return { error: `must be at most ${TEXT_MAX_LENGTH} characters` };
      return { value: v };
    }
    case 'number':
      if (typeof raw !== 'number' || !Number.isFinite(raw)) return { error: 'must be a number' };
      return { value: raw };
    case 'date': {
      if (typeof raw !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return { error: 'must be a date (YYYY-MM-DD)' };
      const d = new Date(`${raw}T00:00:00.000Z`);
      if (Number.isNaN(d.getTime()) || !d.toISOString().startsWith(raw)) return { error: 'must be a valid calendar date' };
      return { value: d };
    }
    case 'select':
      if (typeof raw !== 'string' || !def.options.includes(raw)) return { error: 'must be one of the field options' };
      return { value: raw };
    case 'boolean':
      if (typeof raw !== 'boolean') return { error: 'must be true or false' };
      return { value: raw };
    default:
      return { error: 'has an unsupported type' };
  }
};

/**
 * Validates a student's custom-field input BEFORE any write.
 *
 * Rules (R5):
 *  - only definitions of the student's school; no duplicates
 *  - archived fields cannot receive new values (an unchanged value may be resent)
 *  - type-specific validation (text ≤ 500 characters)
 *  - clearing an existing value of a required field is always rejected
 *  - new students must satisfy every active required field immediately
 *  - existing students: a missing required value is a WARNING while the field's
 *    backfill window is open and an ERROR after it has ended
 *
 * @returns {{ ops: Array<{ definition, value }>, warnings: Array, errors: Array }}
 */
const prepareStudentValues = async ({ schoolId, studentId, input, isNew }) => {
  const parsed = valueInputSchema.safeParse(input === undefined ? [] : input);
  if (!parsed.success) {
    return { ops: [], warnings: [], errors: [{ message: firstIssue(parsed) }] };
  }
  const entries = parsed.data;
  const definitions = await CustomFieldDefinition.find({ schoolId });
  const byId = new Map(definitions.map((d) => [String(d._id), d]));
  const existing = studentId ? await StudentCustomFieldValue.find({ studentId, schoolId }) : [];
  const existingById = new Map(existing.map((v) => [String(v.customFieldDefinitionId), v.value]));

  const errors = [];
  const warnings = [];
  const ops = [];
  const finalValues = new Map(existingById);
  const seen = new Set();
  const now = new Date();

  for (const { customFieldDefinitionId: id, value: raw } of entries) {
    if (seen.has(id)) { errors.push({ customFieldDefinitionId: id, message: 'is listed more than once' }); continue; }
    seen.add(id);
    const def = byId.get(id);
    if (!def) { errors.push({ customFieldDefinitionId: id, message: 'is not a custom field of this school' }); continue; }

    const coerced = coerceValue(def, raw);
    if (coerced.error) { errors.push({ customFieldDefinitionId: id, name: def.name, message: `${def.name} ${coerced.error}` }); continue; }

    const had = existingById.has(id);
    const unchanged = had ? sameValue(existingById.get(id), coerced.value) : coerced.value === null;
    if (unchanged) continue; // nothing to write (also allows resending archived values unchanged)

    if (def.status !== 'active') {
      errors.push({ customFieldDefinitionId: id, name: def.name, message: `${def.name} is archived and cannot receive new values` });
      continue;
    }
    if (coerced.value === null && had && def.required) {
      errors.push({ customFieldDefinitionId: id, name: def.name, message: `${def.name} is required and cannot be cleared` });
      continue;
    }
    ops.push({ definition: def, value: coerced.value });
    if (coerced.value === null) finalValues.delete(id); else finalValues.set(id, coerced.value);
  }

  for (const def of definitions) {
    if (def.status !== 'active' || !def.required) continue;
    if (finalValues.has(String(def._id))) continue;
    if (!isNew && isInBackfill(def, now)) {
      warnings.push({
        customFieldDefinitionId: def._id, name: def.name, backfillEndsAt: def.backfillEndsAt,
        message: `${def.name} is required; please add it before ${def.backfillEndsAt.toISOString().slice(0, 10)}`
      });
    } else {
      errors.push({ customFieldDefinitionId: def._id, name: def.name, message: `${def.name} is required` });
    }
  }

  return { ops, warnings, errors };
};

const validationError = (errors) =>
  new AppError(400, 'CUSTOM_FIELD_VALIDATION', errors[0].message, { errors });

/**
 * Applies prepared value operations inside the caller's transaction. Re-checks,
 * inside the transaction, that every written field is still active.
 */
const applyStudentValues = async ({ schoolId, studentId, ops, session }) => {
  if (ops.length === 0) return;
  const ids = ops.map((o) => o.definition._id);
  const stillActive = await CustomFieldDefinition.countDocuments(
    { _id: { $in: ids }, schoolId, status: 'active' }, { session }
  );
  if (stillActive !== ids.length) {
    throw new AppError(409, 'FIELD_ARCHIVED', 'A custom field was archived while saving. Reload and try again.');
  }
  for (const { definition, value } of ops) {
    const key = { studentId, customFieldDefinitionId: definition._id };
    if (value === null) {
      await StudentCustomFieldValue.deleteOne({ ...key, schoolId }, { session });
    } else {
      await StudentCustomFieldValue.updateOne(
        key,
        { $set: { value, schoolId } },
        { upsert: true, session }
      );
    }
  }
};

/** All stored values of a student, including values of archived fields (read-only history). */
const getStudentValues = async (studentId, schoolId) => {
  const values = await StudentCustomFieldValue.find({ studentId, schoolId }).lean();
  if (values.length === 0) return [];
  const defs = await CustomFieldDefinition.find({ _id: { $in: values.map((v) => v.customFieldDefinitionId) }, schoolId }).lean();
  const defById = new Map(defs.map((d) => [String(d._id), d]));
  return values
    .filter((v) => defById.has(String(v.customFieldDefinitionId)))
    .map((v) => {
      const d = defById.get(String(v.customFieldDefinitionId));
      return {
        customFieldDefinitionId: v.customFieldDefinitionId,
        name: d.name,
        type: d.type,
        archived: d.status === 'archived',
        value: d.type === 'date' && v.value instanceof Date ? v.value.toISOString().slice(0, 10) : v.value
      };
    });
};

module.exports = {
  TEXT_MAX_LENGTH,
  BACKFILL_DAYS,
  listDefinitions,
  findDefinitionInSchool,
  createDefinition,
  updateDefinition,
  archiveDefinition,
  changeBackfill,
  backfillStatus,
  isInBackfill,
  prepareStudentValues,
  applyStudentValues,
  validationError,
  getStudentValues
};
