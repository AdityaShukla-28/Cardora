import React, { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { academicSessionService } from '../../services/academicSession.service';
import { schoolService } from '../../services/school.service';
import { useAuth } from '../../hooks/useAuth';

export const AcademicSessionForm = () => {
  const { sessionId } = useParams();
  const isEditing = Boolean(sessionId);
  const navigate = useNavigate();
  const { user: currentUser } = useAuth();

  const [formData, setFormData] = useState({
    schoolId: '',
    session: '',
    status: 'active'
  });
  
  const [schools, setSchools] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const initForm = async () => {
      try {
        if (currentUser.role === 'business_admin' && !isEditing) {
          const res = await schoolService.list();
          setSchools(res.schools);
        }

        if (isEditing) {
          const res = await academicSessionService.getById(sessionId);
          setFormData({
            schoolId: res.session.schoolId,
            session: res.session.session,
            status: res.session.status
          });
        }
      } catch (err) {
        setError(err.message || 'Failed to initialize form');
      } finally {
        setLoading(false);
      }
    };
    initForm();
  }, [sessionId, isEditing, currentUser.role]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      if (isEditing) {
        // Status and schoolId are immutable in update endpoint
        await academicSessionService.update(sessionId, { session: formData.session });
      } else {
        const payload = {
          session: formData.session,
          status: formData.status
        };
        
        if (currentUser.role === 'business_admin') {
          payload.schoolId = formData.schoolId;
        }

        await academicSessionService.create(payload);
      }
      navigate(-1); // Go back to list
    } catch (err) {
      setError(err.message || 'Failed to save session');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div>Loading...</div>;

  return (
    <div>
      <div className="page-header">
        <h1>{isEditing ? 'Edit Academic Session' : 'Create Academic Session'}</h1>
        <button className="btn-small" onClick={() => navigate(-1)}>Back</button>
      </div>
      <div className="card" style={{ maxWidth: '500px' }}>
        {error && <div className="error-message">{error}</div>}
        <form onSubmit={handleSubmit}>
          
          {(!isEditing && currentUser.role === 'business_admin') && (
            <div className="form-group">
              <label>School</label>
              <select name="schoolId" value={formData.schoolId} onChange={handleChange} required>
                <option value="">-- Select School --</option>
                {schools.map(s => (
                  <option key={s._id} value={s._id}>{s.name}</option>
                ))}
              </select>
            </div>
          )}

          <div className="form-group">
            <label>Session Name (e.g., 2026-27)</label>
            <input type="text" name="session" value={formData.session} onChange={handleChange} required />
          </div>

          {!isEditing && (
            <div className="form-group">
              <label>Initial Status</label>
              <select name="status" value={formData.status} onChange={handleChange} required>
                <option value="active">Active</option>
                <option value="archived">Archived</option>
              </select>
            </div>
          )}

          <button type="submit" className="btn" disabled={saving}>
            {saving ? 'Saving...' : 'Save Session'}
          </button>
        </form>
      </div>
    </div>
  );
};
