import React, { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { studentService } from '../../services/student.service';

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
  
  const [loading, setLoading] = useState(isEditing);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const initForm = async () => {
      if (isEditing) {
        try {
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
        } catch (err) {
          setError(err.message || 'Failed to fetch student');
        } finally {
          setLoading(false);
        }
      }
    };
    initForm();
  }, [studentId, isEditing]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    
    // Ensure we send what is in the form. Empty strings are allowed for optional fields in backend.
    const payload = { ...formData };

    try {
      if (isEditing) {
        await studentService.update(studentId, payload);
      } else {
        await studentService.create(payload);
      }
      navigate(-1);
    } catch (err) {
      setError(err.message || 'Failed to save student');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div>Loading...</div>;

  return (
    <div>
      <div className="page-header">
        <h1>{isEditing ? 'Edit Student' : 'Create Student'}</h1>
        <button className="btn-small" onClick={() => navigate(-1)}>Back</button>
      </div>
      <div className="card" style={{ maxWidth: '500px' }}>
        {error && <div className="error-message">{error}</div>}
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

          <button type="submit" className="btn" disabled={saving}>
            {saving ? 'Saving...' : 'Save Student'}
          </button>
        </form>
      </div>
    </div>
  );
};
