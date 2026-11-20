const z = require('zod');

/** 24-character hex ObjectId string. */
const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid ObjectId format');

const isObjectIdString = (value) => typeof value === 'string' && objectIdSchema.safeParse(value).success;

/**
 * Reads one query-string parameter that must appear at most once.
 *
 * Express 5 parses a repeated parameter (`?a=1&a=2`) into an array, and Mongoose
 * casts an array filter value to `$in`, which can widen a query beyond the value
 * that was authorized. Callers must therefore never pass raw `req.query` values
 * into filters.
 *
 * @returns {{ ok: true, value: string|undefined } | { ok: false, error: string }}
 */
const getSingleQueryParam = (query, key) => {
  const value = query ? query[key] : undefined;
  if (value === undefined) return { ok: true, value: undefined };
  if (typeof value !== 'string') {
    return { ok: false, error: `Query parameter "${key}" must be provided at most once` };
  }
  return { ok: true, value };
};

module.exports = { objectIdSchema, isObjectIdString, getSingleQueryParam };
