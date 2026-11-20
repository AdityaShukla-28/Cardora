import React, { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { studentService } from '../../services/student.service';
import { customFieldService } from '../../services/customField.service';
import { StaleVersionNotice, isStaleVersionError } from '../../components/StaleVersionNotice';

const TEXT_MAX = 500;

/** Converts a form value into the JSON value the API expects (null = empty/clear). */
const toApiValue = (type, raw) => {
  if (raw === '' || raw === undefined || raw === null) return null;
  if (type === 'number') return Number(raw);
  if (type === 'boolean') return raw === 'true';
  return raw;
};
const toFormValue = (type, value) => {
  if (value === undefined || value === null) return '';
  if (type === 'boolean') return value ? 'true' : 'false';
  return String(value);
};

export const StudentForm = () => {
  const { studentId } = useParams();
  const isEditing = Boolean(studentId);
  const navigate = useNavigate();

  const [formData, setFormData] = useState({
    schoolStudentId: '',
    firstName: '',
    middleName: '',
    lastName: '',
    dateOfBirth: '',
    primaryContactName: '',
    primaryContactPhone: '',
    address: '',
    email: ''
  });
  const [definitions, setDefinitions] = useState([]); // R5: this school's custom fields
  const [customValues, setCustomValues] = useState({}); // definitionId -> form value
  const [archivedValues, setArchivedValues] = useState([]); // read-only history
  const [readiness, setReadiness] = useState(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState([]);
  const [warnings, setWarnings] = useState([]);
  const [version, setVersion] = useState(null); // R4: __v of the loaded student
  const [stale, setStale] = useState(false);

  useEffect(() => {
    const initForm = async () => {
      try {
        const defRes = await customFieldService.list();
        const defs = defRes.customFieldDefinitions;
        setDefinitions(defs);

        if (isEditing) {
          const res = await studentService.getById(studentId);
          setFormData({
            schoolStudentId: res.student.schoolStudentId || '',
            firstName: res.student.firstName || '',
            middleName: res.student.middleName || '',
            lastName: res.student.lastName || '',
            dateOfBirth: res.student.dateOfBirth ? res.student.dateOfBirth.split('T')[0] : '',
            primaryContactName: res.student.primaryContactName || '',
            primaryContactPhone: res.student.primaryContactPhone || '',
            address: res.student.address || '',
            email: res.student.email || ''
          });
          setVersion(res.student.__v);
          const values = {};
          (res.customFieldValues || []).forEach((v) => { values[v.customFieldDefinitionId] = toFormValue(v.type, v.value); });
          setCustomValues(values);
          setArchivedValues((res.customFieldValues || []).filter((v) => v.archived));
          try {
            const r = await studentService.cardReadiness(studentId);
            setReadiness(r.readiness);
          } catch (e) { /* readiness is informational */ }
        }
      } catch (err) {
        setError(err.message || 'Failed to load student');
      } finally {
        setLoading(false);
      }
    };
    initForm();
  }, [studentId, isEditing]);

  const activeDefinitions = definitions.filter((d) => d.status === 'active');

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };
  const handleCustomChange = (id, value) => setCustomValues((prev) => ({ ...prev, [id]: value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setFieldErrors([]);
    setWarnings([]);
    setStale(false);
    setSaving(true);

    // Only active fields are sent; archived values are history and never rewritten.
    const customFieldValues = activeDefinitions
      .map((d) => ({ customFieldDefinitionId: d._id, value: toApiValue(d.type, customValues[d._id]) }))
      .filter((v) => isEditing || v.value !== null);
    const payload = { ...formData, customFieldValues };

    try {
      const res = isEditing
        ? await studentService.update(studentId, { ...payload, __v: version })
        : await studentService.create(payload);
      if (res.warnings && res.warnings.length > 0) {
        // Saved, but some required fields are still missing during their backfill period.
        setWarnings(res.warnings);
        if (res.student) setVersion(res.student.__v);
        return;
      }
      navigate(-1);
    } catch (err) {
      if (isStaleVersionError(err)) {
        setStale(true);
        return;
      }
      setError(err.message || 'Failed to save student');
      if (err.data && err.data.details && err.data.details.errors) setFieldErrors(err.data.details.errors);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div>Loading...</div>;

  const renderCustomInput = (d) => {
    const value = customValues[d._id] ?? '';
    const common = { id: `cf-${d._id}`, value, onChange: (e) => handleCustomChange(d._id, e.target.value) };
    switch (d.type) {
      case 'number': return <input type="number" step="any" {...common} />;
      case 'date': return <input type="date" {...common} />;
      case 'select':
        return (
          <select {...common}>
            <option value="">-- Select --</option>
            {d.options.map((o) => <option key={o} value={o}>{o}</option>)}
          </select>
        );
      case 'boolean':
        return (
          <select {...common}>
            <option value="">-- Not set --</option>
            <option value="true">Yes</option>
            <option value="false">No</option>
          </select>
        );
      default: return <input type="text" maxLength={TEXT_MAX} {...common} />;
    }
  };

  return (
    <div>
      <div className="page-header">
        <h1>{isEditing ? 'Edit Student' : 'Create Student'}</h1>
        <button className="btn-small" onClick={() => navigate(-1)}>Back</button>
      </div>
      <div className="card" style={{ maxWidth: '500px' }}>
        {error && <div className="error-message">{error}</div>}
        {fieldErrors.length > 1 && (
          <ul className="error-message">{fieldErrors.map((fe, i) => <li key={i}>{fe.message}</li>)}</ul>
        )}
        {stale && <StaleVersionNotice onReload={() => window.location.reload()} />}
        {warnings.length > 0 && (
          <div className="error-message" role="status">
            Saved. Some required fields are still missing and must be filled in before their deadline:
            <ul>{warnings.map((w) => <li key={w.customFieldDefinitionId}>{w.message}</li>)}</ul>
            <button type="button" className="btn-small" onClick={() => navigate(-1)}>Continue</button>
          </div>
        )}
        {readiness && !readiness.ready && (
          <div className="error-message" role="status">
            {readiness.code === 'NO_ACTIVE_CARD_REQUIREMENT'
              ? 'No active card requirement is set for this school yet.'
              : `Not ready for card production. Missing: ${readiness.missing.map((m) => m.name).join(', ')}`}
          </div>
        )}
        <form onSubmit={handleSubmit}>

          <div className="form-group">
            <label>School Student ID *</label>
            <input type="text" name="schoolStudentId" value={formData.schoolStudentId} onChange={handleChange} required />
          </div>

          <div className="form-group">
            <label>First Name *</label>
            <input type="text" name="firstName" value={formData.firstName} onChange={handleChange} required />
          </div>

          <div className="form-group">
            <label>Middle Name</label>
            <input type="text" name="middleName" value={formData.middleName} onChange={handleChange} />
          </div>

          <div className="form-group">
            <label>Last Name</label>
            <input type="text" name="lastName" value={formData.lastName} onChange={handleChange} />
          </div>

          <div className="form-group">
            <label>Date of Birth *</label>
            <input
              type="date"
              name="dateOfBirth"
              value={formData.dateOfBirth}
              onChange={handleChange}
              max={new Date().toISOString().split('T')[0]}
              required
            />
          </div>

          <div className="form-group">
            <label>Primary Contact Name *</label>
            <input
              type="text"
              name="primaryContactName"
              value={formData.primaryContactName}
              onChange={handleChange}
              pattern="^[^0-9]+$"
              title="Name cannot contain numbers"
              required
            />
          </div>

          <div className="form-group">
            <label>Primary Contact Phone *</label>
            <input
              type="text"
              name="primaryContactPhone"
              value={formData.primaryContactPhone}
              onChange={handleChange}
              pattern="\d{10}"
              maxLength="10"
              title="Phone number must be exactly 10 digits"
              required
            />
          </div>

          <div className="form-group">
            <label>Address *</label>
            <input type="text" name="address" value={formData.address} onChange={handleChange} required />
          </div>

          <div className="form-group">
            <label>Email</label>
            <input type="email" name="email" value={formData.email} onChange={handleChange} />
          </div>

          {activeDefinitions.length > 0 && <h3>Additional fields</h3>}
          {activeDefinitions.map((d) => {
            const inBackfill = d.required && d.backfillEndsAt && new Date(d.backfillEndsAt) > new Date();
            return (
              <div className="form-group" key={d._id}>
                <label htmlFor={`cf-${d._id}`}>
                  {d.name}{d.required ? ' *' : ''}
                  {d.required && isEditing && inBackfill && !customValues[d._id] && (
                    <small> (required — please add by {new Date(d.backfillEndsAt).toISOString().slice(0, 10)})</small>
                  )}
                </label>
                {renderCustomInput(d)}
              </div>
            );
          })}

          {archivedValues.length > 0 && (
            <div className="form-group">
              <h3>Archived fields (read-only)</h3>
              <ul>{archivedValues.map((v) => <li key={v.customFieldDefinitionId}>{v.name}: {String(v.value)}</li>)}</ul>
            </div>
          )}

          <button type="submit" className="btn" disabled={saving}>
            {saving ? 'Saving...' : 'Save Student'}
          </button>
        </form>
      </div>
    </div>
  );
};
