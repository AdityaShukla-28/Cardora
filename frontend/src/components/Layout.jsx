import React from 'react';
import { Outlet, Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';

export const Layout = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    try {
      await logout();
      navigate('/login');
    } catch (err) {
      console.error(err);
    }
  };

  if (!user) {
    return <Outlet />; // for login page
  }

  return (
    <div className="layout">
      <header className="header">
        <div className="logo">Cardora</div>
        <div className="user-info">
          <span>{user.name} ({user.role})</span>
          <button onClick={handleLogout} className="btn-logout">Logout</button>
        </div>
      </header>
      <div className="main-container">
        <aside className="sidebar">
          <nav>
            <ul>
              {user.role === 'business_admin' && (
                <>
                  <li><Link to="/ba/dashboard">Dashboard</Link></li>
                  <li><Link to="/ba/schools">Schools</Link></li>
                  <li><Link to="/ba/users">Users</Link></li>
                  <li><Link to="/ba/academic-sessions">Academic Sessions</Link></li>
                  <li><Link to="/ba/academic-records">Academic Records</Link></li>
                  <li><Link to="/ba/card-requirements">Card Requirements</Link></li>
                  <li><Link to="/ba/custom-fields">Custom Fields</Link></li>
                </>
              )}
              {user.role === 'school_admin' && (
                <>
                  <li><Link to="/sa/dashboard">Dashboard</Link></li>
                  <li><Link to="/sa/students">Students</Link></li>
                  <li><Link to="/sa/staff">Staff</Link></li>
                  <li><Link to="/sa/academic-sessions">Academic Sessions</Link></li>
                  <li><Link to="/sa/academic-records">Academic Records</Link></li>
                  <li><Link to="/sa/custom-fields">Custom Fields</Link></li>
                </>
              )}
              {user.role === 'school_staff' && (
                <>
                  <li><Link to="/staff/dashboard">Dashboard</Link></li>
                  <li><Link to="/staff/students">Students</Link></li>
                  <li><Link to="/staff/academic-records">Academic Records</Link></li>
                </>
              )}
            </ul>
          </nav>
        </aside>
        <main className="content">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
