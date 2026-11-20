import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { studentAcademicRecordService } from '../../services/studentAcademicRecord.service';
import { academicSessionService } from '../../services/academicSession.service';
import { studentService } from '../../services/student.service';
import { useAuth } from '../../hooks/useAuth';

export const AcademicRecordsList = () => {
  const [records, setRecords] = useState([]);
  const [sessions, setSessions] = useState({});
  const [students, setStudents] = useState({});
  
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  
  const [filters, setFilters] = useState({
    academicSessionId: '',
    classGrade: '',
    section: '',
    status: ''
  });

  const { user: currentUser } = useAuth();

  const fetchRecords = async () => {
    try {
      setLoading(true);
      // Build query
      const queryParams = new URLSearchParams();
      if (filters.academicSessionId) queryParams.append('academicSessionId', filters.academicSessionId);
      if (filters.classGrade) queryParams.append('classGrade', filters.classGrade);
      if (filters.section) queryParams.append('section', filters.section);
      if (filters.status) queryParams.append('status', filters.status);
      
      const queryStr = queryParams.toString() ? `?${queryParams.toString()}` : '';
      
      const data = await studentAcademicRecordService.list(queryStr);
      setRecords(data.records);

      // We fetch all sessions and students to create a lookup map
      // In a real huge app this would be paginated, but we work within current constraints
      const [sessionData, studentData] = await Promise.all([
        academicSessionService.list(),
        studentService.listAll()
      ]);
      
      const sessionMap = {};
      sessionData.sessions.forEach(s => { sessionMap[s._id] = s.session; });
      setSessions(sessionMap);
      
      const studentMap = {};
      studentData.students.forEach(s => { studentMap[s._id] = `${s.firstName} ${s.lastName} (${s.cardoraStudentId})`; });
      setStudents(studentMap);
      
    } catch (err) {
      setError(err.message || 'Failed to fetch academic records');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRecords();
  }, [filters]);

  const handleFilterChange = (e) => {
    const { name, value } = e.target;
    setFilters(prev => ({ ...prev, [name]: value }));
  };

  const getAddLinkPrefix = () => {
    if (currentUser.role === 'business_admin') return '/ba';
    if (currentUser.role === 'school_admin') return '/sa';
    return '/staff';
  };

  return (
    <div>
      <div className="page-header">
        <h1>Academic Records</h1>
        <Link to={`${getAddLinkPrefix()}/academic-records/new`} className="btn">Create Record</Link>
      </div>

      <div className="card" style={{ marginBottom: '20px' }}>
        <h3>Filters</h3>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginTop: '10px' }}>
          <select name="academicSessionId" value={filters.academicSessionId} onChange={handleFilterChange} style={{ padding: '8px', border: '1px solid #e5e7eb', borderRadius: '4px' }}>
            <option value="">All Sessions</option>
            {Object.entries(sessions).map(([id, name]) => (
              <option key={id} value={id}>{name}</option>
            ))}
          </select>
          <input type="text" name="classGrade" placeholder="Class/Grade" value={filters.classGrade} onChange={handleFilterChange} style={{ padding: '8px', border: '1px solid #e5e7eb', borderRadius: '4px' }} />
          <input type="text" name="section" placeholder="Section" value={filters.section} onChange={handleFilterChange} style={{ padding: '8px', border: '1px solid #e5e7eb', borderRadius: '4px' }} />
          <select name="status" value={filters.status} onChange={handleFilterChange} style={{ padding: '8px', border: '1px solid #e5e7eb', borderRadius: '4px' }}>
            <option value="">All Statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="completed">Completed</option>
          </select>
        </div>
      </div>

      {error && <div className="error-message">{error}</div>}
      
      <div className="card">
        {loading ? (
          <p>Loading records...</p>
        ) : records.length === 0 ? (
          <p>No academic records found.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Student</th>
                <th>Session</th>
                <th>Class</th>
                <th>Section</th>
                <th>Roll No</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {records.map(rec => (
                <tr key={rec._id}>
                  <td>{students[rec.studentId] || rec.studentId}</td>
                  <td>{sessions[rec.academicSessionId] || rec.academicSessionId}</td>
                  <td>{rec.classGrade}</td>
                  <td>{rec.section || '-'}</td>
                  <td>{rec.rollNumber || '-'}</td>
                  <td>{rec.status}</td>
                  <td className="actions-cell">
                    <Link to={`${getAddLinkPrefix()}/academic-records/${rec._id}/edit`} className="btn-small">Edit</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
