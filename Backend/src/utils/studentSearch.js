const { AppError } = require('./appError');

/**
 * R6 — student search and pagination rules.
 *
 *  - name: 1–100 characters after trimming, at most 5 whitespace-separated tokens.
 *    Matching is case-insensitive SUBSTRING matching on firstName/lastName only
 *    (never middleName). User input is escaped, so it is always matched literally.
 *      1 token  : firstName OR lastName contains it
 *      2 tokens : (first ~ a AND last ~ b) OR (first ~ b AND last ~ a)
 *      3+ tokens: every token matches firstName or lastName, AND at least one token
 *                 matches firstName AND at least one token matches lastName
 *    A student without a last name therefore never matches a multi-word query.
 *  - page: integer ≥ 1 (default 1); pageSize: integer 1–100 (default 25).
 *  - status: active | inactive | archived.
 *  - cardoraStudentId / schoolStudentId: exact match, at most 100 characters.
 */

const DEFAULT_PAGE_SIZE = 25;
const MAX_PAGE_SIZE = 100;
const MAX_PAGE = 100000;
const MAX_NAME_LENGTH = 100;
const MAX_TOKENS = 5;
const STATUSES = ['active', 'inactive', 'archived'];

const bad = (code, message) => new AppError(400, code, message);

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\/-]/g, '\\$&');
const contains = (field, token) => ({ [field]: { $regex: escapeRegex(token), $options: 'i' } });

const parsePositiveInt = (raw, name, { min, max, fallback }) => {
  if (raw === undefined) return fallback;
  if (!/^\d+$/.test(raw)) throw bad('INVALID_PAGINATION', `${name} must be a whole number`);
  const n = Number(raw);
  if (n < min || n > max) throw bad('INVALID_PAGINATION', `${name} must be between ${min} and ${max}`);
  return n;
};

const nameFilter = (raw) => {
  const name = raw.trim();
  if (name.length < 1 || name.length > MAX_NAME_LENGTH) {
    throw bad('INVALID_SEARCH', `name must be between 1 and ${MAX_NAME_LENGTH} characters`);
  }
  const tokens = name.split(/\s+/);
  if (tokens.length > MAX_TOKENS) throw bad('INVALID_SEARCH', `name can contain at most ${MAX_TOKENS} words`);

  if (tokens.length === 1) {
    return { $or: [contains('firstName', tokens[0]), contains('lastName', tokens[0])] };
  }
  if (tokens.length === 2) {
    const [a, b] = tokens;
    return {
      $or: [
        { $and: [contains('firstName', a), contains('lastName', b)] },
        { $and: [contains('firstName', b), contains('lastName', a)] }
      ]
    };
  }
  return {
    $and: [
      ...tokens.map((t) => ({ $or: [contains('firstName', t), contains('lastName', t)] })),
      { $or: tokens.map((t) => contains('firstName', t)) },
      { $or: tokens.map((t) => contains('lastName', t)) }
    ]
  };
};

const exactId = (raw, name) => {
  if (raw.length < 1 || raw.length > 100) throw bad('INVALID_FILTER', `${name} must be between 1 and 100 characters`);
  return raw;
};

/**
 * @param {{ name?, page?, pageSize?, status?, cardoraStudentId?, schoolStudentId? }} params
 *        single string values (repeated parameters are rejected by the caller)
 * @returns {{ filter: object, page: number, pageSize: number }}
 */
const buildStudentListQuery = (params) => {
  const page = parsePositiveInt(params.page, 'page', { min: 1, max: MAX_PAGE, fallback: 1 });
  const pageSize = parsePositiveInt(params.pageSize, 'pageSize', { min: 1, max: MAX_PAGE_SIZE, fallback: DEFAULT_PAGE_SIZE });

  const clauses = [];
  if (params.name !== undefined) clauses.push(nameFilter(params.name));
  if (params.status !== undefined) {
    if (!STATUSES.includes(params.status)) throw bad('INVALID_STATUS', `status must be one of: ${STATUSES.join(', ')}`);
    clauses.push({ status: params.status });
  }
  if (params.cardoraStudentId !== undefined) clauses.push({ cardoraStudentId: exactId(params.cardoraStudentId, 'cardoraStudentId') });
  if (params.schoolStudentId !== undefined) clauses.push({ schoolStudentId: exactId(params.schoolStudentId, 'schoolStudentId') });

  return { filter: clauses.length ? { $and: clauses } : {}, page, pageSize };
};

module.exports = { buildStudentListQuery, escapeRegex, DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE };
