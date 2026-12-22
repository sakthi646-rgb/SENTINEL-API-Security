import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import IntroSequence from './components/IntroSequence';
import CursorEffects from './components/CursorEffects';
import LoadingSkeleton from './components/LoadingSkeleton';
import DashboardLayout from './layouts/DashboardLayout';

import LoginPage from './pages/auth/LoginPage';
import RegisterPage from './pages/auth/RegisterPage';
import ForgotPasswordPage from './pages/auth/ForgotPasswordPage';
import ResetPasswordPage from './pages/auth/ResetPasswordPage';

const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const ApiKeysPage = lazy(() => import('./pages/ApiKeysPage'));
const RateLimitingPage = lazy(() => import('./pages/RateLimitingPage'));
const LiveMonitoringPage = lazy(() => import('./pages/LiveMonitoringPage'));
const SecurityAlertsPage = lazy(() => import('./pages/SecurityAlertsPage'));
const IpManagementPage = lazy(() => import('./pages/IpManagementPage'));
const SecurityRulesPage = lazy(() => import('./pages/SecurityRulesPage'));
const RequestLogsPage = lazy(() => import('./pages/RequestLogsPage'));
const AnalyticsPage = lazy(() => import('./pages/AnalyticsPage'));
const UserManagementPage = lazy(() => import('./pages/UserManagementPage'));
const ApiDocsPage = lazy(() => import('./pages/ApiDocsPage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const ProfilePage = lazy(() => import('./pages/auth/ProfilePage'));

function ProtectedRoute({ children, adminOnly = false }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#020604] p-8">
        <LoadingSkeleton cards={4} />
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }
  if (adminOnly && user.role !== 'ADMIN') {
    return <Navigate to="/dashboard" replace />;
  }
  return children;
}

function PublicOnlyRoute({ children }) {
  const { user, loading } = useAuth();
  if (!loading && user) {
    return <Navigate to="/dashboard" replace />;
  }
  return children;
}

export function AppRoutes() {
  return (
    <Suspense
      fallback={
        <div className="p-6">
          <LoadingSkeleton cards={4} />
        </div>
      }
    >
      <Routes>
        <Route path="/login" element={<PublicOnlyRoute><LoginPage /></PublicOnlyRoute>} />
        <Route path="/register" element={<PublicOnlyRoute><RegisterPage /></PublicOnlyRoute>} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />

        <Route
          path="/"
          element={
            <ProtectedRoute>
              <DashboardLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route path="dashboard" element={<DashboardPage />} />
          <Route path="keys" element={<ApiKeysPage />} />
          <Route path="rate-limiting" element={<RateLimitingPage />} />
          <Route path="monitoring" element={<LiveMonitoringPage />} />
          <Route path="alerts" element={<SecurityAlertsPage />} />
          <Route path="ip-management" element={<IpManagementPage />} />
          <Route path="security-rules" element={<SecurityRulesPage />} />
          <Route path="logs" element={<RequestLogsPage />} />
          <Route path="analytics" element={<AnalyticsPage />} />
          <Route
            path="users"
            element={
              <ProtectedRoute adminOnly>
                <UserManagementPage />
              </ProtectedRoute>
            }
          />
          <Route path="docs-portal" element={<ApiDocsPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="profile" element={<ProfilePage />} />
        </Route>

        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </Suspense>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <CursorEffects />
          <IntroSequence />
          <AppRoutes />
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
