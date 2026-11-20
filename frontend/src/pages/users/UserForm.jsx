import React, { useState, useEffect } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { userService } from '../../services/user.service';
import { schoolService } from '../../services/school.service';
import { useAuth } from '../../hooks/useAuth';

export const UserForm = () => {
  const { userId } = useParams();
  const [searchParams] = useSearchParams();
  const requestedRole = searchParams.get('role') || 'school_staff';
  const roleLabels = { business_admin: 'Business Admin', school_admin: 'School Admin', school_staff: 'Staff' };
  const needsSchool = requestedRole !== 'business_admin';
  const isEditing = Boolean(userId);
  const navigate = useNavigate();
  const { user: currentUser } = useAuth();

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    schoolId: ''
  });
  
  const [schools, setSchools] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const initForm = async () => {
      try {
        if (currentUser.role === 'business_admin') {
          const res = await schoolService.list();
          setSchools(res.schools);
        }

        if (isEditing) {
          const res = await userService.getById(userId);
          setFormData({
            name: res.user.name,
            email: res.user.email,
            password: '', // never populated
            schoolId: res.user.schoolId || ''
          });
        }
      } catch (err) {
        setError(err.message || 'Failed to initialize form');
      } finally {
        setLoading(false);
      }
    };
    initForm();
  }, [userId, isEditing, currentUser.role]);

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
        // Update only allows name and email
        await userService.update(userId, { name: formData.name, email: formData.email });
      } else {
        const payload = {
          name: formData.name,
          email: formData.email,
          password: formData.password
        };
        
        if (currentUser.role === 'business_admin' && needsSchool) {
          payload.schoolId = formData.schoolId;
        }

        if (requestedRole === 'business_admin') {
          await userService.createBusinessAdmin(payload);
        } else if (requestedRole === 'school_admin') {
          await userService.createSchoolAdmin(payload);
        } else {
          await userService.createStaff(payload);
        }
      }
      navigate(-1); // Go back to list
    } catch (err) {
      setError(err.message || 'Failed to save user');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div>Loading...</div>;

  return (
    <div>
      <div className="page-header">
        <h1>{isEditing ? 'Edit User' : `Create ${roleLabels[requestedRole] || 'Staff'}`}</h1>
        <button className="btn-small" onClick={() => navigate(-1)}>Back</button>
      </div>
      <div className="card" style={{ maxWidth: '500px' }}>
        {error && <div className="error-message">{error}</div>}
        <form onSubmit={handleSubmit}>
          
          {(!isEditing && currentUser.role === 'business_admin' && needsSchool) && (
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
            <label>Name</label>
            <input type="text" name="name" value={formData.name} onChange={handleChange} required />
          </div>
          
          <div className="form-group">
            <label>Email</label>
            <input type="email" name="email" value={formData.email} onChange={handleChange} required />
          </div>

          {!isEditing && (
            <div className="form-group">
              <label>Password</label>
              <input type="password" name="password" value={formData.password} onChange={handleChange} required minLength="8" />
            </div>
          )}

          <button type="submit" className="btn" disabled={saving}>
            {saving ? 'Saving...' : 'Save User'}
          </button>
        </form>
      </div>
    </div>
  );
};
