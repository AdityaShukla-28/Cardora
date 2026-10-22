import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { schoolService } from '../../services/school.service';

export const SchoolsList = () => {
  const [schools, setSchools] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchSchools = async () => {
    try {
      const data = await schoolService.list();
      setSchools(data.schools);
    } catch (err) {
      setError(err.message || 'Failed to fetch schools');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSchools();
  }, []);

  const handleToggleStatus = async (id, currentStatus) => {
    if (!window.confirm(`Are you sure you want to ${currentStatus === 'active' ? 'deactivate' : 'activate'} this school?`)) return;
    try {
      if (currentStatus === 'active') {
        await schoolService.deactivate(id);
      } else {
        await schoolService.activate(id);
      }
      fetchSchools();
    } catch (err) {
      alert(err.message || 'Failed to toggle status');
    }
  };

  if (loading) return <div>Loading schools...</div>;

  return (
    <div>
      <div className="page-header">
        <h1>Schools</h1>
        <Link to="/ba/schools/new" className="btn">Add School</Link>
      </div>
      {error && <div className="error-message">{error}</div>}
      <div className="card">
        {schools.length === 0 ? (
          <p>No schools found.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {schools.map(school => (
                <tr key={school._id}>
                  <td>{school.name}</td>
                  <td>{school.status}</td>
                  <td className="actions-cell">
                    <Link to={`/ba/schools/${school._id}/edit`} className="btn-small">Edit</Link>
                    <button 
                      className="btn-small" 
                      onClick={() => handleToggleStatus(school._id, school.status)}
                    >
                      {school.status === 'active' ? 'Deactivate' : 'Activate'}
                    </button>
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
