const mongoose = require('mongoose');

/** WriteConflict and other errors MongoDB labels as safe to retry. */
const isTransientTransactionError = (err) =>
  !!err && ((typeof err.hasErrorLabel === 'function' && err.hasErrorLabel('TransientTransactionError')) || err.code === 112);

const isUnknownCommitResult = (err) =>
  !!err && typeof err.hasErrorLabel === 'function' && err.hasErrorLabel('UnknownTransactionCommitResult');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Runs `work(session)` inside a MongoDB transaction (Atlas replica set; DEC-067),
 * retrying the whole transaction on transient conflicts with jittered backoff.
 * Errors that are not transient (validation, business rules) abort immediately and
 * are re-thrown unchanged, so nothing is partially written.
 *
 * @param {(session: mongoose.ClientSession) => Promise<any>} work
 * @param {{ maxAttempts?: number, onRetry?: (attempt: number, err: Error) => void }} [options]
 */
async function runInTransaction(work, { maxAttempts = 8, onRetry } = {}) {
  for (let attempt = 1; ; attempt += 1) {
    const session = await mongoose.startSession();
    try {
      session.startTransaction();
      const result = await work(session);
      for (let commitTry = 1; ; commitTry += 1) {
        try {
          await session.commitTransaction();
          break;
        } catch (err) {
          if (isUnknownCommitResult(err) && commitTry < 3) continue;
          throw err;
        }
      }
      return result;
    } catch (err) {
      if (session.inTransaction()) {
        try { await session.abortTransaction(); } catch (e) { /* already aborted */ }
      }
      if (isTransientTransactionError(err) && attempt < maxAttempts) {
        if (onRetry) onRetry(attempt, err);
        await sleep(20 * attempt + Math.floor(Math.random() * 20));
        continue;
      }
      throw err;
    } finally {
      await session.endSession();
    }
  }
}

module.exports = { runInTransaction, isTransientTransactionError };
