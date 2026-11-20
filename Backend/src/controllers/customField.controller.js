const School = require('../models/School');
const CustomFieldDefinition = require('../models/CustomFieldDefinition');
const customFieldService = require('../services/customField.service');
const { isObjectIdString, getSingleQueryParam } = require('../utils/validation');
const { AppError, sendAppError } = require('../utils/appError');

/**
 * Resolves the single school a request may act on, verified on the backend (H1).
 * Client-supplied values are never placed in a filter: the returned school `_id`
 * comes from the database lookup.
 *  - Business Admin: `schoolId` is required and must belong to their business.
 *  - School Admin / Staff: always their own school; a different `schoolId` is rejected.
 */
const resolveSchool = async (req, rawSchoolId) => {
  if (rawSchoolId !== undefined && !isObjectIdString(rawSchoolId)) {
    throw new AppError(400, 'INVALID_SCHOOL_ID', 'Invalid schoolId format');
  }
  if (req.user.role === 'business_admin') {
    if (rawSchoolId === undefined) throw new AppError(400, 'SCHOOL_ID_REQUIRED', 'schoolId is required');
    const school = await School.findOne({ _id: rawSchoolId, businessId: req.user.businessId });
    if (!school) throw new AppError(403, 'SCHOOL_ACCESS_DENIED', 'School not found or access denied');
    return school;
  }
  if (rawSchoolId !== undefined && rawSchoolId !== String(req.user.schoolId)) {
    throw new AppError(403, 'SCHOOL_ACCESS_DENIED', 'School not found or access denied');
  }
  return req.school || School.findById(req.user.schoolId);
};

const resolveSchoolFromQuery = (req) => {
  const param = getSingleQueryParam(req.query, 'schoolId');
  if (!param.ok) throw new AppError(400, 'REPEATED_PARAMETER', param.error);
  return resolveSchool(req, param.value);
};

/** Loads a definition the caller may manage; 404 when missing or out of scope. */
const loadDefinition = async (req) => {
  const { definitionId } = req.params;
  if (!isObjectIdString(definitionId)) throw new AppError(400, 'INVALID_ID', 'Invalid custom field ID format');
  const definition = await CustomFieldDefinition.findById(definitionId);
  if (!definition) throw new AppError(404, 'NOT_FOUND', 'Custom field not found');
  if (req.user.role === 'business_admin') {
    const owned = await School.exists({ _id: definition.schoolId, businessId: req.user.businessId });
    if (!owned) throw new AppError(404, 'NOT_FOUND', 'Custom field not found');
  } else if (String(definition.schoolId) !== String(req.user.schoolId)) {
    throw new AppError(404, 'NOT_FOUND', 'Custom field not found');
  }
  return definition;
};

const handle = (label, fn) => async (req, res) => {
  try {
    return await fn(req, res);
  } catch (err) {
    if (sendAppError(res, err)) return undefined;
    console.error(`${label} error:`, err);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

const list = handle('List custom fields', async (req, res) => {
  const school = await resolveSchoolFromQuery(req);
  const status = getSingleQueryParam(req.query, 'status');
  if (!status.ok) throw new AppError(400, 'REPEATED_PARAMETER', status.error);
  if (status.value !== undefined && !['active', 'archived'].includes(status.value)) {
    throw new AppError(400, 'INVALID_STATUS', 'status must be active or archived');
  }
  const fields = await customFieldService.listDefinitions(school._id, { status: status.value });
  return res.status(200).json({ customFieldDefinitions: fields });
});

const create = handle('Create custom field', async (req, res) => {
  const body = req.body || {};
  const school = await resolveSchool(req, body.schoolId === undefined ? undefined : String(body.schoolId));
  const definition = await customFieldService.createDefinition(school._id, body);
  return res.status(201).json({ customFieldDefinition: definition });
});

const update = handle('Update custom field', async (req, res) => {
  const definition = await loadDefinition(req);
  const updated = await customFieldService.updateDefinition(definition, req.body);
  return res.status(200).json({ customFieldDefinition: updated });
});

const archive = handle('Archive custom field', async (req, res) => {
  const definition = await loadDefinition(req);
  const archived = await customFieldService.archiveDefinition(definition);
  return res.status(200).json({ customFieldDefinition: archived });
});

const changeBackfill = handle('Change custom field backfill', async (req, res) => {
  const definition = await loadDefinition(req);
  const updated = await customFieldService.changeBackfill(definition, req.body);
  if (!updated) throw new AppError(409, 'NOT_A_REQUIRED_FIELD', 'Backfill applies only to active required fields');
  return res.status(200).json({ customFieldDefinition: updated });
});

const backfillStatus = handle('Custom field backfill status', async (req, res) => {
  const school = await resolveSchoolFromQuery(req);
  const fields = await customFieldService.backfillStatus(school._id);
  return res.status(200).json({ fields });
});

module.exports = { list, create, update, archive, changeBackfill, backfillStatus };
