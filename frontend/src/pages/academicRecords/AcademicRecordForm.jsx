import React, { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { studentAcademicRecordService } from '../../services/studentAcademicRecord.service';
import { academicSessionService } from '../../services/academicSession.service';
import { studentService } from '../../services/student.service';
import { schoolService } from '../../services/school.service';
import { useAuth } from '../../hooks/useAuth';
import { StaleVersionNotice, isStaleVersionError } from '../../components/StaleVersionNotice';

export const AcademicRecordForm = () => {
  const { recordId } = useParams();
  const isEditing = Boolean(recordId);
  const navigate = useNavigate();
  const { user: currentUser } = useAuth();

  const [formData, setFormData] = useState({
    schoolId: '', // For BA UI filter only
    studentId: '',
    academicSessionId: '',
    classGrade: '',
    section: '',
    rollNumber: '',
    status: 'active'
  });
  
  const [schools, setSchools] = useState([]);
  const [allStudents, setAllStudents] = useState([]);
  const [allSessions, setAllSessions] = useState([]);
  
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [version, setVersion] = useState(null); // R4: __v of the loaded record
  const [stale, setStale] = useState(false);

  useEffect(() => {
    const initForm = async () => {
      try {
        const [studentData, sessionData] = await Promise.all([
          studentService.listAll(),
          academicSessionService.list()
        ]);
        setAllStudents(studentData.students);
        setAllSessions(sessionData.sessions);

        if (currentUser.role === 'business_admin' && !isEditing) {
          const res = await schoolService.list();
          setSchools(res.schools);
        }

        if (isEditing) {
          const res = await studentAcademicRecordService.getById(recordId);
          setFormData({
            studentId: res.record.studentId,
            academicSessionId: res.record.academicSessionId,
            classGrade: res.record.classGrade,
            section: res.record.section || '',
            rollNumber: res.record.rollNumber || '',
            status: res.record.status
          });
          setVersion(res.record.__v);
        }
      } catch (err) {
        setError(err.message || 'Failed to initialize form');
      } finally {
        setLoading(false);
      }
    };
    initForm();
  }, [recordId, isEditing, currentUser.role]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setStale(false);
    setSaving(true);
    try {
      const payload = {
        classGrade: formData.classGrade,
        section: formData.section || '',
        rollNumber: formData.rollNumber || '',
        status: formData.status
      };

      if (isEditing) {
        await studentAcademicRecordService.update(recordId, { ...payload, __v: version });
      } else {
        payload.studentId = formData.studentId;
        payload.academicSessionId = formData.academicSessionId;
        await studentAcademicRecordService.create(payload);
      }
      navigate(-1); // Go back to list
    } catch (err) {
      if (isStaleVersionError(err)) {
        setStale(true);
        return;
      }
      setError(err.message || 'Failed to save record. You may lack permission, or a conflict occurred.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div>Loading...</div>;

  // Filter students/sessions based on selected school (if BA) or show all scoped ones
  const filteredStudents = (currentUser.role === 'business_admin' && !isEditing && formData.schoolId)
    ? allStudents.filter(s => s.schoolId === formData.schoolId)
    : allStudents;
    
  const filteredSessions = (currentUser.role === 'business_admin' && !isEditing && formData.schoolId)
    ? allSessions.filter(s => s.schoolId === formData.schoolId)
    : allSessions;

  return (
    <div>
      <div className="page-header">
        <h1>{isEditing ? 'Edit Academic Record' : 'Create Academic Record'}</h1>
        <button className="btn-small" onClick={() => navigate(-1)}>Back</button>
      </div>
      <div className="card" style={{ maxWidth: '500px' }}>
        {error && <div className="error-message">{error}</div>}
        {stale && <StaleVersionNotice onReload={() => window.location.reload()} />}
        <form onSubmit={handleSubmit}>
          
          {(!isEditing && currentUser.role === 'business_admin') && (
            <div className="form-group">
              <label>Filter by School</label>
              <select name="schoolId" value={formData.schoolId} onChange={handleChange}>
                <option value="">-- All Schools --</option>
                {schools.map(s => (
                  <option key={s._id} value={s._id}>{s.name}</option>
                ))}
              </select>
            </div>
          )}

          <div className="form-group">
            <label>Student</label>
            <select name="studentId" value={formData.studentId} onChange={handleChange} required disabled={isEditing}>
              <option value="">-- Select Student --</option>
              {filteredStudents.map(s => (
                <option key={s._id} value={s._id}>{s.firstName} {s.lastName} ({s.cardoraStudentId})</option>
              ))}
            </select>
            {isEditing && <small>Student cannot be changed.</small>}
          </div>

          <div className="form-group">
            <label>Academic Session</label>
            <select name="academicSessionId" value={formData.academicSessionId} onChange={handleChange} required disabled={isEditing}>
              <option value="">-- Select Session --</option>
              {filteredSessions.map(s => (
                <option key={s._id} value={s._id}>{s.session} ({s.status})</option>
              ))}
            </select>
            {isEditing && <small>Session cannot be changed.</small>}
          </div>

          <div className="form-group">
            <label>Class/Grade</label>
            <input type="text" name="classGrade" value={formData.classGrade} onChange={handleChange} required />
          </div>

          <div className="form-group">
            <label>Section (Optional)</label>
            <input type="text" name="section" value={formData.section} onChange={handleChange} />
          </div>

          <div className="form-group">
            <label>Roll Number (Optional)</label>
            <input type="text" name="rollNumber" value={formData.rollNumber} onChange={handleChange} />
          </div>

          <div className="form-group">
            <label>Status</label>
            <select name="status" value={formData.status} onChange={handleChange} required>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
              <option value="completed">Completed</option>
            </select>
          </div>

          <button type="submit" className="btn" disabled={saving}>
            {saving ? 'Saving...' : 'Save Record'}
          </button>
        </form>
      </div>
    </div>
  );
};
