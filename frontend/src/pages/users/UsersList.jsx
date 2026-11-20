import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { userService } from '../../services/user.service';
import { useAuth } from '../../hooks/useAuth';

export const UsersList = () => {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const { user: currentUser, logout } = useAuth();
  const navigate = useNavigate();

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
    const isSelf = String(id) === String(currentUser._id);
    const prompt = isSelf
      ? 'Deactivate your own account? You will be signed out immediately.'
      : `Are you sure you want to ${currentStatus === 'active' ? 'deactivate' : 'activate'} this user?`;
    if (!window.confirm(prompt)) return;
    try {
      if (currentStatus === 'active') {
        await userService.deactivate(id);
        if (isSelf) {
          // R3: self-deactivation ends the caller's own session on the server.
          try { await logout(); } catch (e) { /* session already invalidated */ }
          navigate('/login', { replace: true });
          return;
        }
      } else {
        await userService.activate(id);
      }
      fetchUsers();
    } catch (err) {
      // e.g. 409 LAST_ACTIVE_BUSINESS_ADMIN: the server explains why.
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
            <>
              <Link to={`${getAddLinkPrefix()}/new?role=business_admin`} className="btn" style={{ marginRight: '10px' }}>Add Business Admin</Link>
              <Link to={`${getAddLinkPrefix()}/new?role=school_admin`} className="btn" style={{ marginRight: '10px' }}>Add School Admin</Link>
            </>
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
