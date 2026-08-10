import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, LogOut } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

const NoProfile = () => {
  const { user, loading, profileLoading, logout } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading && !user) {
      navigate('/login', { replace: true });
    }
  }, [loading, user, navigate]);

  useEffect(() => {
    if (!loading && !profileLoading && user?.profile) {
      navigate('/dashboard', { replace: true });
    }
  }, [loading, profileLoading, user, navigate]);

  if (loading || profileLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-sand" />
      </div>
    );
  }

  if (!user) return null;

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-6">
      <div className="card max-w-lg w-full text-center">
        <AlertCircle className="w-16 h-16 text-yellow-500 mx-auto mb-4" />
        <h2 className="text-2xl font-bold text-navy mb-2">Account not set up yet</h2>
        <p className="text-gray-600 mb-6">
          Your login is valid, but your HR profile hasn’t been created for this company yet.
          Please contact your administrator to activate your account.
        </p>

        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <button
            onClick={() => window.location.reload()}
            className="px-4 py-2 border rounded-lg hover:bg-gray-50"
          >
            Refresh
          </button>
          <button
            onClick={async () => {
              await logout();
              navigate('/login', { replace: true });
            }}
            className="btn-primary flex items-center justify-center space-x-2"
          >
            <LogOut className="w-4 h-4" />
            <span>Logout</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default NoProfile;

