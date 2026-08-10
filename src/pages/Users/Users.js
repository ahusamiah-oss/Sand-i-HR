import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../services/supabaseClient';
import { useTranslation } from 'react-i18next';
import { 
  UserCog, Plus, Edit2, X, Save, FileText, KeyRound,
  Search, Filter, UserCheck, UserX, RefreshCw,
  Shield, Mail, Lock, AlertCircle, Link2, Unlink
} from 'lucide-react';
import toast from 'react-hot-toast';
import { logAuditEvent } from '../../services/auditLogService';

const Users = () => {
  const { user, isAdmin } = useAuth();
  const { t } = useTranslation();
  const [users, setUsers] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showLinkModal, setShowLinkModal] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [selectedUser, setSelectedUser] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedRole, setSelectedRole] = useState('');
  const [confirmDialog, setConfirmDialog] = useState({ open: false, user: null, action: null, note: '' });
  const [logsModal, setLogsModal] = useState({ open: false, user: null, logs: [], loading: false });
  const [resetPasswordModal, setResetPasswordModal] = useState({
    open: false,
    user: null,
    newPassword: '',
    confirmPassword: '',
    note: ''
  });
  
  const [formData, setFormData] = useState({
    email: '',
    password: '',
    full_name: '',
    role: 'employee',
    job_title: '',
    phone: '',
    employee_id: ''
  });

  useEffect(() => {
    fetchUsers();
    fetchEmployees();
  }, []);

  const fetchUsers = async () => {
    try {
      setLoading(true);
      const companyId = user?.profile?.company_id;
      
      // Fetch all profiles for this company
      const { data: profilesData, error: profilesError } = await supabase
        .from('profiles')
        .select('*')
        .eq('company_id', companyId)
        .order('created_at', { ascending: false });
      
      if (profilesError) throw profilesError;
      
      // Fetch all employees to link
      const { data: employeesData, error: employeesError } = await supabase
        .from('employees')
        .select('id, full_name, employee_id, user_id, email')
        .eq('company_id', companyId);
      
      if (employeesError) throw employeesError;
      setEmployees(employeesData || []);
      
      // Combine data
      const usersWithDetails = (profilesData || []).map(profile => {
        const linkedEmployee = employeesData.find(
          (emp) => emp.user_id === profile.id || (!emp.user_id && emp.email && profile.email && emp.email.toLowerCase() === profile.email.toLowerCase())
        );
        return {
          ...profile,
          employee: linkedEmployee || null,
          hasEmployeeRecord: !!linkedEmployee
        };
      });
      
      setUsers(usersWithDetails);
    } catch (error) {
      console.error('Error fetching users:', error);
      toast.error(t('users.load_failed', 'Failed to load users'));
    } finally {
      setLoading(false);
    }
  };

  const fetchEmployees = async () => {
    try {
      const companyId = user?.profile?.company_id;
      const { data, error } = await supabase
        .from('employees')
        .select('id, full_name, employee_id, user_id, email')
        .eq('company_id', companyId);
      
      if (error) throw error;
      setEmployees(data || []);
    } catch (error) {
      console.error('Error fetching employees:', error);
    }
  };

  const handleCreateUser = async (e) => {
    e.preventDefault();
    try {
      const companyId = user?.profile?.company_id;
      
      // Create auth user
      const { data: authData, error: signUpError } = await supabase.auth.signUp({
        email: formData.email,
        password: formData.password,
        options: {
          data: {
            full_name: formData.full_name
          }
        }
      });

      if (signUpError) throw signUpError;

      // Create profile
      const { error: profileError } = await supabase
        .from('profiles')
        .insert([{
          id: authData.user.id,
          company_id: companyId,
          full_name: formData.full_name,
          role: formData.role,
          email: formData.email,
          is_active: true
        }]);

      if (profileError) throw profileError;

      // Link to employee if selected
      if (formData.employee_id) {
        const { error: employeeError } = await supabase
          .from('employees')
          .update({ user_id: authData.user.id })
          .eq('id', formData.employee_id);
        
        if (employeeError) throw employeeError;
      }

      toast.success(`User created successfully! Password: ${formData.password}`);
      setShowModal(false);
      resetForm();
      fetchUsers();
      fetchEmployees();
    } catch (error) {
      console.error('Error creating user:', error);
      toast.error(error.message);
    }
  };

  const handleUpdateUser = async (e) => {
    e.preventDefault();
    if (!editingUser) return;
    
    try {
      const note = window.prompt(t('users.update_note_required', 'Add a note for this update (required)'));
      if (!note || !note.trim()) {
        toast.error(t('users.note_required', 'Note is required'));
        return;
      }

      const companyId = user?.profile?.company_id;
      // Update profile
      const { error: profileError } = await supabase
        .from('profiles')
        .update({
          full_name: formData.full_name,
          role: formData.role,
          job_title: formData.job_title || null,
          phone: formData.phone || null
        })
        .eq('id', editingUser.id);

      if (profileError) throw profileError;

      toast.success(t('users.updated', 'User updated successfully'));

      await logAuditEvent({
        companyId,
        action: 'USER_PROFILE_UPDATED',
        entityType: 'profile',
        entityId: editingUser.id,
        note,
        metadata: {
          full_name: formData.full_name,
          role: formData.role,
          job_title: formData.job_title || null,
          phone: formData.phone || null
        }
      });

      setShowEditModal(false);
      resetForm();
      fetchUsers();
    } catch (error) {
      console.error('Error updating user:', error);
      toast.error(error.message);
    }
  };

  const openConfirm = (profileUser, action) => {
    setConfirmDialog({ open: true, user: profileUser, action, note: '' });
  };

  const closeConfirm = () => {
    setConfirmDialog({ open: false, user: null, action: null, note: '' });
  };

  const confirmAction = async () => {
    const profileUser = confirmDialog.user;
    const action = confirmDialog.action;
    if (!profileUser || !action) return;
    if (!confirmDialog.note.trim()) {
      toast.error(t('users.add_note', 'Please add a note'));
      return;
    }

    try {
      const companyId = user?.profile?.company_id;
      if (action === 'deactivate') {
        const { error } = await supabase
          .from('profiles')
          .update({ is_active: false })
          .eq('id', profileUser.id);
        if (error) throw error;
        toast.success(t('users.deactivated', 'User deactivated successfully'));

        await logAuditEvent({
          companyId,
          action: 'USER_DEACTIVATED',
          entityType: 'profile',
          entityId: profileUser.id,
          note: confirmDialog.note,
          metadata: { email: profileUser.email, role: profileUser.role }
        });
      } else if (action === 'activate') {
        const { error } = await supabase
          .from('profiles')
          .update({ is_active: true })
          .eq('id', profileUser.id);
        if (error) throw error;
        toast.success(t('users.activated', 'User activated successfully'));

        await logAuditEvent({
          companyId,
          action: 'USER_ACTIVATED',
          entityType: 'profile',
          entityId: profileUser.id,
          note: confirmDialog.note,
          metadata: { email: profileUser.email, role: profileUser.role }
        });
      }

      closeConfirm();
      fetchUsers();
    } catch (error) {
      console.error('Error updating user status:', error);
      toast.error(error?.message || t('users.update_status_failed', 'Failed to update user status'));
    }
  };

  const openResetPassword = (profileUser) => {
    setResetPasswordModal({
      open: true,
      user: profileUser,
      newPassword: '',
      confirmPassword: '',
      note: ''
    });
  };

  const closeResetPassword = () => {
    setResetPasswordModal({
      open: false,
      user: null,
      newPassword: '',
      confirmPassword: '',
      note: ''
    });
  };

  const submitResetPassword = async () => {
    const target = resetPasswordModal.user;
    if (!target) return;
    if (!resetPasswordModal.note.trim()) {
      toast.error(t('users.add_note', 'Please add a note'));
      return;
    }
    if (!resetPasswordModal.newPassword || resetPasswordModal.newPassword.length < 6) {
      toast.error(t('my_profile.password_rule', 'Password must be at least 6 characters'));
      return;
    }
    if (resetPasswordModal.newPassword !== resetPasswordModal.confirmPassword) {
      toast.error(t('users.passwords_no_match', 'Passwords do not match'));
      return;
    }

    try {
      // Ensure we have a valid session before invoking the Edge Function.
      const { data: sessionData, error: sessionErr } = await supabase.auth.getSession();
      if (sessionErr) throw sessionErr;
      const accessToken = sessionData?.session?.access_token;
      if (!accessToken) {
        throw new Error('Not authenticated. Please login again.');
      }

      const { data, error } = await supabase.functions.invoke('admin-reset-password', {
        headers: {
          Authorization: `Bearer ${accessToken}`
        },
        body: {
          user_id: target.id,
          new_password: resetPasswordModal.newPassword,
          note: resetPasswordModal.note
        }
      });
      if (error) {
        let extra = '';
        try {
          const text = await error.context?.text?.();
          if (text) extra = `\n${text}`;
        } catch {
          // ignore
        }
        throw new Error(`${error.message}${extra}`);
      }
      if (!data?.ok) throw new Error('Password reset failed');
      toast.success(t('users.password_updated', 'Password updated successfully'));
      closeResetPassword();
    } catch (e) {
      console.error('Reset password failed:', e);
      toast.error(e?.message || t('users.password_update_failed', 'Failed to update password'));
    }
  };

  const openLogs = async (profileUser) => {
    setLogsModal({ open: true, user: profileUser, logs: [], loading: true });
    try {
      const companyId = user?.profile?.company_id;
      const { data, error } = await supabase
        .from('audit_logs')
        .select('*')
        .eq('company_id', companyId)
        .eq('entity_type', 'profile')
        .eq('entity_id', profileUser.id)
        .order('created_at', { ascending: false })
        .limit(50);
      if (error) throw error;
      setLogsModal({ open: true, user: profileUser, logs: data || [], loading: false });
    } catch (e) {
      setLogsModal((prev) => ({ ...prev, loading: false }));
      toast.error(e?.message || t('users.logs_load_failed', 'Failed to load logs'));
    }
  };

  const handleLinkToEmployee = async (profileUser) => {
    setSelectedUser(profileUser);
    setShowLinkModal(true);
  };

  const handleLinkEmployee = async (employeeId) => {
    if (!selectedUser) return;
    
    try {
      const { error } = await supabase
        .from('employees')
        .update({ user_id: selectedUser.id })
        .eq('id', employeeId);
      
      if (error) throw error;
      
      toast.success(t('users.linked_success', 'User linked to employee successfully'));
      setShowLinkModal(false);
      setSelectedUser(null);
      fetchUsers();
      fetchEmployees();
    } catch (error) {
      console.error('Error linking user:', error);
      toast.error(t('users.link_failed', 'Failed to link user'));
    }
  };

  const handleUnlinkEmployee = async (profileUser) => {
    if (!profileUser.employee) return;
    
    try {
      const { error } = await supabase
        .from('employees')
        .update({ user_id: null })
        .eq('id', profileUser.employee.id);
      
      if (error) throw error;
      
      toast.success(t('users.unlinked_success', 'User unlinked from employee'));
      fetchUsers();
      fetchEmployees();
    } catch (error) {
      console.error('Error unlinking user:', error);
      toast.error(t('users.unlink_failed', 'Failed to unlink user'));
    }
  };

  const openEditModal = (userData) => {
    setEditingUser(userData);
    setFormData({
      full_name: userData.full_name,
      role: userData.role,
      job_title: userData.job_title || '',
      phone: userData.phone || '',
      email: userData.email,
      password: '',
      employee_id: userData.employee?.id || ''
    });
    setShowEditModal(true);
  };

  const resetForm = () => {
    setFormData({
      email: '',
      password: '',
      full_name: '',
      role: 'employee',
      job_title: '',
      phone: '',
      employee_id: ''
    });
    setEditingUser(null);
  };

  const filteredUsers = users.filter(userData => {
    const matchesSearch = 
      userData.full_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (userData.email || '').toLowerCase().includes(searchTerm.toLowerCase());
    
    const matchesRole = !selectedRole || userData.role === selectedRole;
    
    return matchesSearch && matchesRole;
  });

  // Get unlinked employees
  const getUnlinkedEmployees = () => {
    const userEmails = new Set((users || []).map((u) => (u.email || '').toLowerCase()).filter(Boolean));
    return employees.filter(emp => !emp.user_id && (!emp.email || !userEmails.has(emp.email.toLowerCase())));
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-sand"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex justify-between items-center flex-wrap gap-4">
        <h1 className="text-2xl font-bold text-navy flex items-center">
          <UserCog className="w-6 h-6 mr-2 text-sand" />
          {t('user_management', 'User Management')}
        </h1>
        <button onClick={() => { resetForm(); setShowModal(true); }} className="btn-primary flex items-center space-x-2">
          <Plus className="w-4 h-4" />
          <span>{t('users.add_user', 'Add User')}</span>
        </button>
      </div>

      {/* Filters */}
      <div className="card">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
            <input
              type="text"
              placeholder={t('users.search_name_email', 'Search users by name or email...')}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="input-field pl-10"
            />
          </div>
          <div className="relative">
            <Filter className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
            <select
              value={selectedRole}
              onChange={(e) => setSelectedRole(e.target.value)}
              className="input-field pl-10"
            >
              <option value="">{t('users.all_roles', 'All Roles')}</option>
              <option value="admin">Admin</option>
              <option value="hr">HR</option>
              <option value="manager">Manager</option>
              <option value="employee">Employee</option>
            </select>
          </div>
        </div>
      </div>

      {/* Users Table */}
      <div className="card overflow-x-auto">
        <table className="w-full">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500">{t('users.table.name', 'Name')}</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500">{t('users.table.email', 'Email')}</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500">{t('users.table.role', 'Role')}</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500">{t('users.table.status', 'Status')}</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500">{t('users.table.linked_employee', 'Linked Employee')}</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500">{t('users.table.actions', 'Actions')}</th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {filteredUsers.length === 0 ? (
              <tr>
                <td colSpan="6" className="px-6 py-12 text-center text-gray-500">
                  {t('users.no_users', 'No users found')}
                </td>
              </tr>
            ) : (
              filteredUsers.map((userData) => (
                <tr key={userData.id} className="hover:bg-gray-50">
                  <td className="px-6 py-4 text-sm font-medium">{userData.full_name}</td>
                  <td className="px-6 py-4 text-sm">{userData.email || t('users.no_email', 'No email')}</td>
                  <td className="px-6 py-4">
                    <span className={`px-2 py-1 text-xs rounded-full ${
                      userData.role === 'admin' ? 'bg-purple-100 text-purple-800' :
                      userData.role === 'hr' ? 'bg-blue-100 text-blue-800' :
                      userData.role === 'manager' ? 'bg-green-100 text-green-800' :
                      'bg-gray-100 text-gray-800'
                    }`}>
                      {userData.role}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <span className={`px-2 py-1 text-xs rounded-full ${userData.is_active ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                      {userData.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-sm">
                    {userData.employee ? (
                      <div className="flex items-center space-x-2">
                        <span className="text-green-600">{userData.employee.full_name} ({userData.employee.employee_id})</span>
                        <button 
                          onClick={() => handleUnlinkEmployee(userData)}
                          className="text-red-500 hover:text-red-700"
                          title={t('users.unlink_employee', 'Unlink from employee')}
                        >
                          <Unlink className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <button 
                        onClick={() => handleLinkToEmployee(userData)}
                        className="text-sand hover:text-sunset text-sm flex items-center"
                      >
                        <Link2 className="w-4 h-4 mr-1" />
                        {t('users.link_to_employee', 'Link to Employee')}
                      </button>
                    )}
                   </td>
                  <td className="px-6 py-4 space-x-2">
                    <button onClick={() => openEditModal(userData)} className="text-blue-600 hover:text-blue-800" title={t('users.edit_user', 'Edit User')}>
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button onClick={() => openLogs(userData)} className="text-gray-600 hover:text-gray-800" title={t('users.view_logs', 'View Logs')}>
                      <FileText className="w-4 h-4 inline" />
                    </button>
                    <button onClick={() => openResetPassword(userData)} className="text-purple-600 hover:text-purple-800" title={t('reset_password', 'Reset Password')}>
                      <KeyRound className="w-4 h-4 inline" />
                    </button>
                    {userData.is_active ? (
                      <button onClick={() => openConfirm(userData, 'deactivate')} className="text-orange-600 hover:text-orange-800" title={t('users.deactivate_user', 'Deactivate User')}>
                        <UserX className="w-4 h-4" />
                      </button>
                    ) : (
                      <button onClick={() => openConfirm(userData, 'activate')} className="text-green-600 hover:text-green-800" title={t('users.activate_user', 'Activate User')}>
                        <UserCheck className="w-4 h-4" />
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Confirm deactivate/activate modal */}
      {confirmDialog.open && confirmDialog.user && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl max-w-md w-full shadow-xl overflow-hidden">
            <div className="p-6">
              <div className="flex items-start space-x-3">
                <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
                  confirmDialog.action === 'deactivate' ? 'bg-red-100' : 'bg-green-100'
                }`}>
                  <AlertCircle className={`w-5 h-5 ${
                    confirmDialog.action === 'deactivate' ? 'text-red-600' : 'text-green-600'
                  }`} />
                </div>
                <div className="flex-1">
                  <h3 className="text-lg font-semibold text-navy">
                    {confirmDialog.action === 'deactivate' ? 'Deactivate user?' : 'Activate user?'}
                  </h3>
                  <p className="text-sm text-gray-600 mt-1">
                    {confirmDialog.action === 'deactivate'
                      ? 'Deactivating will block this user from logging in, but will keep all HR records intact.'
                      : 'Activating will allow this user to log in again.'}
                  </p>
                  <div className="mt-4 p-3 bg-gray-50 rounded-lg">
                    <div className="text-sm font-medium text-gray-800 truncate">{confirmDialog.user.full_name || 'Unnamed user'}</div>
                    <div className="text-xs text-gray-500 truncate">{confirmDialog.user.email || 'No email'}</div>
                  </div>

                  <div className="mt-4">
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Note (required)
                    </label>
                    <textarea
                      value={confirmDialog.note}
                      onChange={(e) => setConfirmDialog((prev) => ({ ...prev, note: e.target.value }))}
                      className="input-field"
                      rows="3"
                      placeholder="Reason for this action..."
                    />
                  </div>
                </div>
              </div>

              <div className="flex justify-end space-x-3 mt-6">
                <button
                  onClick={closeConfirm}
                  className="px-4 py-2 border rounded-lg hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  onClick={confirmAction}
                  className={`px-4 py-2 rounded-lg text-white ${
                    confirmDialog.action === 'deactivate'
                      ? 'bg-red-600 hover:bg-red-700'
                      : 'bg-green-600 hover:bg-green-700'
                  }`}
                >
                  {confirmDialog.action === 'deactivate' ? 'Deactivate' : 'Activate'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Create User Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg max-w-md w-full">
            <div className="p-6">
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-xl font-bold text-navy">{t('users.create_new_user', 'Create New User')}</h2>
                <button onClick={() => setShowModal(false)}><X className="w-6 h-6" /></button>
              </div>
              
              <form onSubmit={handleCreateUser} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium mb-1">{t('full_name', 'Full Name')} *</label>
                  <input type="text" value={formData.full_name} onChange={(e) => setFormData({...formData, full_name: e.target.value})} className="input-field" required />
                </div>
                
                <div>
                  <label className="block text-sm font-medium mb-1">{t('email', 'Email')} *</label>
                  <input type="email" value={formData.email} onChange={(e) => setFormData({...formData, email: e.target.value})} className="input-field" required />
                </div>
                
                <div>
                  <label className="block text-sm font-medium mb-1">{t('my_profile.new_password', 'Password')} *</label>
                  <input type="text" value={formData.password} onChange={(e) => setFormData({...formData, password: e.target.value})} className="input-field" required />
                  <p className="text-xs text-gray-500 mt-1">{t('my_profile.password_rule', 'Password must be at least 6 characters')}</p>
                </div>
                
                <div>
                  <label className="block text-sm font-medium mb-1">{t('role', 'Role')} *</label>
                  <select value={formData.role} onChange={(e) => setFormData({...formData, role: e.target.value})} className="input-field" required>
                    <option value="employee">Employee</option>
                    <option value="manager">Manager</option>
                    <option value="hr">HR</option>
                    <option value="admin">Admin</option>
                  </select>
                </div>
                
                <div>
                  <label className="block text-sm font-medium mb-1">{t('users.link_to_employee_optional', 'Link to Employee (Optional)')}</label>
                  <select value={formData.employee_id} onChange={(e) => setFormData({...formData, employee_id: e.target.value})} className="input-field">
                    <option value="">{t('users.none_create_standalone', 'None - Create standalone user')}</option>
                    {getUnlinkedEmployees().map(emp => (
                      <option key={emp.id} value={emp.id}>{emp.full_name} ({emp.employee_id})</option>
                    ))}
                  </select>
                </div>
                
                <button type="submit" className="btn-primary w-full">{t('create_user', 'Create User')}</button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Edit User Modal */}
      {showEditModal && editingUser && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg max-w-md w-full">
            <div className="p-6">
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-xl font-bold text-navy">Edit User</h2>
                <button onClick={() => setShowEditModal(false)}><X className="w-6 h-6" /></button>
              </div>
              
              <form onSubmit={handleUpdateUser} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium mb-1">Full Name</label>
                  <input type="text" value={formData.full_name} onChange={(e) => setFormData({...formData, full_name: e.target.value})} className="input-field" required />
                </div>
                
                <div>
                  <label className="block text-sm font-medium mb-1">Job Title</label>
                  <input
                    type="text"
                    value={formData.job_title}
                    onChange={(e) => setFormData({...formData, job_title: e.target.value})}
                    className="input-field"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium mb-1">Phone</label>
                  <input
                    type="tel"
                    value={formData.phone}
                    onChange={(e) => setFormData({...formData, phone: e.target.value})}
                    className="input-field"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium mb-1">Email</label>
                  <input type="email" value={formData.email} className="input-field" disabled />
                  <p className="text-xs text-gray-500 mt-1">Email cannot be changed</p>
                </div>
                
                <div>
                  <label className="block text-sm font-medium mb-1">Role</label>
                  <select value={formData.role} onChange={(e) => setFormData({...formData, role: e.target.value})} className="input-field">
                    <option value="employee">Employee</option>
                    <option value="manager">Manager</option>
                    <option value="hr">HR</option>
                    <option value="admin">Admin</option>
                  </select>
                </div>
                
                <button type="submit" className="btn-primary w-full">Update User</button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Logs modal */}
      {logsModal.open && logsModal.user && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl max-w-2xl w-full shadow-xl overflow-hidden">
            <div className="p-6">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-semibold text-navy">
                  User Logs — {logsModal.user.full_name || logsModal.user.email}
                </h3>
                <button
                  onClick={() => setLogsModal({ open: false, user: null, logs: [], loading: false })}
                  className="px-3 py-1 border rounded-lg hover:bg-gray-50"
                >
                  Close
                </button>
              </div>

              {logsModal.loading ? (
                <div className="py-10 text-center text-gray-500">{t('loading', 'Loading...')}</div>
              ) : logsModal.logs.length === 0 ? (
                <div className="py-10 text-center text-gray-500">No logs yet</div>
              ) : (
                <div className="space-y-3 max-h-[60vh] overflow-y-auto">
                  {logsModal.logs.map((log) => (
                    <div key={log.id} className="border rounded-lg p-3">
                      <div className="flex items-center justify-between">
                        <div className="text-sm font-medium text-gray-800">{log.action}</div>
                        <div className="text-xs text-gray-500">{new Date(log.created_at).toLocaleString()}</div>
                      </div>
                      <div className="text-sm text-gray-700 mt-1 whitespace-pre-wrap">{log.note}</div>
                      {log.actor_name && (
                        <div className="text-xs text-gray-500 mt-2">By: {log.actor_name}</div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Reset password modal (admin) */}
      {resetPasswordModal.open && resetPasswordModal.user && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl max-w-md w-full shadow-xl overflow-hidden">
            <div className="p-6">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-semibold text-navy flex items-center">
                  <KeyRound className="w-5 h-5 mr-2 text-sand" />
                  Reset Password
                </h3>
                <button
                  onClick={closeResetPassword}
                  className="px-3 py-1 border rounded-lg hover:bg-gray-50"
                >
                  Close
                </button>
              </div>

              <div className="p-3 bg-gray-50 rounded-lg mb-4">
                <div className="text-sm font-medium text-gray-800 truncate">
                  {resetPasswordModal.user.full_name || 'Unnamed user'}
                </div>
                <div className="text-xs text-gray-500 truncate">
                  {resetPasswordModal.user.email || 'No email'}
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    New Password
                  </label>
                  <input
                    type="password"
                    value={resetPasswordModal.newPassword}
                    onChange={(e) => setResetPasswordModal((p) => ({ ...p, newPassword: e.target.value }))}
                    className="input-field"
                    autoComplete="new-password"
                    placeholder="••••••••"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Confirm Password
                  </label>
                  <input
                    type="password"
                    value={resetPasswordModal.confirmPassword}
                    onChange={(e) => setResetPasswordModal((p) => ({ ...p, confirmPassword: e.target.value }))}
                    className="input-field"
                    autoComplete="new-password"
                    placeholder="••••••••"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Note (required)
                  </label>
                  <textarea
                    value={resetPasswordModal.note}
                    onChange={(e) => setResetPasswordModal((p) => ({ ...p, note: e.target.value }))}
                    className="input-field"
                    rows="3"
                    placeholder="Reason for password reset..."
                  />
                </div>

                <button onClick={submitResetPassword} className="btn-primary w-full">
                  Update Password
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Link to Employee Modal */}
      {showLinkModal && selectedUser && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg max-w-md w-full">
            <div className="p-6">
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-xl font-bold text-navy">Link to Employee</h2>
                <button onClick={() => setShowLinkModal(false)}><X className="w-6 h-6" /></button>
              </div>
              
              <p className="text-gray-600 mb-4">
                Link user <strong>{selectedUser.full_name}</strong> to an employee record:
              </p>
              
              <div className="space-y-4">
                <select 
                  className="input-field"
                  onChange={(e) => handleLinkEmployee(e.target.value)}
                  value=""
                >
                  <option value="">Select Employee</option>
                  {getUnlinkedEmployees().map(emp => (
                    <option key={emp.id} value={emp.id}>{emp.full_name} ({emp.employee_id})</option>
                  ))}
                </select>
                
                {getUnlinkedEmployees().length === 0 && (
                  <p className="text-center text-gray-500 text-sm">No unlinked employees found. Create an employee first.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Users;