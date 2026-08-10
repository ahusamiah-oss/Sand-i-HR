import React, { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useTranslation } from 'react-i18next';
import { User, Mail, Briefcase, Phone, Key, Save } from 'lucide-react';
import toast from 'react-hot-toast';
import { supabase } from '../../services/supabaseClient';

const MyProfile = () => {
  const { user, userRole } = useAuth();
  const { t } = useTranslation();
  const canEditProfileInfo = userRole === 'admin' || userRole === 'hr';
  const profileCacheKey = user?.id ? `employeeInfoCache:${user.id}` : null;
  const [activeTab, setActiveTab] = useState(canEditProfileInfo ? 'profile' : 'security');
  const [loading, setLoading] = useState(false);
  const [employeeInfo, setEmployeeInfo] = useState(() => {
    try {
      if (!profileCacheKey) return null;
      const raw = localStorage.getItem(profileCacheKey);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const [employeeInfoLoading, setEmployeeInfoLoading] = useState(!canEditProfileInfo && !employeeInfo);
  
  // Password form state
  const [passwordData, setPasswordData] = useState({
    newPassword: '',
    confirmPassword: ''
  });

  // Profile form state
  const [profileData, setProfileData] = useState({
    fullName: user?.user_metadata?.full_name || '',
    phone: user?.profile?.phone || '',
    jobTitle: user?.profile?.job_title || ''
  });

  useEffect(() => {
    const loadEmployeeInfo = async () => {
      try {
        setEmployeeInfoLoading(true);
        if (!user?.profile?.company_id) return;
        let emp = null;
        const byUser = await supabase
          .from('employees')
          .select('id, full_name, email, phone, job_title, department_id, manager_id, user_id')
          .eq('company_id', user.profile.company_id)
          .eq('user_id', user.id)
          .maybeSingle();
        emp = byUser.data || null;
        if (!emp && user?.email) {
          const byEmail = await supabase
            .from('employees')
            .select('id, full_name, email, phone, job_title, department_id, manager_id, user_id')
            .eq('company_id', user.profile.company_id)
            .eq('email', user.email)
            .maybeSingle();
          emp = byEmail.data || null;
        }
        if (!emp) {
          setEmployeeInfo(null);
          return;
        }
        const [{ data: dept }, { data: manager }] = await Promise.all([
          supabase.from('departments').select('name_en').eq('id', emp.department_id).maybeSingle(),
          supabase.from('employees').select('full_name').eq('id', emp.manager_id).maybeSingle()
        ]);
        setEmployeeInfo({
          full_name: emp.full_name || user?.profile?.full_name || '',
          email: emp.email || user?.email || '',
          phone: emp.phone || user?.profile?.phone || '',
          job_title: emp.job_title || user?.profile?.job_title || '',
          department: dept?.name_en || '-',
          reported_to: manager?.full_name || '-'
        });
        if (profileCacheKey) {
          localStorage.setItem(profileCacheKey, JSON.stringify({
            full_name: emp.full_name || user?.profile?.full_name || '',
            email: emp.email || user?.email || '',
            phone: emp.phone || user?.profile?.phone || '',
            job_title: emp.job_title || user?.profile?.job_title || '',
            department: dept?.name_en || '-',
            reported_to: manager?.full_name || '-'
          }));
        }
      } catch {
        setEmployeeInfo(null);
      } finally {
        setEmployeeInfoLoading(false);
      }
    };
    loadEmployeeInfo();
  }, [profileCacheKey, user?.id, user?.email, user?.profile?.company_id, user?.profile?.full_name, user?.profile?.phone, user?.profile?.job_title]);

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    
    if (passwordData.newPassword !== passwordData.confirmPassword) {
      toast.error('New passwords do not match');
      return;
    }
    
    if (passwordData.newPassword.length < 6) {
      toast.error('Password must be at least 6 characters');
      return;
    }
    
    try {
      setLoading(true);
      const { error } = await supabase.auth.updateUser({ password: passwordData.newPassword });
      if (error) throw error;
      toast.success('Password updated successfully');
      setPasswordData({
        newPassword: '',
        confirmPassword: ''
      });
    } catch (error) {
      toast.error(error?.message || 'Failed to update password');
    } finally {
      setLoading(false);
    }
  };

  const handleProfileUpdate = async (e) => {
    e.preventDefault();
    try {
      setLoading(true);
      const { error } = await supabase
        .from('profiles')
        .update({
          full_name: profileData.fullName || null,
          phone: profileData.phone || null,
          job_title: profileData.jobTitle || null
        })
        .eq('id', user?.id);
      if (error) throw error;
      toast.success('Profile updated successfully');
    } catch (error) {
      toast.error(error?.message || 'Failed to update profile');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto">
      <div className="bg-white rounded-2xl border border-gray-100 shadow-md overflow-hidden">
        <div className="px-6 py-6 md:px-8 bg-gradient-to-r from-white to-gray-50 border-b border-gray-100">
          <div className="flex items-center space-x-4">
          {user?.profile?.avatar_url ? (
            <img
              src={user.profile.avatar_url}
              alt="Profile avatar"
              className="w-20 h-20 rounded-full object-cover border-2"
              style={{ borderColor: 'var(--brand-primary)' }}
            />
          ) : (
            <div
              className="w-20 h-20 rounded-full flex items-center justify-center text-white shadow-sm"
              style={{ backgroundColor: 'var(--brand-primary)' }}
            >
              <User className="w-9 h-9" />
            </div>
          )}
          <div>
            <h1 className="text-2xl font-bold text-navy">
              {employeeInfo?.full_name || user?.profile?.full_name || user?.email?.split('@')?.[0] || t('profile')}
            </h1>
            <p className="text-gray-600">{t('my_profile.manage_account', 'Manage your account information')}</p>
          </div>
          </div>
        </div>

        <div className="p-6 md:p-8">
        {!canEditProfileInfo && employeeInfoLoading ? (
          <div className="mb-6 grid grid-cols-1 md:grid-cols-2 gap-4">
            {[...Array(6)].map((_, i) => (
              <div key={i} className="p-4 rounded-xl bg-gray-50 animate-pulse h-20" />
            ))}
          </div>
        ) : null}

        {!canEditProfileInfo && !employeeInfoLoading && (
          <div className="mb-6 grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl bg-gray-50 border border-gray-100"><span className="text-xs text-gray-500">Name</span><div className="font-semibold text-gray-800">{employeeInfo?.full_name || user?.profile?.full_name || '-'}</div></div>
            <div className="p-4 rounded-xl bg-gray-50 border border-gray-100"><span className="text-xs text-gray-500">Email</span><div className="font-semibold text-gray-800">{employeeInfo?.email || user?.email || '-'}</div></div>
            <div className="p-4 rounded-xl bg-gray-50 border border-gray-100"><span className="text-xs text-gray-500">Phone</span><div className="font-semibold text-gray-800">{employeeInfo?.phone || '-'}</div></div>
            <div className="p-4 rounded-xl bg-gray-50 border border-gray-100"><span className="text-xs text-gray-500">Position</span><div className="font-semibold text-gray-800">{employeeInfo?.job_title || '-'}</div></div>
            <div className="p-4 rounded-xl bg-gray-50 border border-gray-100"><span className="text-xs text-gray-500">Department</span><div className="font-semibold text-gray-800">{employeeInfo?.department || '-'}</div></div>
            <div className="p-4 rounded-xl bg-gray-50 border border-gray-100"><span className="text-xs text-gray-500">Reported To</span><div className="font-semibold text-gray-800">{employeeInfo?.reported_to || '-'}</div></div>
          </div>
        )}

        {/* Tabs */}
        <div className="border-b border-gray-200 mb-6">
          <div className="flex space-x-4">
            {canEditProfileInfo && (
              <button
                onClick={() => setActiveTab('profile')}
                className={`px-4 py-2 font-medium transition-colors ${
                  activeTab === 'profile'
                    ? 'border-b-2'
                    : 'text-gray-500 hover:text-gray-700'
                }`}
                style={activeTab === 'profile' ? { color: 'var(--brand-primary)', borderColor: 'var(--brand-primary)' } : undefined}
              >
                <User className="w-4 h-4 inline mr-2" />
                {t('my_profile.profile_information', 'Profile Information')}
              </button>
            )}
            <button
              onClick={() => setActiveTab('security')}
              className={`px-4 py-2 font-medium transition-colors ${
                activeTab === 'security'
                  ? 'border-b-2'
                  : 'text-gray-500 hover:text-gray-700'
              }`}
              style={activeTab === 'security' ? { color: 'var(--brand-primary)', borderColor: 'var(--brand-primary)' } : undefined}
            >
              <Key className="w-4 h-4 inline mr-2" />
              {t('my_profile.security', 'Security')}
            </button>
          </div>
        </div>

        {/* Profile Information Tab */}
        {canEditProfileInfo && activeTab === 'profile' && (
          <form onSubmit={handleProfileUpdate} className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  {t('full_name')}
                </label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
                  <input
                    type="text"
                    value={profileData.fullName}
                    onChange={(e) => setProfileData({...profileData, fullName: e.target.value})}
                    className="input-field pl-10"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  {t('my_profile.email_address', 'Email Address')}
                </label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
                  <input
                    type="email"
                    value={user?.email || ''}
                    className="input-field pl-10 bg-gray-50"
                    disabled
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  {t('job_title')}
                </label>
                <div className="relative">
                  <Briefcase className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
                  <input
                    type="text"
                    value={profileData.jobTitle}
                    onChange={(e) => setProfileData({...profileData, jobTitle: e.target.value})}
                    className="input-field pl-10"
                    placeholder="e.g., Software Engineer"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  {t('phone')}
                </label>
                <div className="relative">
                  <Phone className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
                  <input
                    type="tel"
                    value={profileData.phone}
                    onChange={(e) => setProfileData({...profileData, phone: e.target.value})}
                    className="input-field pl-10"
                    placeholder="+1 234 567 8900"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={loading}
                className="btn-primary flex items-center space-x-2"
              >
                {loading ? (
                  <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white"></div>
                ) : (
                  <>
                    <Save className="w-4 h-4" />
                    <span>{t('my_profile.save_changes', 'Save Changes')}</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}

        {/* Security Tab */}
        {activeTab === 'security' && (
          <form onSubmit={handlePasswordChange} className="space-y-6">
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  {t('my_profile.new_password', 'New Password')}
                </label>
                <input
                  type="password"
                  value={passwordData.newPassword}
                  onChange={(e) => setPasswordData({...passwordData, newPassword: e.target.value})}
                  className="input-field"
                  placeholder="Enter new password"
                  required
                />
                <p className="text-xs text-gray-500 mt-1">
                  {t('my_profile.password_rule', 'Password must be at least 6 characters')}
                </p>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  {t('my_profile.confirm_new_password', 'Confirm New Password')}
                </label>
                <input
                  type="password"
                  value={passwordData.confirmPassword}
                  onChange={(e) => setPasswordData({...passwordData, confirmPassword: e.target.value})}
                  className="input-field"
                  placeholder="Confirm new password"
                  required
                />
              </div>
            </div>

            <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
              <p className="text-sm text-yellow-800">
                <strong>{t('my_profile.password_guidelines', 'Password Guidelines:')}</strong>
                <br />
                • {t('my_profile.guideline_1', 'Use at least 6 characters')}
                <br />
                • {t('my_profile.guideline_2', 'Use a mix of letters and numbers')}
                <br />
                • {t('my_profile.guideline_3', 'Avoid common passwords')}
              </p>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={loading}
                className="btn-primary flex items-center space-x-2"
              >
                {loading ? (
                  <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white"></div>
                ) : (
                  <>
                    <Key className="w-4 h-4" />
                    <span>{t('my_profile.update_password', 'Update Password')}</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}
        </div>
      </div>
    </div>
  );
};

export default MyProfile;