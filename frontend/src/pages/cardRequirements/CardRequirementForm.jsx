import React, { useState, useEffect } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { cardRequirementService } from '../../services/cardRequirement.service';
import { customFieldService } from '../../services/customField.service';

const CORE_FIELDS = [
  { key: 'firstName', label: 'First Name' },
  { key: 'middleName', label: 'Middle Name' },
  { key: 'lastName', label: 'Last Name' },
  { key: 'dateOfBirth', label: 'Date of Birth' },
  { key: 'primaryContactName', label: 'Primary Contact Name' },
  { key: 'primaryContactPhone', label: 'Primary Contact Phone' },
  { key: 'address', label: 'Address' },
  { key: 'fatherName', label: 'Father Name' },
  { key: 'motherName', label: 'Mother Name' },
  { key: 'guardianName', label: 'Guardian Name' },
  { key: 'email', label: 'Email' },
  { key: 'photo', label: 'Photo' }
];

const ACADEMIC_FIELDS = [
  { key: 'classGrade', label: 'Class/Grade' },
  { key: 'section', label: 'Section' },
  { key: 'rollNumber', label: 'Roll Number' }
];

export const CardRequirementForm = () => {
  const { requirementId } = useParams();
  const [searchParams] = useSearchParams();
  const schoolIdFromUrl = searchParams.get('schoolId');
  const isEditing = Boolean(requirementId);
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [schoolId, setSchoolId] = useState(schoolIdFromUrl || '');
  const [customFields, setCustomFields] = useState([]);
  const [fieldsState, setFieldsState] = useState({}); 
  
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const initForm = async () => {
      try {
        let currentSchoolId = schoolIdFromUrl;
        let existingReq = null;

        if (isEditing) {
          const res = await cardRequirementService.getById(requirementId);
          existingReq = res.requirement;
          currentSchoolId = existingReq.schoolId;
          setName(existingReq.name);
          setSchoolId(currentSchoolId);
        }

        if (currentSchoolId) {
          const cfRes = await customFieldService.list(currentSchoolId);
          setCustomFields(cfRes.customFieldDefinitions || []);
        }

        // Initialize state
        const stateMap = {};
        if (existingReq && existingReq.requiredFields) {
          existingReq.requiredFields.forEach(f => {
            const id = f.source === 'custom' ? f.customFieldDefinitionId : f.fieldKey;
            stateMap[id] = { included: true, required: f.required, source: f.source };
          });
        }
        setFieldsState(stateMap);

      } catch (err) {
        setError(err.message || 'Failed to initialize form');
      } finally {
        setLoading(false);
      }
    };
    initForm();
  }, [requirementId, isEditing, schoolIdFromUrl]);

  const handleToggleInclude = (id, source) => {
    setFieldsState(prev => {
      const isIncluded = prev[id]?.included;
      if (isIncluded) {
        const newState = { ...prev };
        delete newState[id];
        return newState;
      } else {
        return { ...prev, [id]: { included: true, required: false, source } };
      }
    });
  };

  const handleToggleRequired = (id) => {
    setFieldsState(prev => {
      if (!prev[id]) return prev;
      return {
        ...prev,
        [id]: { ...prev[id], required: !prev[id].required }
      };
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving) return;
    setError('');
    setSaving(true);

    try {
      const payloadFields = Object.keys(fieldsState).map(id => {
        const item = fieldsState[id];
        const res = { source: item.source, required: item.required };
        if (item.source === 'custom') {
          res.customFieldDefinitionId = id;
        } else {
          res.fieldKey = id;
        }
        return res;
      });

      if (isEditing) {
        await cardRequirementService.update(requirementId, { name, requiredFields: payloadFields });
      } else {
        await cardRequirementService.create({ schoolId, name, requiredFields: payloadFields });
      }
      navigate('/ba/card-requirements');
    } catch (err) {
      setError(err.message || 'Failed to save requirement');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div>Loading...</div>;

  const renderFieldRow = (id, label, source, archived = false) => {
    const state = fieldsState[id];
    const isIncluded = state?.included || false;
    const isRequired = state?.required || false;

    return (
      <div key={id} style={{ display: 'flex', alignItems: 'center', marginBottom: '10px', padding: '10px', background: '#f8f9fa', borderRadius: '4px' }}>
        <div style={{ flex: 1 }}>
          <strong style={{ color: archived ? '#999' : '#333' }}>{label}</strong>
          {archived && <span className="badge badge-inactive" style={{ marginLeft: '10px' }}>ARCHIVED</span>}
        </div>
        <div style={{ width: '100px' }}>
          <label>
            <input 
              type="checkbox" 
              checked={isIncluded} 
              onChange={() => handleToggleInclude(id, source)}
              disabled={archived && !isIncluded} 
            /> Included
          </label>
        </div>
        <div style={{ width: '100px' }}>
          <label>
            <input 
              type="checkbox" 
              checked={isRequired} 
              onChange={() => handleToggleRequired(id)} 
              disabled={!isIncluded}
            /> Required
          </label>
        </div>
      </div>
    );
  };

  return (
    <div>
      <div className="page-header">
        <h1>{isEditing ? 'Edit Card Requirement' : 'Create Card Requirement'}</h1>
        <button className="btn-small" onClick={() => navigate(-1)}>Back</button>
      </div>

      {error && <div className="error-message">{error}</div>}

      <form onSubmit={handleSubmit}>
        <div className="card" style={{ marginBottom: '20px' }}>
          <div className="form-group">
            <label>Requirement Name</label>
            <input 
              type="text" 
              value={name} 
              onChange={e => setName(e.target.value)} 
              required 
            />
          </div>
        </div>

        <div className="card" style={{ marginBottom: '20px' }}>
          <h3>Core Fields</h3>
          <p style={{ fontSize: '0.9em', color: '#666', marginBottom: '15px' }}>Standard student fields</p>
          {CORE_FIELDS.map(f => renderFieldRow(f.key, f.label, 'core'))}
        </div>

        <div className="card" style={{ marginBottom: '20px' }}>
          <h3>Academic Fields</h3>
          <p style={{ fontSize: '0.9em', color: '#666', marginBottom: '15px' }}>Fields associated with the student's active academic session</p>
          {ACADEMIC_FIELDS.map(f => renderFieldRow(f.key, f.label, 'academic'))}
        </div>

        <div className="card" style={{ marginBottom: '20px' }}>
          <h3>Custom Fields</h3>
          <p style={{ fontSize: '0.9em', color: '#666', marginBottom: '15px' }}>School-specific custom fields</p>
          {customFields.length === 0 ? <p>No custom fields found for this school.</p> : null}
          {customFields.map(f => renderFieldRow(f._id, `${f.name} (${f.type})`, 'custom', f.status === 'archived'))}
        </div>

        <button type="submit" className="btn" disabled={saving}>
          {saving ? 'Saving...' : 'Save Card Requirement'}
        </button>
      </form>
    </div>
  );
};
