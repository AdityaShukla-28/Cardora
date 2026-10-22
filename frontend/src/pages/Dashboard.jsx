import React from 'react';
import { useAuth } from '../hooks/useAuth';

export const Dashboard = () => {
  const { user } = useAuth();
  
  return (
    <div>
      <div className="page-header">
        <h1>Dashboard</h1>
      </div>
      <div className="card">
        <h2>Welcome, {user?.name}!</h2>
        <p>You are logged in as <strong>{user?.role}</strong>.</p>
        <p>Use the sidebar navigation to manage resources.</p>
      </div>
    </div>
  );
};
