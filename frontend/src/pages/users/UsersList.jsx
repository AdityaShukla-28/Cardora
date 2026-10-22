import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { userService } from '../../services/user.service';
import { useAuth } from '../../hooks/useAuth';

export const UsersList = () => {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const { user: currentUser } = useAuth();

  const fetchUsers = async () => {
    try {
      const targetRole = currentUser.role === 'school_admin' ? 'school_staff' : undefined;
      const data = await userService.list(targetRole);
      setUsers(data.users);
    } catch (err) {
      setError(err.message || 'Failed to fetch users');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const handleToggleStatus = async (id, currentStatus) => {
    if (!window.confirm(`Are you sure you want to ${currentStatus === 'active' ? 'deactivate' : 'activate'} this user?`)) return;
    try {
      if (currentStatus === 'active') {
        await userService.deactivate(id);
      } else {
        await userService.activate(id);
      }
      fetchUsers();
    } catch (err) {
      alert(err.message || 'Failed to toggle status');
    }
  };

  // Determine allowed actions based on current user role and target user role
  const canEditUser = (targetRole) => {
    if (currentUser.role === 'business_admin') return true;
    if (currentUser.role === 'school_admin' && targetRole === 'school_staff') return true;
    return false;
  };

  const getAddLinkPrefix = () => {
    return currentUser.role === 'business_admin' ? '/ba/users' : '/sa/staff';
  };

  if (loading) return <div>Loading users...</div>;

  return (
    <div>
      <div className="page-header">
        <h1>Users</h1>
        <div>
          {currentUser.role === 'business_admin' && (
            <Link to={`${getAddLinkPrefix()}/new?role=school_admin`} className="btn" style={{ marginRight: '10px' }}>Add School Admin</Link>
          )}
          <Link to={`${getAddLinkPrefix()}/new?role=school_staff`} className="btn">Add Staff</Link>
        </div>
      </div>
      {error && <div className="error-message">{error}</div>}
      <div className="card">
        {users.length === 0 ? (
          <p>No users found.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map(u => (
                <tr key={u._id}>
                  <td>{u.name}</td>
                  <td>{u.email}</td>
                  <td>{u.role}</td>
                  <td>{u.status}</td>
                  <td className="actions-cell">
                    {canEditUser(u.role) && (
                      <>
                        <Link to={`${getAddLinkPrefix()}/${u._id}/edit`} className="btn-small">Edit</Link>
                        <button 
                          className="btn-small" 
                          onClick={() => handleToggleStatus(u._id, u.status)}
                        >
                          {u.status === 'active' ? 'Deactivate' : 'Activate'}
                        </button>
                      </>
                    )}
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
