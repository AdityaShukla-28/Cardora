import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './hooks/useAuth';
import { ProtectedRoute } from './components/ProtectedRoute';
import { Layout } from './components/Layout';

import { Login } from './pages/Login';
import { Dashboard } from './pages/Dashboard';
import { SchoolsList } from './pages/schools/SchoolsList';
import { SchoolForm } from './pages/schools/SchoolForm';
import { UsersList } from './pages/users/UsersList';
import { UserForm } from './pages/users/UserForm';
import { StudentsList } from './pages/students/StudentsList';
import { StudentForm } from './pages/students/StudentForm';
import { AcademicSessionsList } from './pages/academicSessions/AcademicSessionsList';
import { AcademicSessionForm } from './pages/academicSessions/AcademicSessionForm';
import { AcademicRecordsList } from './pages/academicRecords/AcademicRecordsList';
import { AcademicRecordForm } from './pages/academicRecords/AcademicRecordForm';
import { CardRequirementsList } from './pages/cardRequirements/CardRequirementsList';
import { CardRequirementForm } from './pages/cardRequirements/CardRequirementForm';
import { CustomFieldsList } from './pages/customFields/CustomFieldsList';

const RoleRedirect = () => {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (user.role === 'business_admin') return <Navigate to="/ba/dashboard" replace />;
  if (user.role === 'school_admin') return <Navigate to="/sa/dashboard" replace />;
  if (user.role === 'school_staff') return <Navigate to="/staff/dashboard" replace />;
  return <Navigate to="/login" replace />;
};

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          
          <Route element={<Layout />}>
            {/* Redirect root to appropriate dashboard based on role */}
            <Route path="/" element={<RoleRedirect />} />

            {/* Business Admin Routes */}
            <Route path="/ba" element={<ProtectedRoute allowedRoles={['business_admin']}><OutletWrapper /></ProtectedRoute>}>
              <Route path="dashboard" element={<Dashboard />} />
              <Route path="schools" element={<SchoolsList />} />
              <Route path="schools/new" element={<SchoolForm />} />
              <Route path="schools/:schoolId/edit" element={<SchoolForm />} />
              
              <Route path="users" element={<UsersList />} />
              <Route path="users/new" element={<UserForm />} />
              <Route path="users/:userId/edit" element={<UserForm />} />
              
              <Route path="academic-sessions" element={<AcademicSessionsList />} />
              <Route path="academic-sessions/new" element={<AcademicSessionForm />} />
              <Route path="academic-sessions/:sessionId/edit" element={<AcademicSessionForm />} />
              
              <Route path="academic-records" element={<AcademicRecordsList />} />
              <Route path="academic-records/new" element={<AcademicRecordForm />} />
              <Route path="academic-records/:recordId/edit" element={<AcademicRecordForm />} />
              
              <Route path="card-requirements" element={<CardRequirementsList />} />
              <Route path="card-requirements/new" element={<CardRequirementForm />} />
              <Route path="card-requirements/:requirementId/edit" element={<CardRequirementForm />} />
              <Route path="custom-fields" element={<CustomFieldsList />} />
            </Route>

            {/* School Admin Routes */}
            <Route path="/sa" element={<ProtectedRoute allowedRoles={['school_admin']}><OutletWrapper /></ProtectedRoute>}>
              <Route path="dashboard" element={<Dashboard />} />
              
              <Route path="staff" element={<UsersList />} />
              <Route path="staff/new" element={<UserForm />} />
              <Route path="staff/:userId/edit" element={<UserForm />} />
              
              <Route path="students" element={<StudentsList />} />
              <Route path="students/new" element={<StudentForm />} />
              <Route path="students/:studentId/edit" element={<StudentForm />} />
              
              <Route path="academic-sessions" element={<AcademicSessionsList />} />
              <Route path="academic-sessions/new" element={<AcademicSessionForm />} />
              <Route path="academic-sessions/:sessionId/edit" element={<AcademicSessionForm />} />
              
              <Route path="academic-records" element={<AcademicRecordsList />} />
              <Route path="academic-records/new" element={<AcademicRecordForm />} />
              <Route path="academic-records/:recordId/edit" element={<AcademicRecordForm />} />
              <Route path="custom-fields" element={<CustomFieldsList />} />
            </Route>

            {/* School Staff Routes */}
            <Route path="/staff" element={<ProtectedRoute allowedRoles={['school_staff']}><OutletWrapper /></ProtectedRoute>}>
              <Route path="dashboard" element={<Dashboard />} />
              
              <Route path="students" element={<StudentsList />} />
              <Route path="students/new" element={<StudentForm />} />
              <Route path="students/:studentId/edit" element={<StudentForm />} />
              
              <Route path="academic-records" element={<AcademicRecordsList />} />
              <Route path="academic-records/new" element={<AcademicRecordForm />} />
              <Route path="academic-records/:recordId/edit" element={<AcademicRecordForm />} />
            </Route>
          </Route>
          
          {/* Fallback */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

import { Outlet } from 'react-router-dom';
const OutletWrapper = () => <Outlet />;

export default App;
