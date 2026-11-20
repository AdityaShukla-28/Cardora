import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { studentService } from '../../services/student.service';
import { useAuth } from '../../hooks/useAuth';

export const StudentsList = () => {
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [activeSearch, setActiveSearch] = useState(''); // R6: search applied to the current results
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState(null);
  const { user: currentUser } = useAuth();

  // R6: the server paginates (25 per page) and applies the search rules.
  const fetchStudents = async (name = activeSearch, targetPage = page) => {
    setError('');
    try {
      const params = new URLSearchParams();
      if (name.trim()) params.set('name', name.trim());
      params.set('page', String(targetPage));
      const data = await studentService.list(`?${params.toString()}`);
      setStudents(data.students);
      setPagination(data.pagination);
    } catch (err) {
      setError(err.message || 'Failed to fetch students');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStudents('', 1);
  }, []);

  const handleSearch = (e) => {
    e.preventDefault();
    setActiveSearch(searchTerm);
    setPage(1);
    fetchStudents(searchTerm, 1);
  };

  const goToPage = (target) => {
    setPage(target);
    fetchStudents(activeSearch, target);
  };

  const handleToggleStatus = async (id, currentStatus) => {
    if (!window.confirm(`Are you sure you want to ${currentStatus === 'active' ? 'deactivate' : 'activate'} this student?`)) return;
    try {
      if (currentStatus === 'active') {
        await studentService.deactivate(id);
      } else {
        await studentService.activate(id);
      }
      fetchStudents();
    } catch (err) {
      alert(err.message || 'Failed to toggle status');
    }
  };

  const getAddLinkPrefix = () => {
    return currentUser.role === 'school_admin' ? '/sa/students' : '/staff/students';
  };

  if (loading) return <div>Loading students...</div>;

  return (
    <div>
      <div className="page-header">
        <h1>Students</h1>
        <Link to={`${getAddLinkPrefix()}/new`} className="btn">Add Student</Link>
      </div>

      <div className="card" style={{ marginBottom: '20px' }}>
        <form onSubmit={handleSearch} style={{ display: 'flex', gap: '10px' }}>
          <input 
            type="text" 
            placeholder="Search by first and/or last name..." 
            maxLength={100}
            value={searchTerm} 
            onChange={(e) => setSearchTerm(e.target.value)} 
            style={{ flex: 1, padding: '8px', border: '1px solid #e5e7eb', borderRadius: '4px' }}
          />
          <button type="submit" className="btn">Search</button>
        </form>
      </div>

      {error && <div className="error-message">{error}</div>}
      <div className="card">
        {students.length === 0 ? (
          <p>No students found.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>System ID</th>
                <th>School Student ID</th>
                <th>Name</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {students.map(st => (
                <tr key={st._id}>
                  <td>{st.cardoraStudentId}</td>
                  <td>{st.schoolStudentId}</td>
                  <td>{st.firstName} {st.lastName}</td>
                  <td>{st.status}</td>
                  <td className="actions-cell">
                    <Link to={`${getAddLinkPrefix()}/${st._id}/edit`} className="btn-small">Edit</Link>
                    <button 
                      className="btn-small" 
                      onClick={() => handleToggleStatus(st._id, st.status)}
                    >
                      {st.status === 'active' ? 'Deactivate' : 'Activate'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {pagination && pagination.totalPages > 1 && (
          <div style={{ display: 'flex', gap: '10px', alignItems: 'center', marginTop: '12px' }}>
            <button type="button" className="btn-small" disabled={page <= 1} onClick={() => goToPage(page - 1)}>Previous</button>
            <span>Page {pagination.page} of {pagination.totalPages} ({pagination.total} students)</span>
            <button type="button" className="btn-small" disabled={page >= pagination.totalPages} onClick={() => goToPage(page + 1)}>Next</button>
          </div>
        )}
      </div>
    </div>
  );
};
