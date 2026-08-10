import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useTranslation } from 'react-i18next';

const ProtectedRoute = ({ children, requiredRole }) => {
  const { user, loading, profileLoading, userRole } = useAuth();
  const { t } = useTranslation();

  if (loading || profileLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-sand mx-auto"></div>
          <p className="mt-4 text-gray-600">{t('loading', 'Loading...')}</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  // Signed-in but missing HR profile: account exists, but not provisioned.
  if (!user.profile) {
    return <Navigate to="/no-profile" replace />;
  }

  // Check for required role if specified
  if (requiredRole) {
    const hasRequiredRole =
      (requiredRole === 'admin' && userRole === 'admin') ||
      (requiredRole === 'hr' && (userRole === 'admin' || userRole === 'hr')) ||
      (requiredRole === 'manager' &&
        (userRole === 'admin' || userRole === 'hr' || userRole === 'manager'));

    if (!hasRequiredRole) {
      return <Navigate to="/dashboard" replace />;
    }
  }

  return children;
};

export default ProtectedRoute;