import React, { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { schoolService } from '../../services/school.service';

export const SchoolForm = () => {
  const { schoolId } = useParams();
  const isEditing = Boolean(schoolId);
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [loading, setLoading] = useState(isEditing);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isEditing) {
      schoolService.getById(schoolId)
        .then(data => {
          setName(data.school.name);
        })
        .catch(err => setError(err.message || 'Failed to fetch school'))
        .finally(() => setLoading(false));
    }
  }, [schoolId, isEditing]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      if (isEditing) {
        await schoolService.update(schoolId, { name });
      } else {
        await schoolService.create({ name });
      }
      navigate('/ba/schools');
    } catch (err) {
      setError(err.message || 'Failed to save school');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div>Loading...</div>;

  return (
    <div>
      <div className="page-header">
        <h1>{isEditing ? 'Edit School' : 'Create School'}</h1>
        <button className="btn-small" onClick={() => navigate(-1)}>Back</button>
      </div>
      <div className="card" style={{ maxWidth: '500px' }}>
        {error && <div className="error-message">{error}</div>}
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label>School Name</label>
            <input 
              type="text" 
              value={name} 
              onChange={e => setName(e.target.value)} 
              required 
            />
          </div>
          <button type="submit" className="btn" disabled={saving}>
            {saving ? 'Saving...' : 'Save School'}
          </button>
        </form>
      </div>
    </div>
  );
};
