/**
 * An expected, client-facing error with an HTTP status and a stable machine code
 * (e.g. 409 STALE_VERSION). Its message is safe to return to the client; the
 * centralized error handler renders it as { error, code, details? }.
 */
class AppError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    if (details !== undefined) this.details = details;
  }
}

/** Sends an AppError response. Returns true when the error was handled. */
const sendAppError = (res, err) => {
  if (!(err instanceof AppError)) return false;
  const body = { error: err.message, code: err.code };
  if (err.details !== undefined) body.details = err.details;
  res.status(err.status).json(body);
  return true;
};

module.exports = { AppError, sendAppError };
