import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../services/supabaseClient';
import { useTranslation } from 'react-i18next';
import { 
  Building2, Plus, Edit2, Trash2, X, Save, Users, 
  User, Search, Eye, ChevronRight
} from 'lucide-react';
import toast from 'react-hot-toast';

const Departments = () => {
  const { user, isAdmin, isHR } = useAuth();
  const { t } = useTranslation();
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [showEmployeesModal, setShowEmployeesModal] = useState(false);
  const [editingDepartment, setEditingDepartment] = useState(null);
  const [selectedDepartment, setSelectedDepartment] = useState(null);
  const [departmentEmployees, setDepartmentEmployees] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  
  const [formData, setFormData] = useState({
    name_en: '',
    name_ar: '',
    description_en: '',
    description_ar: '',
    manager_id: ''
  });

  const [employees, setEmployees] = useState([]);

  useEffect(() => {
    fetchDepartments();
    fetchEmployees();
  }, []);

  const fetchDepartments = async () => {
    try {
      setLoading(true);
      const companyId = user?.profile?.company_id;
      
      const { data, error } = await supabase
        .from('departments')
        .select(`
          *,
          manager:manager_id(id, full_name, employee_id)
        `)
        .eq('company_id', companyId)
        .order('name_en');
      
      if (error) throw error;
      
      // Get employee count for each department
      const departmentsWithCount = await Promise.all((data || []).map(async (dept) => {
        const { count, error: countError } = await supabase
          .from('employees')
          .select('*', { count: 'exact', head: true })
          .eq('department_id', dept.id);
        
        return {
          ...dept,
          employee_count: countError ? 0 : count || 0
        };
      }));
      
      setDepartments(departmentsWithCount);
    } catch (error) {
      console.error('Error fetching departments:', error);
      toast.error('Failed to load departments');
    } finally {
      setLoading(false);
    }
  };

  const fetchEmployees = async () => {
    try {
      const companyId = user?.profile?.company_id;
      const { data, error } = await supabase
        .from('employees')
        .select('id, full_name, employee_id, job_title')
        .eq('company_id', companyId)
        .eq('status', 'active');
      
      if (error) throw error;
      setEmployees(data || []);
    } catch (error) {
      console.error('Error fetching employees:', error);
    }
  };

  const fetchDepartmentEmployees = async (departmentId) => {
    try {
      const { data, error } = await supabase
        .from('employees')
        .select('id, full_name, employee_id, job_title, email, phone, status')
        .eq('department_id', departmentId);
      
      if (error) throw error;
      setDepartmentEmployees(data || []);
    } catch (error) {
      console.error('Error fetching department employees:', error);
      toast.error('Failed to load department employees');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const companyId = user?.profile?.company_id;
      
      const cleanData = {
        name_en: formData.name_en,
        name_ar: formData.name_ar,
        description_en: formData.description_en || null,
        description_ar: formData.description_ar || null,
        manager_id: formData.manager_id || null,
        company_id: companyId
      };
      
      if (editingDepartment) {
        const { error } = await supabase
          .from('departments')
          .update(cleanData)
          .eq('id', editingDepartment.id);
        
        if (error) throw error;
        toast.success('Department updated successfully');
      } else {
        const { error } = await supabase
          .from('departments')
          .insert([cleanData]);
        
        if (error) throw error;
        toast.success('Department created successfully');
      }
      
      setShowModal(false);
      resetForm();
      fetchDepartments();
    } catch (error) {
      console.error('Error saving department:', error);
      toast.error(error.message);
    }
  };

  const handleDelete = async (department) => {
    if (department.employee_count > 0) {
      toast.error(`Cannot delete department with ${department.employee_count} employees. Please reassign or remove employees first.`);
      return;
    }
    
    if (window.confirm(`Are you sure you want to delete "${department.name_en}"?`)) {
      try {
        const { error } = await supabase
          .from('departments')
          .delete()
          .eq('id', department.id);
        
        if (error) throw error;
        toast.success('Department deleted successfully');
        fetchDepartments();
      } catch (error) {
        console.error('Error deleting department:', error);
        toast.error('Failed to delete department');
      }
    }
  };

  const handleEdit = (department) => {
    setEditingDepartment(department);
    setFormData({
      name_en: department.name_en,
      name_ar: department.name_ar,
      description_en: department.description_en || '',
      description_ar: department.description_ar || '',
      manager_id: department.manager_id || ''
    });
    setShowModal(true);
  };

  const viewDepartmentDetails = async (department) => {
    setSelectedDepartment(department);
    await fetchDepartmentEmployees(department.id);
    setShowEmployeesModal(true);
  };

  const resetForm = () => {
    setEditingDepartment(null);
    setFormData({
      name_en: '',
      name_ar: '',
      description_en: '',
      description_ar: '',
      manager_id: ''
    });
  };

  const filteredDepartments = departments.filter(dept =>
    dept.name_en.toLowerCase().includes(searchTerm.toLowerCase()) ||
    dept.name_ar.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const getManagerName = (managerId) => {
    const manager = employees.find(emp => emp.id === managerId);
    return manager ? manager.full_name : 'Not Assigned';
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
          <Building2 className="w-6 h-6 mr-2 text-sand" />
          {t('departments.title')}
        </h1>
        {(isAdmin || isHR) && (
          <button onClick={() => { resetForm(); setShowModal(true); }} className="btn-primary flex items-center space-x-2">
            <Plus className="w-4 h-4" />
            <span>{t('departments.create')}</span>
          </button>
        )}
      </div>

      {/* Search Bar */}
      <div className="card">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
          <input
            type="text"
            placeholder="Search departments..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="input-field pl-10"
          />
        </div>
      </div>

      {/* Departments Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredDepartments.length === 0 ? (
          <div className="col-span-full card text-center py-12">
            <Building2 className="w-16 h-16 text-gray-300 mx-auto mb-4" />
            <p className="text-gray-500">No departments found. Click "Create Department" to get started.</p>
          </div>
        ) : (
          filteredDepartments.map((department) => (
            <div key={department.id} className="card hover:shadow-lg transition-all duration-300">
              <div className="flex justify-between items-start mb-3">
                <div>
                  <h3 className="font-bold text-navy text-lg">{department.name_en}</h3>
                  <p className="text-sm text-gray-500">{department.name_ar}</p>
                </div>
                {(isAdmin || isHR) && (
                  <div className="flex space-x-1">
                    <button onClick={() => handleEdit(department)} className="text-green-600 hover:text-green-800">
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button onClick={() => handleDelete(department)} className="text-red-600 hover:text-red-800">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
              
              {department.description_en && (
                <p className="text-gray-600 text-sm mb-3 line-clamp-2">{department.description_en}</p>
              )}
              
              <div className="space-y-2 text-sm border-t pt-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center text-gray-600">
                    <Users className="w-4 h-4 mr-2" />
                    <span>Employees:</span>
                  </div>
                  <span className="font-semibold text-navy">{department.employee_count || 0}</span>
                </div>
                
                <div className="flex items-center justify-between">
                  <div className="flex items-center text-gray-600">
                    <User className="w-4 h-4 mr-2" />
                    <span>Manager:</span>
                  </div>
                  <span className="text-sm">{getManagerName(department.manager_id)}</span>
                </div>
              </div>
              
              <button
                onClick={() => viewDepartmentDetails(department)}
                className="mt-4 w-full flex items-center justify-center space-x-2 px-4 py-2 border border-sand text-sand rounded-lg hover:bg-sand hover:text-white transition-all"
              >
                <Eye className="w-4 h-4" />
                <span>View Details</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          ))
        )}
      </div>

      {/* Create/Edit Department Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg max-w-md w-full">
            <div className="p-6">
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-xl font-bold">
                  {editingDepartment ? t('departments.edit') : t('departments.create')}
                </h2>
                <button onClick={() => setShowModal(false)}><X className="w-6 h-6" /></button>
              </div>
              
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium mb-1">{t('departments.name_en')} *</label>
                  <input
                    type="text"
                    value={formData.name_en}
                    onChange={(e) => setFormData({...formData, name_en: e.target.value})}
                    className="input-field"
                    required
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-medium mb-1">{t('departments.name_ar')} *</label>
                  <input
                    type="text"
                    value={formData.name_ar}
                    onChange={(e) => setFormData({...formData, name_ar: e.target.value})}
                    className="input-field"
                    required
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-medium mb-1">{t('departments.description')} (English)</label>
                  <textarea
                    value={formData.description_en}
                    onChange={(e) => setFormData({...formData, description_en: e.target.value})}
                    className="input-field"
                    rows="2"
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-medium mb-1">{t('departments.description')} (Arabic)</label>
                  <textarea
                    value={formData.description_ar}
                    onChange={(e) => setFormData({...formData, description_ar: e.target.value})}
                    className="input-field"
                    rows="2"
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-medium mb-1">{t('departments.manager')}</label>
                  <select
                    value={formData.manager_id}
                    onChange={(e) => setFormData({...formData, manager_id: e.target.value})}
                    className="input-field"
                  >
                    <option value="">Select Department Manager</option>
                    {employees.map(emp => (
                      <option key={emp.id} value={emp.id}>{emp.full_name} ({emp.job_title})</option>
                    ))}
                  </select>
                </div>
                
                <div className="flex justify-end space-x-3 pt-4">
                  <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 border rounded-lg">Cancel</button>
                  <button type="submit" className="btn-primary flex items-center space-x-2">
                    <Save className="w-4 h-4" />
                    <span>Save</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Department Details Modal */}
      {showEmployeesModal && selectedDepartment && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg max-w-3xl w-full max-h-[80vh] overflow-y-auto">
            <div className="p-6">
              <div className="flex justify-between items-start mb-4">
                <div>
                  <h2 className="text-xl font-bold text-navy">{selectedDepartment.name_en}</h2>
                  <p className="text-gray-500">{selectedDepartment.name_ar}</p>
                </div>
                <button onClick={() => setShowEmployeesModal(false)}><X className="w-6 h-6" /></button>
              </div>
              
              {/* Department Info */}
              <div className="bg-gray-50 p-4 rounded-lg mb-6">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-sm text-gray-500">Department Manager</label>
                    <p className="font-medium">{getManagerName(selectedDepartment.manager_id)}</p>
                  </div>
                  <div>
                    <label className="text-sm text-gray-500">Total Employees</label>
                    <p className="font-medium">{departmentEmployees.length}</p>
                  </div>
                  {selectedDepartment.description_en && (
                    <div className="col-span-2">
                      <label className="text-sm text-gray-500">Description</label>
                      <p className="text-sm">{selectedDepartment.description_en}</p>
                      <p className="text-sm text-gray-600 mt-1">{selectedDepartment.description_ar}</p>
                    </div>
                  )}
                </div>
              </div>
              
              {/* Employees List */}
              <h3 className="font-semibold text-navy mb-3 flex items-center">
                <Users className="w-4 h-4 mr-2" />
                Employees in this Department
              </h3>
              
              {departmentEmployees.length === 0 ? (
                <div className="text-center py-8 text-gray-500">
                  No employees in this department yet.
                </div>
              ) : (
                <div className="space-y-2">
                  {departmentEmployees.map((emp) => (
                    <div key={emp.id} className="flex items-center justify-between p-3 border rounded-lg hover:bg-gray-50">
                      <div>
                        <p className="font-medium">{emp.full_name}</p>
                        <p className="text-sm text-gray-500">{emp.job_title} • {emp.employee_id}</p>
                      </div>
                      <div className="flex items-center space-x-2">
                        <span className={`text-xs px-2 py-1 rounded-full ${emp.status === 'active' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                          {emp.status}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Departments;