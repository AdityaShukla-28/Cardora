import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { academicSessionService } from '../../services/academicSession.service';
import { schoolService } from '../../services/school.service';
import { useAuth } from '../../hooks/useAuth';

export const AcademicSessionsList = () => {
  const [sessions, setSessions] = useState([]);
  const [schools, setSchools] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const { user: currentUser } = useAuth();

  const fetchSessions = async () => {
    try {
      const data = await academicSessionService.list();
      setSessions(data.sessions);
      
      // If BA, fetch school names to display
      if (currentUser.role === 'business_admin') {
        const schoolData = await schoolService.list();
        const schoolMap = {};
        schoolData.schools.forEach(s => { schoolMap[s._id] = s.name; });
        setSchools(schoolMap);
      }
    } catch (err) {
      setError(err.message || 'Failed to fetch academic sessions');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSessions();
  }, [currentUser.role]);

  const handleAction = async (id, action) => {
    if (!window.confirm(`Are you sure you want to ${action} this session?`)) return;
    try {
      if (action === 'activate') {
        await academicSessionService.activate(id);
      } else {
        await academicSessionService.archive(id);
      }
      fetchSessions();
    } catch (err) {
      alert(err.message || `Failed to ${action} session`);
    }
  };

  const getAddLinkPrefix = () => {
    return currentUser.role === 'business_admin' ? '/ba' : '/sa';
  };

  if (loading) return <div>Loading sessions...</div>;

  return (
    <div>
      <div className="page-header">
        <h1>Academic Sessions</h1>
        {currentUser.role !== 'school_staff' && (
          <Link to={`${getAddLinkPrefix()}/academic-sessions/new`} className="btn">Create Session</Link>
        )}
      </div>

      {error && <div className="error-message">{error}</div>}
      
      <div className="card">
        {sessions.length === 0 ? (
          <p>No academic sessions found.</p>
        ) : (
          <table>
            <thead>
              <tr>
                {currentUser.role === 'business_admin' && <th>School</th>}
                <th>Session</th>
                <th>Status</th>
                {currentUser.role !== 'school_staff' && <th>Actions</th>}
              </tr>
            </thead>
            <tbody>
              {sessions.map(sess => (
                <tr key={sess._id}>
                  {currentUser.role === 'business_admin' && <td>{schools[sess.schoolId] || sess.schoolId}</td>}
                  <td>{sess.session}</td>
                  <td>
                    <span style={{ 
                      fontWeight: 'bold', 
                      color: sess.status === 'active' ? 'green' : 'gray' 
                    }}>
                      {sess.status.toUpperCase()}
                    </span>
                  </td>
                  {currentUser.role !== 'school_staff' && (
                    <td className="actions-cell">
                      <Link to={`${getAddLinkPrefix()}/academic-sessions/${sess._id}/edit`} className="btn-small">Edit</Link>
                      <button 
                        className="btn-small" 
                        onClick={() => handleAction(sess._id, sess.status === 'active' ? 'archive' : 'activate')}
                      >
                        {sess.status === 'active' ? 'Archive' : 'Activate'}
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
