import React, { useEffect, useState, useCallback } from 'react';
import { customFieldService } from '../../services/customField.service';
import { schoolService } from '../../services/school.service';
import { useAuth } from '../../hooks/useAuth';

const TYPES = ['text', 'number', 'date', 'select', 'boolean'];
const emptyForm = { name: '', type: 'text', required: false, options: '' };
const formatDate = (d) => (d ? new Date(d).toISOString().slice(0, 10) : '—');

/**
 * R5: custom-field definition management for Business Admins (any school of the
 * business) and School Admins (own school). Backend enforces all permissions.
 */
export const CustomFieldsList = () => {
  const { user } = useAuth();
  const isBusinessAdmin = user.role === 'business_admin';
  const [schools, setSchools] = useState([]);
  const [schoolId, setSchoolId] = useState('');
  const [fields, setFields] = useState([]);
  const [backfill, setBackfill] = useState({});
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isBusinessAdmin) return;
    schoolService.list()
      .then((res) => setSchools(res.schools))
      .catch((err) => setError(err.message || 'Failed to load schools'));
  }, [isBusinessAdmin]);

  const scope = isBusinessAdmin ? schoolId : undefined;
  const ready = !isBusinessAdmin || Boolean(schoolId);

  const load = useCallback(async () => {
    if (!ready) { setFields([]); setLoading(false); return; }
    setLoading(true);
    try {
      const [defs, status] = await Promise.all([
        customFieldService.list(scope),
        customFieldService.backfillStatus(scope)
      ]);
      setFields(defs.customFieldDefinitions);
      const map = {};
      status.fields.forEach((f) => { map[f.customFieldDefinitionId] = f; });
      setBackfill(map);
    } catch (err) {
      setError(err.message || 'Failed to load custom fields');
    } finally {
      setLoading(false);
    }
  }, [ready, scope]);

  useEffect(() => { load(); }, [load]);

  const startEdit = (f) => {
    setEditingId(f._id);
    setForm({ name: f.name, type: f.type, required: f.required, options: (f.options || []).join('\n') });
    setError('');
  };
  const resetForm = () => { setEditingId(null); setForm(emptyForm); };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    const options = form.type === 'select'
      ? form.options.split('\n').map((o) => o.trim()).filter(Boolean)
      : undefined;
    try {
      if (editingId) {
        const payload = { name: form.name, required: form.required };
        if (options) payload.options = options;
        await customFieldService.update(editingId, payload);
      } else {
        const payload = { name: form.name, type: form.type, required: form.required };
        if (options) payload.options = options;
        if (isBusinessAdmin) payload.schoolId = schoolId;
        await customFieldService.create(payload);
      }
      resetForm();
      await load();
    } catch (err) {
      setError(err.message || 'Failed to save custom field');
    } finally {
      setSaving(false);
    }
  };

  const act = async (fn, confirmText) => {
    if (confirmText && !window.confirm(confirmText)) return;
    setError('');
    try {
      await fn();
      await load();
    } catch (err) {
      setError(err.message || 'Action failed');
    }
  };

  return (
    <div>
      <div className="page-header">
        <h1>Custom Fields</h1>
      </div>

      {isBusinessAdmin && (
        <div className="card" style={{ marginBottom: '20px' }}>
          <div className="form-group">
            <label>School</label>
            <select value={schoolId} onChange={(e) => { setSchoolId(e.target.value); resetForm(); }}>
              <option value="">-- Select School --</option>
              {schools.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
            </select>
          </div>
        </div>
      )}

      {error && <div className="error-message">{error}</div>}

      {ready && (
        <>
          <div className="card" style={{ marginBottom: '20px', maxWidth: '500px' }}>
            <h3>{editingId ? 'Edit field' : 'Add field'}</h3>
            <form onSubmit={handleSubmit}>
              <div className="form-group">
                <label>Name</label>
                <input value={form.name} maxLength={255} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
              </div>
              <div className="form-group">
                <label>Type {editingId && <small>(cannot be changed)</small>}</label>
                <select value={form.type} disabled={Boolean(editingId)} onChange={(e) => setForm({ ...form, type: e.target.value })}>
                  {TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
              {form.type === 'select' && (
                <div className="form-group">
                  <label>Options (one per line)</label>
                  <textarea rows={4} value={form.options} onChange={(e) => setForm({ ...form, options: e.target.value })} required />
                </div>
              )}
              <div className="form-group">
                <label>
                  <input type="checkbox" checked={form.required} onChange={(e) => setForm({ ...form, required: e.target.checked })} />
                  {' '}Required (existing students get a 30-day backfill period; new students must fill it immediately)
                </label>
              </div>
              <button type="submit" className="btn" disabled={saving}>{saving ? 'Saving...' : 'Save field'}</button>
              {editingId && <button type="button" className="btn-small" style={{ marginLeft: '10px' }} onClick={resetForm}>Cancel</button>}
            </form>
          </div>

          <div className="card">
            {loading ? <p>Loading...</p> : fields.length === 0 ? <p>No custom fields yet.</p> : (
              <table>
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Type</th>
                    <th>Required</th>
                    <th>Status</th>
                    <th>Backfill</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {fields.map((f) => {
                    const b = backfill[f._id];
                    return (
                      <tr key={f._id}>
                        <td>{f.name}</td>
                        <td>{f.type}{f.type === 'select' ? ` (${f.options.join(', ')})` : ''}</td>
                        <td>{f.required ? 'Yes' : 'No'}</td>
                        <td>{f.status}</td>
                        <td>
                          {b ? (
                            <>
                              {b.inBackfill ? `Until ${formatDate(b.backfillEndsAt)}` : 'Enforced'}
                              <br />
                              <small>{b.completed}/{b.activeStudents} active students complete ({b.missing} missing)</small>
                            </>
                          ) : '—'}
                        </td>
                        <td className="actions-cell">
                          {f.status === 'active' && (
                            <>
                              <button className="btn-small" onClick={() => startEdit(f)}>Edit</button>
                              {f.required && b && b.inBackfill && (
                                <button className="btn-small" onClick={() => act(() => customFieldService.enforceBackfill(f._id), 'Enforce now? Existing students without a value will be blocked from saving until it is filled in.')}>Enforce now</button>
                              )}
                              {f.required && (
                                <button className="btn-small" onClick={() => act(() => customFieldService.extendBackfill(f._id, 30))}>Extend 30 days</button>
                              )}
                              <button className="btn-small" onClick={() => act(() => customFieldService.archive(f._id), 'Archive this field? Existing values stay readable but no new values can be entered.')}>Archive</button>
                            </>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}
    </div>
  );
};
