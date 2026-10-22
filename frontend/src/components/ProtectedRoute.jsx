import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';

export const ProtectedRoute = ({ children, allowedRoles }) => {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return <div>Loading...</div>;
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    // Redirect based on role if they try to access unauthorized route
    if (user.role === 'business_admin') return <Navigate to="/ba/dashboard" replace />;
    if (user.role === 'school_admin') return <Navigate to="/sa/dashboard" replace />;
    if (user.role === 'school_staff') return <Navigate to="/staff/dashboard" replace />;
    return <Navigate to="/login" replace />;
  }

  return children;
};
