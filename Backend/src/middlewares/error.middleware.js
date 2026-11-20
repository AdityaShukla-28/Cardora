/**
 * Centralized error handling (security finding L1).
 *
 * Every error that reaches Express is answered with a small, consistent JSON body
 * ({ error, code? }). Stack traces, database internals and error messages from
 * unexpected failures are never sent to the client in any environment; they are
 * logged server-side only.
 */

const { sendAppError } = require('../utils/appError');

// Errors raised by express.json() (body-parser) carry a `type` and a 4xx `status`.
const BODY_PARSER_ERRORS = {
  'entity.parse.failed': { status: 400, error: 'Malformed JSON request body', code: 'MALFORMED_JSON' },
  'entity.too.large': { status: 413, error: 'Request body too large', code: 'PAYLOAD_TOO_LARGE' },
  'encoding.unsupported': { status: 415, error: 'Unsupported request encoding', code: 'UNSUPPORTED_ENCODING' },
  'charset.unsupported': { status: 415, error: 'Unsupported request charset', code: 'UNSUPPORTED_CHARSET' },
};

/** 404 for unknown API routes, as JSON instead of Express's default HTML page. */
const notFoundHandler = (req, res) => {
  res.status(404).json({ error: 'Not found', code: 'NOT_FOUND' });
};

// Express recognizes error handlers by their four-argument signature.
// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
  if (res.headersSent) {
    // Too late to send a clean response; let Express close the connection.
    return next(err);
  }

  // Expected domain errors (AppError) carry a safe message and a stable code.
  if (sendAppError(res, err)) return undefined;

  const known = err && BODY_PARSER_ERRORS[err.type];
  if (known) {
    return res.status(known.status).json({ error: known.error, code: known.code });
  }

  // Any other client error that a library explicitly marked as exposable (4xx).
  const status = err && (err.status || err.statusCode);
  if (Number.isInteger(status) && status >= 400 && status < 500) {
    return res.status(status).json({ error: 'Bad request', code: 'BAD_REQUEST' });
  }

  console.error(`Unhandled error on ${req.method} ${req.originalUrl.split('?')[0]}:`, err);
  return res.status(500).json({ error: 'Internal server error', code: 'INTERNAL_ERROR' });
};

module.exports = { notFoundHandler, errorHandler };
