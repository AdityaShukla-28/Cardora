const { AppError } = require('./appError');

/**
 * R4 — optimistic concurrency for update operations.
 *
 * Mongoose's `optimisticConcurrency` only applies to `document.save()`; it does not
 * protect `findOneAndUpdate`/`updateMany`. Protected updates therefore put the
 * expected `__v` into the atomic update filter and increment `__v` in the same
 * operation, so two writers holding the same version can never both succeed.
 */

const STALE_MESSAGE = 'This record was changed by someone else. Reload it and try again.';

/**
 * Reads the client's expected version from a request body (`__v`).
 * Missing or invalid versions are rejected with 400 when `required`.
 * @returns {number|undefined}
 */
const readExpectedVersion = (body, { required = true } = {}) => {
  const value = body ? body.__v : undefined;
  if (value === undefined || value === null) {
    if (!required) return undefined;
    throw new AppError(400, 'VERSION_REQUIRED', 'The record version (__v) is required for this update');
  }
  if (!Number.isInteger(value) || value < 0) {
    throw new AppError(400, 'INVALID_VERSION', 'The record version (__v) must be a non-negative integer');
  }
  return value;
};

/** Adds `$inc: { __v: 1 }` to an update document without disturbing other operators. */
const withVersionIncrement = (update) => ({ ...update, $inc: { ...(update.$inc || {}), __v: 1 } });

/**
 * Applies `update` to the document matching `filter` (which must include `_id` and
 * the caller's verified tenant scope) only if its `__v` equals `expectedVersion`
 * (when given), incrementing `__v` atomically.
 *
 * @returns {Promise<Document|null>} the updated document, or null when no document
 *          matches `filter` at all (missing or outside the caller's scope → 404).
 * @throws {AppError} 409 STALE_VERSION when the document exists but its version moved on.
 */
const versionedUpdate = async (Model, filter, expectedVersion, update, { session } = {}) => {
  const guarded = expectedVersion === undefined ? filter : { ...filter, __v: expectedVersion };
  const options = { returnDocument: 'after' };
  if (session) options.session = session;

  const doc = await Model.findOneAndUpdate(guarded, withVersionIncrement(update), options);
  if (doc) return doc;

  if (expectedVersion === undefined) return null;
  const current = await Model.findOne(filter, { __v: 1 }, session ? { session } : {});
  if (!current) return null;
  throw new AppError(409, 'STALE_VERSION', STALE_MESSAGE, { currentVersion: current.__v });
};

module.exports = { readExpectedVersion, withVersionIncrement, versionedUpdate, STALE_MESSAGE };
