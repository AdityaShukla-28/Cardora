import React from 'react';

/** True when an API error is the R4 optimistic-concurrency conflict. */
export const isStaleVersionError = (err) => Boolean(err && err.status === 409 && err.data && err.data.code === 'STALE_VERSION');

/**
 * R4: shown when a save is rejected because someone else changed the record.
 * Reloading discards the local unsaved edits and loads the latest version.
 */
export const StaleVersionNotice = ({ onReload }) => (
  <div className="error-message" role="alert">
    This record was changed by someone else after you opened it, so your changes were not saved.
    <div style={{ marginTop: '8px' }}>
      <button type="button" className="btn-small" onClick={onReload}>Reload latest version</button>
      <span style={{ marginLeft: '8px' }}>(your unsaved edits will be replaced)</span>
    </div>
  </div>
);
