import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../services/supabaseClient';
import { useTranslation } from 'react-i18next';
import { 
  Search, X, Save, UserPlus, Edit2, Trash2, Eye, 
  FileText, Filter, PlusCircle, Users, Key, RefreshCw,
  UserCheck, UserX, Shield, Mail, Lock, AlertCircle,
  ChevronDown, ChevronUp, Download
} from 'lucide-react';
import toast from 'react-hot-toast';

const Employees = () => {
  const { user, isAdmin, isHR } = useAuth();
  const { t } = useTranslation();
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showCreateUserModal, setShowCreateUserModal] = useState(false);
  const [showUserManagementModal, setShowUserManagementModal] = useState(false);
  const [showTerminationModal, setShowTerminationModal] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState(null);
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [selectedUserEmployee, setSelectedUserEmployee] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [departments, setDepartments] = useState([]);
  const [selectedDepartment, setSelectedDepartment] = useState('');
  const [showNewDepartment, setShowNewDepartment] = useState(false);
  const [newDepartmentName, setNewDepartmentName] = useState({ en: '', ar: '' });
  const [activeTab, setActiveTab] = useState('personal');
  const [showUserForm, setShowUserForm] = useState(false);
  const [employeePhotoFile, setEmployeePhotoFile] = useState(null);
  const [useStandardLeavePolicy, setUseStandardLeavePolicy] = useState(true);
  const [customLeavePolicy, setCustomLeavePolicy] = useState({
    annual_total: 21,
    sick_total: 14,
    monthly_hours_total: 8
  });
  
  const [terminationData, setTerminationData] = useState({
    reason: '',
    type: 'resigned',
    date: new Date().toISOString().split('T')[0],
    otherReason: ''
  });

  const [userFormData, setUserFormData] = useState({
    name: '',
    email: '',
    password: '',
    role: 'employee'
  });

  const [userManagementData, setUserManagementData] = useState({
    role: 'employee',
    newPassword: '',
    status: 'active'
  });

  const [formData, setFormData] = useState({
    employee_id: '',
    full_name: '',
    job_title: '',
    department_id: '',
    manager_id: '',
    email: '',
    phone: '',
    emergency_phone: '',
    nationality: '',
    date_of_birth: '',
    gender: 'male',
    national_id: '',
    country: '',
    city: '',
    address: '',
    hire_date: new Date().toISOString().split('T')[0],
    status: 'active'
  });

  useEffect(() => {
    fetchEmployees();
    fetchDepartments();
  }, []);

  const fetchEmployees = async () => {
    try {
      setLoading(true);
      const companyId = user?.profile?.company_id;
      
      const { data: employeesData, error: employeesError } = await supabase
        .from('employees')
        .select('*')
        .eq('company_id', companyId)
        .order('created_at', { ascending: false });
      
      if (employeesError) throw employeesError;
      
      const { data: departmentsData, error: departmentsError } = await supabase
        .from('departments')
        .select('id, name_en, name_ar')
        .eq('company_id', companyId);
      
      if (departmentsError) throw departmentsError;
      
      let profilesData = [];
      const { data: allProfiles, error: profilesError } = await supabase
        .from('profiles')
        .select('id, role, email, is_active, full_name')
        .eq('company_id', companyId);
      if (!profilesError) {
        profilesData = allProfiles || [];
      }
      const profilesById = {};
      const profilesByEmail = {};
      profilesData.forEach((p) => {
        profilesById[p.id] = p;
        if (p.email) profilesByEmail[p.email.toLowerCase()] = p;
      });
      
      const employeesWithDepts = employeesData.map(emp => ({
        ...emp,
        departments: departmentsData.find(dept => dept.id === emp.department_id),
        user_profile: emp.user_id
          ? (profilesById[emp.user_id] || null)
          : (emp.email ? (profilesByEmail[emp.email.toLowerCase()] || null) : null)
      }));
      
      setEmployees(employeesWithDepts);
    } catch (error) {
      console.error('Error fetching employees:', error);
      toast.error(t('employees.load_failed', 'Failed to load employees'));
    } finally {
      setLoading(false);
    }
  };

  const fetchDepartments = async () => {
    try {
      const companyId = user?.profile?.company_id;
      const { data, error } = await supabase
        .from('departments')
        .select('*')
        .eq('company_id', companyId)
        .order('name_en');
      
      if (error) throw error;
      setDepartments(data || []);
    } catch (error) {
      console.error('Error fetching departments:', error);
    }
  };

  const handleAddNewDepartment = async () => {
    if (!newDepartmentName.en) {
      toast.error(t('employees.department_name_required', 'Please enter department name'));
      return;
    }

    try {
      const companyId = user?.profile?.company_id;
      const { data, error } = await supabase
        .from('departments')
        .insert([{
          company_id: companyId,
          name_en: newDepartmentName.en,
          name_ar: newDepartmentName.ar || newDepartmentName.en
        }])
        .select()
        .single();

      if (error) throw error;
      
      setDepartments([...departments, data]);
      setFormData({ ...formData, department_id: data.id });
      setShowNewDepartment(false);
      setNewDepartmentName({ en: '', ar: '' });
      toast.success(t('employees.department_added', 'Department added successfully'));
    } catch (error) {
      console.error('Error adding department:', error);
      toast.error(t('employees.department_add_failed', 'Failed to add department'));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const companyId = user?.profile?.company_id;
      
      const cleanData = {
        employee_id: formData.employee_id,
        full_name: formData.full_name,
        job_title: formData.job_title,
        department_id: formData.department_id === '' || !formData.department_id ? null : formData.department_id,
        manager_id: formData.manager_id === '' || !formData.manager_id ? null : formData.manager_id,
        email: formData.email,
        phone: formData.phone || null,
        emergency_phone: formData.emergency_phone || null,
        nationality: formData.nationality || null,
        date_of_birth: formData.date_of_birth || null,
        gender: formData.gender,
        national_id: formData.national_id || null,
        country: formData.country || null,
        city: formData.city || null,
        address: formData.address || null,
        hire_date: formData.hire_date,
        status: formData.status,
        company_id: companyId
      };
      
      let result;
      let savedEmployeeId = null;
      if (editingEmployee) {
        const { error } = await supabase
          .from('employees')
          .update(cleanData)
          .eq('id', editingEmployee.id);
        
        if (error) throw error;
        toast.success(t('employees.updated', 'Employee updated successfully'));
        result = editingEmployee;
        savedEmployeeId = editingEmployee.id;
        setShowModal(false);
        resetForm();
      } else {
        const { data, error } = await supabase
          .from('employees')
          .insert([cleanData])
          .select();
        
        if (error) throw error;
        toast.success(t('employees.added', 'Employee added successfully'));
        result = data?.[0];
        savedEmployeeId = result?.id;

        // Optional: create a linked user account only if requested in the form.
        if (showUserForm && userFormData.email && userFormData.password) {
          await createUserAccount(result);
        }
        setShowModal(false);
      }

      if (savedEmployeeId && employeePhotoFile) {
        try {
          const bucket = process.env.REACT_APP_EMPLOYEE_PHOTOS_BUCKET || 'employee-photos';
          const ext = employeePhotoFile.name.split('.').pop();
          const path = `${companyId}/employees/${savedEmployeeId}/avatar-${Date.now()}.${ext}`;
          const { error: uploadErr } = await supabase.storage.from(bucket).upload(path, employeePhotoFile, { upsert: false });
          if (!uploadErr) {
            const { data: signed } = await supabase.storage.from(bucket).createSignedUrl(path, 60 * 60 * 24 * 30);
            await supabase.from('employees').update({
              photo_bucket: bucket,
              photo_path: path,
              photo_url: signed?.signedUrl || null
            }).eq('id', savedEmployeeId);
            const targetUserId = result?.user_id || editingEmployee?.user_id || null;
            if (targetUserId) {
              await supabase.from('profiles').update({
                avatar_bucket: bucket,
                avatar_path: path,
                avatar_url: signed?.signedUrl || null
              }).eq('id', targetUserId);
            }
          }
        } catch {
          // don't block core employee save
        }
      }

      if (savedEmployeeId && !useStandardLeavePolicy) {
        try {
          const payload = {
            company_id: companyId,
            employee_id: savedEmployeeId,
            annual_total: Number(customLeavePolicy.annual_total || 0),
            annual_used: 0,
            sick_total: Number(customLeavePolicy.sick_total || 0),
            sick_used: 0,
            monthly_hours_total: Number(customLeavePolicy.monthly_hours_total || 0),
            monthly_hours_used: 0
          };
          await supabase.from('employee_leave_balances').upsert(payload, { onConflict: 'employee_id' });
        } catch {
          // ignore if leave policy table not set yet
        }
      }
      
      resetForm();
      fetchEmployees();
    } catch (error) {
      console.error('Error saving employee:', error);
      toast.error(error.message);
    }
  };

  const createUserAccount = async (employee) => {
    try {
      const companyId = user?.profile?.company_id;
      const normalizedEmail = (userFormData.email || '').toLowerCase().trim();

      const { data: existingProfile } = await supabase
        .from('profiles')
        .select('id, email')
        .eq('company_id', companyId)
        .eq('email', normalizedEmail)
        .maybeSingle();

      if (existingProfile?.id) {
        const { error: linkErr } = await supabase
          .from('employees')
          .update({ user_id: existingProfile.id })
          .eq('id', employee.id);
        if (linkErr) throw linkErr;
        toast.success(t('employees.user_linked_existing', 'Existing user linked to employee'));
        setShowUserForm(false);
        fetchEmployees();
        return;
      }
      
      const { data: authData, error: signUpError } = await supabase.auth.signUp({
        email: normalizedEmail,
        password: userFormData.password,
        options: {
          data: {
            full_name: userFormData.name
          }
        }
      });

      if (signUpError) throw signUpError;

      const { error: profileError } = await supabase
        .from('profiles')
        .insert([{
          id: authData.user.id,
          company_id: companyId,
          full_name: userFormData.name,
          role: userFormData.role,
          job_title: employee.job_title,
          phone: employee.phone,
          email: normalizedEmail,
          is_active: true
        }]);

      if (profileError) throw profileError;

      const { error: employeeError } = await supabase
        .from('employees')
        .update({ user_id: authData.user.id })
        .eq('id', employee.id);

      if (employeeError) throw employeeError;

      toast.success(`User created successfully! Password: ${userFormData.password}`);

      setShowUserForm(false);
      fetchEmployees();
    } catch (error) {
      console.error('Error creating user:', error);
      toast.error(error.message);
    }
  };

  const handleTerminateEmployee = async () => {
    if (!selectedEmployee) return;
    
    try {
      const finalReason = terminationData.type === 'other' 
        ? terminationData.otherReason 
        : terminationData.reason;
      
      // Update employee status
      const { error: updateError } = await supabase
        .from('employees')
        .update({
          status: 'terminated',
          termination_date: terminationData.date,
          termination_reason: finalReason,
          termination_type: terminationData.type
        })
        .eq('id', selectedEmployee.id);
      
      if (updateError) throw updateError;
      
      // Record status change history
      await supabase
        .from('employee_status_history')
        .insert([{
          employee_id: selectedEmployee.id,
          old_status: selectedEmployee.status,
          new_status: 'terminated',
          reason: terminationData.type,
          other_reason: terminationData.type === 'other' ? terminationData.otherReason : null,
          changed_by: user?.id
        }]);
      
      // Deactivate user if exists
      if (selectedEmployee.user_id) {
        await supabase
          .from('profiles')
          .update({ is_active: false })
          .eq('id', selectedEmployee.user_id);
      }
      
      toast.success(t('employees.terminated', 'Employee marked as terminated'));
      setShowTerminationModal(false);
      fetchEmployees();
    } catch (error) {
      console.error('Error terminating employee:', error);
      toast.error(t('employees.terminate_failed', 'Failed to terminate employee'));
    }
  };

  const handleCreateUserFromExisting = async (employee) => {
    setSelectedUserEmployee(employee);
    setUserFormData({
      name: employee.full_name,
      email: employee.email,
      password: Math.random().toString(36).slice(-8) + '@123',
      role: 'employee'
    });
    setShowCreateUserModal(true);
  };

  const handleCreateUserExisting = async () => {
    if (!selectedUserEmployee) return;
    await createUserAccount(selectedUserEmployee);
    setShowCreateUserModal(false);
    setSelectedUserEmployee(null);
  };

  const handleResetPassword = async (employee) => {
    if (!employee.user_id) {
      toast.error(t('employees.no_user_account', 'No user account found for this employee'));
      return;
    }
    
    const newPassword = Math.random().toString(36).slice(-8) + '@123';
    
    try {
      // Update profile with new password hash would require admin API
      // For now, just show the password
      toast.success(`Password reset requested. New password: ${newPassword}`);
    } catch (error) {
      console.error('Error resetting password:', error);
      toast.error(t('employees.reset_password_failed', 'Failed to reset password'));
    }
  };

  const handleUpdateRole = async (employee, newRole) => {
    if (!employee.user_id) {
      toast.error(t('employees.no_user_account', 'No user account found for this employee'));
      return;
    }
    
    try {
      const { error } = await supabase
        .from('profiles')
        .update({ role: newRole })
        .eq('id', employee.user_id);
      
      if (error) throw error;
      
      toast.success(`Role updated to ${newRole} successfully`);
      fetchEmployees();
    } catch (error) {
      console.error('Error updating role:', error);
      toast.error(t('employees.update_role_failed', 'Failed to update role'));
    }
  };

  const handleDeactivateUser = async (employee) => {
    if (!employee.user_id) {
      toast.error(t('employees.no_user_account', 'No user account found for this employee'));
      return;
    }
    
    try {
      const { error } = await supabase
        .from('profiles')
        .update({ is_active: false })
        .eq('id', employee.user_id);
      
      if (error) throw error;
      
      toast.success(t('users.deactivated', 'User deactivated successfully'));
      fetchEmployees();
    } catch (error) {
      console.error('Error deactivating user:', error);
      toast.error(t('users.update_status_failed', 'Failed to update user status'));
    }
  };

  const handleActivateUser = async (employee) => {
    if (!employee.user_id) {
      toast.error(t('employees.no_user_account', 'No user account found for this employee'));
      return;
    }
    
    try {
      const { error } = await supabase
        .from('profiles')
        .update({ is_active: true })
        .eq('id', employee.user_id);
      
      if (error) throw error;
      
      toast.success(t('users.activated', 'User activated successfully'));
      fetchEmployees();
    } catch (error) {
      console.error('Error activating user:', error);
      toast.error(t('users.update_status_failed', 'Failed to update user status'));
    }
  };

  const handleEdit = (employee) => {
    setEditingEmployee(employee);
    setFormData({
      employee_id: employee.employee_id,
      full_name: employee.full_name,
      job_title: employee.job_title,
      department_id: employee.department_id || '',
      manager_id: employee.manager_id || '',
      email: employee.email,
      phone: employee.phone || '',
      emergency_phone: employee.emergency_phone || '',
      nationality: employee.nationality || '',
      date_of_birth: employee.date_of_birth || '',
      gender: employee.gender || 'male',
      national_id: employee.national_id || '',
      country: employee.country || '',
      city: employee.city || '',
      address: employee.address || '',
      hire_date: employee.hire_date,
      status: employee.status
    });
    setShowModal(true);
  };

  const viewProfile = (employee) => {
    setSelectedEmployee(employee);
    setShowProfileModal(true);
  };

  const openTerminationModal = (employee) => {
    setSelectedEmployee(employee);
    setTerminationData({
      reason: '',
      type: 'resigned',
      date: new Date().toISOString().split('T')[0],
      otherReason: ''
    });
    setShowTerminationModal(true);
  };

  const openUserManagement = (employee) => {
    setSelectedUserEmployee(employee);
    setUserManagementData({
      role: employee.user_profile?.role || 'employee',
      newPassword: '',
      status: employee.user_profile?.is_active ? 'active' : 'inactive'
    });
    setShowUserManagementModal(true);
  };

  const resetForm = () => {
    setEditingEmployee(null);
    setFormData({
      employee_id: '',
      full_name: '',
      job_title: '',
      department_id: '',
      manager_id: '',
      email: '',
      phone: '',
      emergency_phone: '',
      nationality: '',
      date_of_birth: '',
      gender: 'male',
      national_id: '',
      country: '',
      city: '',
      address: '',
      hire_date: new Date().toISOString().split('T')[0],
      status: 'active'
    });
    setUserFormData({
      name: '',
      email: '',
      password: '',
      role: 'employee'
    });
    setShowUserForm(false);
    setEmployeePhotoFile(null);
    setUseStandardLeavePolicy(true);
    setCustomLeavePolicy({ annual_total: 21, sick_total: 14, monthly_hours_total: 8 });
  };

  const filteredEmployees = employees.filter(emp => {
    const matchesSearch = 
      emp.full_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      emp.employee_id?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      emp.email?.toLowerCase().includes(searchTerm.toLowerCase());
    
    const matchesDepartment = !selectedDepartment || emp.department_id === selectedDepartment;
    
    return matchesSearch && matchesDepartment;
  });

  const getManagerName = (managerId) => {
    if (!managerId) return t('common.na', 'N/A');
    const manager = employees.find(emp => emp.id === managerId);
    return manager ? manager.full_name : t('common.na', 'N/A');
  };

  const exportEmployeesToExcel = () => {
    try {
      if (!isAdmin) return;
      const rows = filteredEmployees.map((emp) => ({
        Employee_ID: emp.employee_id || '',
        Full_Name: emp.full_name || '',
        Job_Title: emp.job_title || '',
        Department: emp.departments?.name_en || '',
        Manager: getManagerName(emp.manager_id),
        Work_Email: emp.email || '',
        Phone: emp.phone || '',
        Emergency_Phone: emp.emergency_phone || '',
        Nationality: emp.nationality || '',
        Date_Of_Birth: emp.date_of_birth || '',
        Gender: emp.gender || '',
        National_ID: emp.national_id || '',
        Country: emp.country || '',
        City: emp.city || '',
        Address: emp.address || '',
        Hire_Date: emp.hire_date || '',
        Employment_Status: emp.status || '',
        User_Account: emp.user_id ? 'Yes' : 'No',
        User_Role: emp.user_profile?.role || '',
        User_Status: emp.user_profile ? (emp.user_profile.is_active ? 'Active' : 'Inactive') : ''
      }));

      const headers = Object.keys(rows[0] || {});
      const csv = [
        headers.join(','),
        ...rows.map((r) =>
          headers.map((h) => {
            const cell = String(r[h] ?? '').replace(/"/g, '""');
            return `"${cell}"`;
          }).join(',')
        )
      ].join('\n');

      const blob = new Blob(["\uFEFF" + csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `employees-export-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success(t('employees.export_downloaded', 'Employee export downloaded'));
    } catch (e) {
      toast.error(t('employees.export_failed', 'Failed to export employees'));
    }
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
      <div className="flex justify-between items-center flex-wrap gap-4">
        <h1 className="text-2xl font-bold text-navy">{t('employees.title')}</h1>
        <div className="flex items-center gap-2">
          {isAdmin && (
            <button onClick={exportEmployeesToExcel} className="btn-secondary flex items-center space-x-2">
              <Download className="w-4 h-4" />
              <span>{t('employees.export_excel')}</span>
            </button>
          )}
          {(isAdmin || isHR) && (
            <button onClick={() => { resetForm(); setShowModal(true); }} className="btn-primary flex items-center space-x-2">
              <UserPlus className="w-4 h-4" />
              <span>{t('employees.add_employee')}</span>
            </button>
          )}
        </div>
      </div>

      <div className="card">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
            <input
              type="text"
              placeholder={t('employees.search_placeholder')}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="input-field pl-10"
            />
          </div>
          <div className="relative">
            <Filter className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
            <select
              value={selectedDepartment}
              onChange={(e) => setSelectedDepartment(e.target.value)}
              className="input-field pl-10"
            >
              <option value="">{t('employees.all_departments')}</option>
              {departments.map(dept => (
                <option key={dept.id} value={dept.id}>{dept.name_en}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500">{t('employees.table.id')}</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500">{t('employees.table.name')}</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500">{t('employees.table.job_title')}</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500">{t('employees.table.department')}</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500">{t('employees.table.email')}</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500">{t('employees.table.status')}</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500">{t('employees.table.user_account')}</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500">{t('employees.table.actions')}</th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {filteredEmployees.length === 0 ? (
              <tr>
                <td colSpan="8" className="px-6 py-12 text-center text-gray-500">{t('employees.no_employees')}</td>
              </tr>
            ) : (
              filteredEmployees.map((employee) => (
                <tr key={employee.id} className="hover:bg-gray-50">
                  <td className="px-6 py-4 text-sm">{employee.employee_id}</td>
                  <td className="px-6 py-4 text-sm font-medium">{employee.full_name}</td>
                  <td className="px-6 py-4 text-sm">{employee.job_title}</td>
                  <td className="px-6 py-4 text-sm">{employee.departments?.name_en || t('common.na', 'N/A')}</td>
                  <td className="px-6 py-4 text-sm">{employee.email}</td>
                  <td className="px-6 py-4">
                    <span className={`px-2 py-1 text-xs rounded-full ${
                      employee.status === 'active' ? 'bg-green-100 text-green-800' : 
                      employee.status === 'inactive' ? 'bg-yellow-100 text-yellow-800' : 
                      'bg-red-100 text-red-800'
                    }`}>
                      {employee.status}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    {(employee.user_id || employee.user_profile) ? (
                      <div className="flex items-center space-x-2">
                        <span className="text-green-600 text-sm flex items-center">
                          <UserCheck className="w-4 h-4 mr-1" />
                          {t('employees.user_created', 'User Created')}
                        </span>
                        {employee.user_profile && (
                          <span className={`text-xs px-2 py-1 rounded-full ${employee.user_profile.is_active ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                            {employee.user_profile.is_active ? t('active', 'Active') : t('inactive', 'Inactive')}
                          </span>
                        )}
                      </div>
                    ) : (
                      <button
                        onClick={() => handleCreateUserFromExisting(employee)}
                        className="text-sand hover:text-sunset text-sm flex items-center"
                      >
                        <UserPlus className="w-4 h-4 mr-1" />
                        {t('create_user', 'Create User')}
                      </button>
                    )}
                  </td>
                  <td className="px-6 py-4 space-x-2">
                    <button onClick={() => viewProfile(employee)} className="text-blue-600 hover:text-blue-900" title="View Profile">
                      <Eye className="w-4 h-4" />
                    </button>
                    {employee.user_id && (
                      <button onClick={() => openUserManagement(employee)} className="text-purple-600 hover:text-purple-900" title="Manage User">
                        <Shield className="w-4 h-4" />
                      </button>
                    )}
                    {(isAdmin || isHR) && (
                      <>
                        <button onClick={() => handleEdit(employee)} className="text-green-600 hover:text-green-900" title="Edit Employee">
                          <Edit2 className="w-4 h-4" />
                        </button>
                        {employee.status === 'active' && (
                          <button onClick={() => openTerminationModal(employee)} className="text-red-600 hover:text-red-900" title="Terminate Employee">
                            <UserX className="w-4 h-4" />
                          </button>
                        )}
                      </>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Add/Edit Employee Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg max-w-4xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6">
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-xl font-bold">{editingEmployee ? t('employees.edit_employee', 'Edit Employee') : t('employees.add_employee', 'Add New Employee')}</h2>
                <button onClick={() => setShowModal(false)}><X className="w-6 h-6" /></button>
              </div>
              
              <form onSubmit={handleSubmit} className="space-y-6">
                <div>
                  <h3 className="text-lg font-semibold text-navy mb-3">{t('employees.employment_information', 'Employment Information')}</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div><label className="block text-sm font-medium mb-1">{t('employee_id', 'Employee ID')} *</label>
                      <input type="text" value={formData.employee_id} onChange={(e) => setFormData({...formData, employee_id: e.target.value})} className="input-field" required /></div>
                    <div><label className="block text-sm font-medium mb-1">{t('full_name', 'Full Name')} *</label>
                      <input type="text" value={formData.full_name} onChange={(e) => setFormData({...formData, full_name: e.target.value})} className="input-field" required /></div>
                    <div><label className="block text-sm font-medium mb-1">{t('job_title', 'Job Title')} *</label>
                      <input type="text" value={formData.job_title} onChange={(e) => setFormData({...formData, job_title: e.target.value})} className="input-field" required /></div>
                    <div>
                      <label className="block text-sm font-medium mb-1">{t('department', 'Department')}</label>
                      <div className="flex space-x-2">
                        <select value={formData.department_id} onChange={(e) => setFormData({...formData, department_id: e.target.value})} className="input-field flex-1">
                          <option value="">{t('employees.select_department', 'Select Department')}</option>
                          {departments.map(dept => <option key={dept.id} value={dept.id}>{dept.name_en}</option>)}
                        </select>
                        <button type="button" onClick={() => setShowNewDepartment(!showNewDepartment)} className="px-3 py-2 border border-sand text-sand rounded-lg">
                          <PlusCircle className="w-5 h-5" />
                        </button>
                      </div>
                      {showNewDepartment && (
                        <div className="mt-2 p-3 border rounded-lg">
                          <input type="text" placeholder={t('employees.department_name_en', 'Department Name (English)')} value={newDepartmentName.en} onChange={(e) => setNewDepartmentName({...newDepartmentName, en: e.target.value})} className="input-field mb-2" />
                          <input type="text" placeholder={t('employees.department_name_ar', 'Department Name (Arabic)')} value={newDepartmentName.ar} onChange={(e) => setNewDepartmentName({...newDepartmentName, ar: e.target.value})} className="input-field mb-2" />
                          <button type="button" onClick={handleAddNewDepartment} className="btn-primary w-full">{t('employees.add_department', 'Add Department')}</button>
                        </div>
                      )}
                    </div>
                    <div><label className="block text-sm font-medium mb-1">{t('manager', 'Manager')}</label>
                      <select value={formData.manager_id} onChange={(e) => setFormData({...formData, manager_id: e.target.value})} className="input-field">
                        <option value="">{t('employees.select_manager', 'Select Manager')}</option>
                        {employees.filter(emp => emp.id !== editingEmployee?.id).map(emp => (
                          <option key={emp.id} value={emp.id}>{emp.full_name}</option>
                        ))}
                      </select>
                    </div>
                    <div><label className="block text-sm font-medium mb-1">{t('hire_date', 'Hire Date')} *</label>
                      <input type="date" value={formData.hire_date} onChange={(e) => setFormData({...formData, hire_date: e.target.value})} className="input-field" required /></div>
                    <div><label className="block text-sm font-medium mb-1">{t('status', 'Status')}</label>
                      <select value={formData.status} onChange={(e) => setFormData({...formData, status: e.target.value})} className="input-field">
                        <option value="active">Active</option>
                        <option value="inactive">Inactive</option>
                      </select>
                    </div>
                  </div>
                </div>

                <div>
                  <h3 className="text-lg font-semibold text-navy mb-3">{t('personal_info', 'Personal Information')}</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div><label className="block text-sm font-medium mb-1">Nationality</label>
                      <input type="text" value={formData.nationality} onChange={(e) => setFormData({...formData, nationality: e.target.value})} className="input-field" /></div>
                    <div><label className="block text-sm font-medium mb-1">Date of Birth</label>
                      <input type="date" value={formData.date_of_birth} onChange={(e) => setFormData({...formData, date_of_birth: e.target.value})} className="input-field" /></div>
                    <div><label className="block text-sm font-medium mb-1">Gender</label>
                      <select value={formData.gender} onChange={(e) => setFormData({...formData, gender: e.target.value})} className="input-field">
                        <option value="male">Male</option>
                        <option value="female">Female</option>
                      </select>
                    </div>
                    <div><label className="block text-sm font-medium mb-1">National ID</label>
                      <input type="text" value={formData.national_id} onChange={(e) => setFormData({...formData, national_id: e.target.value})} className="input-field" /></div>
                  </div>
                </div>

                <div>
                  <h3 className="text-lg font-semibold text-navy mb-3">{t('contact_info', 'Contact Information')}</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div><label className="block text-sm font-medium mb-1">Email *</label>
                      <input type="email" value={formData.email} onChange={(e) => setFormData({...formData, email: e.target.value})} className="input-field" required /></div>
                    <div><label className="block text-sm font-medium mb-1">Phone</label>
                      <input type="tel" value={formData.phone} onChange={(e) => setFormData({...formData, phone: e.target.value})} className="input-field" /></div>
                    <div><label className="block text-sm font-medium mb-1">Emergency Phone</label>
                      <input type="tel" value={formData.emergency_phone} onChange={(e) => setFormData({...formData, emergency_phone: e.target.value})} className="input-field" /></div>
                  </div>
                </div>

                <div>
                  <h3 className="text-lg font-semibold text-navy mb-3">{t('address_info', 'Address Information')}</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div><label className="block text-sm font-medium mb-1">Country</label>
                      <input type="text" value={formData.country} onChange={(e) => setFormData({...formData, country: e.target.value})} className="input-field" /></div>
                    <div><label className="block text-sm font-medium mb-1">City</label>
                      <input type="text" value={formData.city} onChange={(e) => setFormData({...formData, city: e.target.value})} className="input-field" /></div>
                    <div className="md:col-span-2"><label className="block text-sm font-medium mb-1">Full Address</label>
                      <textarea value={formData.address} onChange={(e) => setFormData({...formData, address: e.target.value})} className="input-field" rows="2" /></div>
                  </div>
                </div>

                <div>
                  <h3 className="text-lg font-semibold text-navy mb-3">{t('employees.employee_photo', 'Employee Photo')}</h3>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => setEmployeePhotoFile(e.target.files?.[0] || null)}
                  />
                  {employeePhotoFile && (
                    <p className="text-xs text-gray-500 mt-1">{employeePhotoFile.name}</p>
                  )}
                </div>

                {!editingEmployee && (
                  <div>
                    <h3 className="text-lg font-semibold text-navy mb-3">{t('employees.leave_balance_policy', 'Leave Balance Policy')}</h3>
                    <div className="space-y-3">
                      <label className="flex items-center">
                        <input
                          type="radio"
                          checked={useStandardLeavePolicy}
                          onChange={() => setUseStandardLeavePolicy(true)}
                          className="mr-2"
                        />
                        <span>Use standard company policy</span>
                      </label>
                      <label className="flex items-center">
                        <input
                          type="radio"
                          checked={!useStandardLeavePolicy}
                          onChange={() => setUseStandardLeavePolicy(false)}
                          className="mr-2"
                        />
                        <span>Customize this employee balances</span>
                      </label>
                    </div>
                    {!useStandardLeavePolicy && (
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-3">
                        <div>
                          <label className="block text-sm font-medium mb-1">Annual days</label>
                          <input
                            type="number"
                            className="input-field"
                            min="0"
                            value={customLeavePolicy.annual_total}
                            onChange={(e) => setCustomLeavePolicy((p) => ({ ...p, annual_total: e.target.value }))}
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-medium mb-1">Sick days</label>
                          <input
                            type="number"
                            className="input-field"
                            min="0"
                            value={customLeavePolicy.sick_total}
                            onChange={(e) => setCustomLeavePolicy((p) => ({ ...p, sick_total: e.target.value }))}
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-medium mb-1">Monthly hours</label>
                          <input
                            type="number"
                            className="input-field"
                            min="0"
                            value={customLeavePolicy.monthly_hours_total}
                            onChange={(e) => setCustomLeavePolicy((p) => ({ ...p, monthly_hours_total: e.target.value }))}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Create User Option - Last option in the form */}
                {!editingEmployee && (
                  <div className="border-t pt-4 mt-4">
                    <div className="flex items-center justify-between">
                      <label className="text-sm font-medium text-gray-700">{t('employees.create_user_for_employee_prompt', 'Do you want to create a user account for this employee?')}</label>
                      <button
                        type="button"
                        onClick={() => setShowUserForm(!showUserForm)}
                        className="text-sand hover:text-sunset"
                      >
                        {showUserForm ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
                      </button>
                    </div>
                    
                    {showUserForm && (
                      <div className="mt-4 p-4 bg-gray-50 rounded-lg space-y-4">
                        <div>
                          <label className="block text-sm font-medium mb-1">Name</label>
                          <input
                            type="text"
                            value={userFormData.name}
                            onChange={(e) => setUserFormData({...userFormData, name: e.target.value})}
                            className="input-field"
                            required
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-medium mb-1">Email</label>
                          <input
                            type="email"
                            value={userFormData.email}
                            onChange={(e) => setUserFormData({...userFormData, email: e.target.value})}
                            className="input-field"
                            required
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-medium mb-1">Password</label>
                          <input
                            type="text"
                            value={userFormData.password}
                            onChange={(e) => setUserFormData({...userFormData, password: e.target.value})}
                            className="input-field"
                            required
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-medium mb-1">Role</label>
                          <select
                            value={userFormData.role}
                            onChange={(e) => setUserFormData({...userFormData, role: e.target.value})}
                            className="input-field"
                          >
                            <option value="employee">Employee</option>
                            <option value="manager">Manager</option>
                            <option value="hr">HR</option>
                            <option value="admin">Admin</option>
                          </select>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex justify-end space-x-3 pt-4">
                  <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 border rounded-lg">{t('cancel', 'Cancel')}</button>
                  <button type="submit" className="btn-primary flex items-center space-x-2">
                    <Save className="w-4 h-4" />
                    <span>{editingEmployee ? t('edit', 'Update') : t('save', 'Save')}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* No post-save "Create User?" modal.
          Users can be created via the toggle inside the employee form
          or later from the employee row ("Create User"). */}

      {/* Create User Modal - For existing employee without user */}
      {showCreateUserModal && selectedUserEmployee && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg max-w-md w-full">
            <div className="p-6">
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-xl font-bold text-navy">{t('employees.create_user_account', 'Create User Account')}</h2>
                <button onClick={() => setShowCreateUserModal(false)}><X className="w-6 h-6" /></button>
              </div>
              
              <p className="text-gray-600 mb-4">Creating user account for <strong>{selectedUserEmployee.full_name}</strong></p>
              
              <div className="space-y-4">
                <div><label className="block text-sm font-medium mb-1">Name</label><input type="text" value={userFormData.name} onChange={(e) => setUserFormData({...userFormData, name: e.target.value})} className="input-field" required /></div>
                <div><label className="block text-sm font-medium mb-1">Email</label><input type="email" value={userFormData.email} onChange={(e) => setUserFormData({...userFormData, email: e.target.value})} className="input-field" required /></div>
                <div><label className="block text-sm font-medium mb-1">Password</label><input type="text" value={userFormData.password} onChange={(e) => setUserFormData({...userFormData, password: e.target.value})} className="input-field" required /></div>
                <div><label className="block text-sm font-medium mb-1">Role</label><select value={userFormData.role} onChange={(e) => setUserFormData({...userFormData, role: e.target.value})} className="input-field"><option value="employee">Employee</option><option value="manager">Manager</option><option value="hr">HR</option><option value="admin">Admin</option></select></div>
                <button onClick={handleCreateUserExisting} className="btn-primary w-full">{t('create_user', 'Create User')}</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* User Management Modal */}
      {showUserManagementModal && selectedUserEmployee && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg max-w-md w-full">
            <div className="p-6">
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-xl font-bold text-navy">{t('user_management', 'User Management')}</h2>
                <button onClick={() => setShowUserManagementModal(false)}><X className="w-6 h-6" /></button>
              </div>
              
              <p className="text-gray-600 mb-4">Managing user: <strong>{selectedUserEmployee.full_name}</strong></p>
              
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium mb-1">Current Role</label>
                  <select 
                    value={userManagementData.role} 
                    onChange={(e) => setUserManagementData({...userManagementData, role: e.target.value})}
                    className="input-field"
                    disabled={!isAdmin}
                  >
                    <option value="employee">Employee</option>
                    <option value="manager">Manager</option>
                    <option value="hr">HR</option>
                    <option value="admin">Admin</option>
                  </select>
                  {!isAdmin && (
                    <p className="text-xs text-gray-500 mt-2">
                      Only admins can change user roles.
                    </p>
                  )}
                </div>

                {isAdmin && (
                  <button
                    onClick={() => handleUpdateRole(selectedUserEmployee, userManagementData.role)}
                    className="w-full px-4 py-2 bg-sand text-white rounded-lg hover:bg-sunset"
                  >
                    Save Role
                  </button>
                )}
                
                <div className="flex space-x-3 pt-4">
                  {selectedUserEmployee.user_profile?.is_active ? (
                    <button onClick={() => handleDeactivateUser(selectedUserEmployee)} className="flex-1 px-4 py-2 bg-red-500 text-white rounded-lg hover:bg-red-600 flex items-center justify-center space-x-2">
                      <UserX className="w-4 h-4" />
                      <span>Deactivate</span>
                    </button>
                  ) : (
                    <button onClick={() => handleActivateUser(selectedUserEmployee)} className="flex-1 px-4 py-2 bg-green-500 text-white rounded-lg hover:bg-green-600 flex items-center justify-center space-x-2">
                      <UserCheck className="w-4 h-4" />
                      <span>Activate</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Termination Modal */}
      {showTerminationModal && selectedEmployee && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg max-w-md w-full">
            <div className="p-6">
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-xl font-bold text-navy">{t('employees.terminate_employee', 'Terminate Employee')}</h2>
                <button onClick={() => setShowTerminationModal(false)}><X className="w-6 h-6" /></button>
              </div>
              
              <p className="text-gray-600 mb-4">
                Terminating: <strong>{selectedEmployee.full_name}</strong>
              </p>
              
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium mb-1">Termination Type</label>
                  <select
                    value={terminationData.type}
                    onChange={(e) => setTerminationData({...terminationData, type: e.target.value})}
                    className="input-field"
                  >
                    <option value="resigned">Resigned</option>
                    <option value="terminated">Terminated</option>
                    <option value="contract_ended">Contract Ended</option>
                    <option value="retired">Retired</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                
                {terminationData.type === 'other' && (
                  <div>
                    <label className="block text-sm font-medium mb-1">Please specify</label>
                    <input
                      type="text"
                      value={terminationData.otherReason}
                      onChange={(e) => setTerminationData({...terminationData, otherReason: e.target.value})}
                      className="input-field"
                      placeholder="Enter reason..."
                    />
                  </div>
                )}
                
                <div>
                  <label className="block text-sm font-medium mb-1">Termination Date</label>
                  <input
                    type="date"
                    value={terminationData.date}
                    onChange={(e) => setTerminationData({...terminationData, date: e.target.value})}
                    className="input-field"
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-medium mb-1">Reason (Optional)</label>
                  <textarea
                    value={terminationData.reason}
                    onChange={(e) => setTerminationData({...terminationData, reason: e.target.value})}
                    className="input-field"
                    rows="3"
                    placeholder="Additional details..."
                  />
                </div>
                
                <div className="flex space-x-3 pt-4">
                  <button onClick={() => setShowTerminationModal(false)} className="flex-1 px-4 py-2 border rounded-lg">
                    {t('cancel', 'Cancel')}
                  </button>
                  <button onClick={handleTerminateEmployee} className="flex-1 px-4 py-2 bg-red-500 text-white rounded-lg hover:bg-red-600">
                    Terminate Employee
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Employee Profile Modal */}
      {showProfileModal && selectedEmployee && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg max-w-4xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6">
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-xl font-bold">Employee Profile</h2>
                <button onClick={() => setShowProfileModal(false)}><X className="w-6 h-6" /></button>
              </div>
              
              <div className="border-b mb-4">
                <div className="flex space-x-4">
                  <button onClick={() => setActiveTab('personal')} className={`px-4 py-2 ${activeTab === 'personal' ? 'border-b-2 border-sand text-sand' : ''}`}>Personal Info</button>
                  <button onClick={() => setActiveTab('employment')} className={`px-4 py-2 ${activeTab === 'employment' ? 'border-b-2 border-sand text-sand' : ''}`}>Employment Info</button>
                </div>
              </div>

              {activeTab === 'personal' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div><label className="font-medium">Full Name:</label><p>{selectedEmployee.full_name}</p></div>
                    <div><label className="font-medium">Nationality:</label><p>{selectedEmployee.nationality || 'N/A'}</p></div>
                    <div><label className="font-medium">Date of Birth:</label><p>{selectedEmployee.date_of_birth || 'N/A'}</p></div>
                    <div><label className="font-medium">Gender:</label><p>{selectedEmployee.gender === 'male' ? 'Male' : 'Female'}</p></div>
                    <div><label className="font-medium">National ID:</label><p>{selectedEmployee.national_id || 'N/A'}</p></div>
                    <div><label className="font-medium">Email:</label><p>{selectedEmployee.email}</p></div>
                    <div><label className="font-medium">Phone:</label><p>{selectedEmployee.phone || 'N/A'}</p></div>
                    <div><label className="font-medium">Emergency Phone:</label><p>{selectedEmployee.emergency_phone || 'N/A'}</p></div>
                    <div className="col-span-2"><label className="font-medium">Address:</label><p>{selectedEmployee.address || 'N/A'}</p></div>
                  </div>
                </div>
              )}

              {activeTab === 'employment' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div><label className="font-medium">Employee ID:</label><p>{selectedEmployee.employee_id}</p></div>
                    <div><label className="font-medium">Job Title:</label><p>{selectedEmployee.job_title}</p></div>
                    <div><label className="font-medium">Department:</label><p>{selectedEmployee.departments?.name_en || 'N/A'}</p></div>
                    <div><label className="font-medium">Manager:</label><p>{getManagerName(selectedEmployee.manager_id)}</p></div>
                    <div><label className="font-medium">Hire Date:</label><p>{selectedEmployee.hire_date}</p></div>
                    <div><label className="font-medium">Status:</label><p className={`capitalize ${selectedEmployee.status === 'active' ? 'text-green-600' : 'text-red-600'}`}>{selectedEmployee.status}</p></div>
                    {selectedEmployee.termination_date && (
                      <>
                        <div><label className="font-medium">Termination Date:</label><p>{selectedEmployee.termination_date}</p></div>
                        <div><label className="font-medium">Termination Reason:</label><p>{selectedEmployee.termination_reason || 'N/A'}</p></div>
                        <div><label className="font-medium">Termination Type:</label><p>{selectedEmployee.termination_type || 'N/A'}</p></div>
                      </>
                    )}
                    <div><label className="font-medium">User Account:</label><p>{selectedEmployee.user_id ? 'Created' : 'Not Created'}</p></div>
                    {selectedEmployee.user_profile && (
                      <>
                        <div><label className="font-medium">User Role:</label><p>{selectedEmployee.user_profile.role}</p></div>
                        <div><label className="font-medium">User Status:</label><p className={selectedEmployee.user_profile.is_active ? 'text-green-600' : 'text-red-600'}>{selectedEmployee.user_profile.is_active ? 'Active' : 'Inactive'}</p></div>
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Employees;