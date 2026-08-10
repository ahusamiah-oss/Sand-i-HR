import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../services/supabaseClient';
import { useTranslation } from 'react-i18next';
import { 
  DollarSign, Plus, Edit2, Trash2, X, Save, 
  Download, Search, Calendar, Users, FileText
} from 'lucide-react';
import toast from 'react-hot-toast';

const Payroll = () => {
  const { user, isAdmin, isHR } = useAuth();
  const { t } = useTranslation();
  const [payrollRecords, setPayrollRecords] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [showPayslipModal, setShowPayslipModal] = useState(false);
  const [editingRecord, setEditingRecord] = useState(null);
  const [selectedRecord, setSelectedRecord] = useState(null);
  const [selectedMonth, setSelectedMonth] = useState(new Date().toISOString().slice(0, 7));
  const [searchTerm, setSearchTerm] = useState('');
  
  const [formData, setFormData] = useState({
    employee_id: '',
    month: new Date().toISOString().slice(0, 7),
    basic_salary: 0,
    housing_allowance: 0,
    transport_allowance: 0,
    other_allowances: 0,
    tax: 0,
    social_security: 0,
    other_deductions: 0,
    notes: ''
  });

  useEffect(() => {
    fetchEmployees();
  }, []);

  useEffect(() => {
    if (employees.length > 0) {
      fetchPayrollRecords();
    }
  }, [selectedMonth, employees]);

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
      toast.error(t('payroll.load_employees_failed', 'Failed to load employees'));
    }
  };

  const fetchPayrollRecords = async () => {
    try {
      setLoading(true);
      const companyId = user?.profile?.company_id;
      
      const { data, error } = await supabase
        .from('payroll')
        .select('*')
        .eq('company_id', companyId)
        .eq('month', selectedMonth)
        .order('created_at', { ascending: false });
      
      if (error) throw error;
      
      const payrollWithEmployees = (data || []).map(record => ({
        ...record,
        employee: employees.find(emp => emp.id === record.employee_id)
      }));
      
      setPayrollRecords(payrollWithEmployees);
    } catch (error) {
      console.error('Error fetching payroll records:', error);
      toast.error(t('payroll.load_records_failed', 'Failed to load payroll records'));
    } finally {
      setLoading(false);
    }
  };

  const calculateNetSalary = () => {
    const totalAllowances = (formData.housing_allowance || 0) + 
                           (formData.transport_allowance || 0) + 
                           (formData.other_allowances || 0);
    const totalDeductions = (formData.tax || 0) + 
                           (formData.social_security || 0) + 
                           (formData.other_deductions || 0);
    return (formData.basic_salary || 0) + totalAllowances - totalDeductions;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const companyId = user?.profile?.company_id;
      const netSalary = calculateNetSalary();
      
      const cleanData = {
        employee_id: formData.employee_id,
        month: formData.month,
        basic_salary: formData.basic_salary,
        housing_allowance: formData.housing_allowance || 0,
        transport_allowance: formData.transport_allowance || 0,
        other_allowances: formData.other_allowances || 0,
        tax: formData.tax || 0,
        social_security: formData.social_security || 0,
        other_deductions: formData.other_deductions || 0,
        net_salary: netSalary,
        notes: formData.notes || '',
        company_id: companyId
      };
      
      if (editingRecord) {
        const { error } = await supabase
          .from('payroll')
          .update(cleanData)
          .eq('id', editingRecord.id);
        
        if (error) throw error;
        toast.success(t('payroll.updated', 'Payroll record updated successfully'));
      } else {
        const { error } = await supabase
          .from('payroll')
          .insert([cleanData]);
        
        if (error) throw error;
        toast.success(t('payroll.created', 'Payroll record created successfully'));
      }
      
      setShowModal(false);
      resetForm();
      fetchPayrollRecords();
    } catch (error) {
      console.error('Error saving payroll:', error);
      toast.error(error.message || t('payroll.save_failed', 'Failed to save payroll'));
    }
  };

  const handleDelete = async (record) => {
    if (window.confirm(`Are you sure you want to delete this payroll record?`)) {
      try {
        const { error } = await supabase
          .from('payroll')
          .delete()
          .eq('id', record.id);
        
        if (error) throw error;
        toast.success(t('payroll.deleted', 'Payroll record deleted successfully'));
        fetchPayrollRecords();
      } catch (error) {
        console.error('Error deleting payroll:', error);
        toast.error(t('payroll.delete_failed', 'Failed to delete payroll record'));
      }
    }
  };

  const handleEdit = (record) => {
    setEditingRecord(record);
    setFormData({
      employee_id: record.employee_id,
      month: record.month,
      basic_salary: record.basic_salary,
      housing_allowance: record.housing_allowance || 0,
      transport_allowance: record.transport_allowance || 0,
      other_allowances: record.other_allowances || 0,
      tax: record.tax || 0,
      social_security: record.social_security || 0,
      other_deductions: record.other_deductions || 0,
      notes: record.notes || ''
    });
    setShowModal(true);
  };

  const viewPayslip = (record) => {
    setSelectedRecord(record);
    setShowPayslipModal(true);
  };

  const resetForm = () => {
    setEditingRecord(null);
    setFormData({
      employee_id: '',
      month: selectedMonth,
      basic_salary: 0,
      housing_allowance: 0,
      transport_allowance: 0,
      other_allowances: 0,
      tax: 0,
      social_security: 0,
      other_deductions: 0,
      notes: ''
    });
  };

  const getEmployeeName = (employeeId) => {
    const employee = employees.find(emp => emp.id === employeeId);
    return employee ? employee.full_name : t('common.na', 'N/A');
  };

  const filteredRecords = payrollRecords.filter(record =>
    getEmployeeName(record.employee_id).toLowerCase().includes(searchTerm.toLowerCase())
  );

  const totalPayroll = payrollRecords.reduce((sum, record) => sum + (record.net_salary || 0), 0);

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
        <h1 className="text-2xl font-bold text-navy flex items-center">
          <DollarSign className="w-6 h-6 mr-2 text-sand" />
          {t('payroll.title', 'Payroll Management')}
        </h1>
        {(isAdmin || isHR) && (
          <button onClick={() => { resetForm(); setShowModal(true); }} className="btn-primary flex items-center space-x-2">
            <Plus className="w-4 h-4" />
            <span>{t('payroll.add_record', 'Add Payroll Record')}</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="card"><div className="flex items-center justify-between"><div><p className="text-gray-500 text-sm">{t('payroll.total_payroll', 'Total Payroll')}</p><p className="text-2xl font-bold text-navy">${totalPayroll.toLocaleString()}</p></div><DollarSign className="w-10 h-10 text-green-500" /></div></div>
        <div className="card"><div className="flex items-center justify-between"><div><p className="text-gray-500 text-sm">{t('payroll.total_employees', 'Total Employees')}</p><p className="text-2xl font-bold text-navy">{employees.length}</p></div><Users className="w-10 h-10 text-blue-500" /></div></div>
        <div className="card"><div className="flex items-center justify-between"><div><p className="text-gray-500 text-sm">{t('payroll.month', 'Month')}</p><p className="text-lg font-bold text-navy">{selectedMonth}</p></div><Calendar className="w-10 h-10 text-sand" /></div></div>
      </div>

      <div className="card">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="relative"><Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" /><input type="text" placeholder={t('payroll.search_employee', 'Search by employee name...')} value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="input-field pl-10" /></div>
          <div className="relative"><Calendar className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" /><input type="month" value={selectedMonth} onChange={(e) => setSelectedMonth(e.target.value)} className="input-field pl-10" /></div>
        </div>
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full">
          <thead className="bg-gray-50"><tr><th className="px-6 py-3 text-left text-xs font-medium text-gray-500">{t('employees.table.name', 'Employee')}</th><th className="px-6 py-3 text-left text-xs font-medium text-gray-500">{t('employees.table.id', 'Employee ID')}</th><th className="px-6 py-3 text-left text-xs font-medium text-gray-500">{t('payroll.basic_salary', 'Basic Salary')}</th><th className="px-6 py-3 text-left text-xs font-medium text-gray-500">{t('payroll.allowances', 'Allowances')}</th><th className="px-6 py-3 text-left text-xs font-medium text-gray-500">{t('payroll.deductions', 'Deductions')}</th><th className="px-6 py-3 text-left text-xs font-medium text-gray-500">{t('payroll.net_salary', 'Net Salary')}</th><th className="px-6 py-3 text-left text-xs font-medium text-gray-500">{t('actions', 'Actions')}</th></tr></thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {filteredRecords.length === 0 ? (<tr><td colSpan="7" className="px-6 py-12 text-center text-gray-500">{t('payroll.no_records_month', 'No payroll records found for this month')}</td></tr>) : (filteredRecords.map((record) => { const totalAllowances = (record.housing_allowance || 0) + (record.transport_allowance || 0) + (record.other_allowances || 0); const totalDeductions = (record.tax || 0) + (record.social_security || 0) + (record.other_deductions || 0); return (<tr key={record.id} className="hover:bg-gray-50"><td className="px-6 py-4 text-sm font-medium">{getEmployeeName(record.employee_id)}</td><td className="px-6 py-4 text-sm">{record.employee?.employee_id || t('common.na', 'N/A')}</td><td className="px-6 py-4 text-sm">${record.basic_salary?.toLocaleString()}</td><td className="px-6 py-4 text-sm text-green-600">+${totalAllowances.toLocaleString()}</td><td className="px-6 py-4 text-sm text-red-600">-${totalDeductions.toLocaleString()}</td><td className="px-6 py-4 text-sm font-bold text-navy">${record.net_salary?.toLocaleString()}</td><td className="px-6 py-4 space-x-2"><button onClick={() => viewPayslip(record)} className="text-blue-600"><FileText className="w-4 h-4" /></button>{(isAdmin || isHR) && (<><button onClick={() => handleEdit(record)} className="text-green-600"><Edit2 className="w-4 h-4" /></button><button onClick={() => handleDelete(record)} className="text-red-600"><Trash2 className="w-4 h-4" /></button></>)}</td></tr>);}))}
          </tbody>
        </table>
      </div>

      {/* Add/Edit Payroll Modal */}
      {showModal && (<div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4"><div className="bg-white rounded-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto"><div className="p-6"><div className="flex justify-between items-center mb-4"><h2 className="text-xl font-bold">{editingRecord ? 'Edit Payroll Record' : 'Add Payroll Record'}</h2><button onClick={() => setShowModal(false)}><X className="w-6 h-6" /></button></div><form onSubmit={handleSubmit} className="space-y-4"><div className="grid grid-cols-1 md:grid-cols-2 gap-4"><div><label className="block text-sm font-medium mb-1">Employee *</label><select value={formData.employee_id} onChange={(e) => setFormData({...formData, employee_id: e.target.value})} className="input-field" required><option value="">Select Employee</option>{employees.map(emp => (<option key={emp.id} value={emp.id}>{emp.full_name} ({emp.employee_id})</option>))}</select></div><div><label className="block text-sm font-medium mb-1">Month *</label><input type="month" value={formData.month} onChange={(e) => setFormData({...formData, month: e.target.value})} className="input-field" required /></div></div><div><h3 className="text-md font-semibold text-navy mb-2">Salary Components</h3><div className="grid grid-cols-1 md:grid-cols-2 gap-4"><div><label className="block text-sm font-medium mb-1">Basic Salary *</label><input type="number" value={formData.basic_salary} onChange={(e) => setFormData({...formData, basic_salary: parseFloat(e.target.value)})} className="input-field" required /></div><div><label className="block text-sm font-medium mb-1">Housing Allowance</label><input type="number" value={formData.housing_allowance} onChange={(e) => setFormData({...formData, housing_allowance: parseFloat(e.target.value)})} className="input-field" /></div><div><label className="block text-sm font-medium mb-1">Transport Allowance</label><input type="number" value={formData.transport_allowance} onChange={(e) => setFormData({...formData, transport_allowance: parseFloat(e.target.value)})} className="input-field" /></div><div><label className="block text-sm font-medium mb-1">Other Allowances</label><input type="number" value={formData.other_allowances} onChange={(e) => setFormData({...formData, other_allowances: parseFloat(e.target.value)})} className="input-field" /></div></div></div><div><h3 className="text-md font-semibold text-navy mb-2">Deductions</h3><div className="grid grid-cols-1 md:grid-cols-2 gap-4"><div><label className="block text-sm font-medium mb-1">Tax</label><input type="number" value={formData.tax} onChange={(e) => setFormData({...formData, tax: parseFloat(e.target.value)})} className="input-field" /></div><div><label className="block text-sm font-medium mb-1">Social Security</label><input type="number" value={formData.social_security} onChange={(e) => setFormData({...formData, social_security: parseFloat(e.target.value)})} className="input-field" /></div><div><label className="block text-sm font-medium mb-1">Other Deductions</label><input type="number" value={formData.other_deductions} onChange={(e) => setFormData({...formData, other_deductions: parseFloat(e.target.value)})} className="input-field" /></div></div></div><div><label className="block text-sm font-medium mb-1">Notes</label><textarea value={formData.notes} onChange={(e) => setFormData({...formData, notes: e.target.value})} className="input-field" rows="2" /></div><div className="bg-gray-50 p-4 rounded-lg"><div className="flex justify-between items-center"><span className="font-bold text-navy">Net Salary:</span><span className="text-2xl font-bold text-green-600">${calculateNetSalary().toLocaleString()}</span></div></div><div className="flex justify-end space-x-3 pt-4"><button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 border rounded-lg">Cancel</button><button type="submit" className="btn-primary flex items-center space-x-2"><Save className="w-4 h-4" /><span>Save</span></button></div></form></div></div></div>)}

      {/* Payslip Modal */}
      {showPayslipModal && selectedRecord && (<div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4"><div className="bg-white rounded-lg max-w-2xl w-full"><div className="p-6"><div className="flex justify-between items-center mb-4"><h2 className="text-xl font-bold text-navy">Payslip</h2><button onClick={() => setShowPayslipModal(false)}><X className="w-6 h-6" /></button></div><div className="border rounded-lg p-6"><div className="text-center mb-6"><h3 className="text-2xl font-bold text-sand">SAND-i HR System</h3><p className="text-gray-500">Payroll Statement</p></div><div className="space-y-4"><div className="grid grid-cols-2 gap-4 pb-4 border-b"><div><p className="text-sm text-gray-500">Employee Name</p><p className="font-semibold">{getEmployeeName(selectedRecord.employee_id)}</p></div><div><p className="text-sm text-gray-500">Month</p><p className="font-semibold">{selectedRecord.month}</p></div></div><div><p className="font-semibold text-navy mb-2">Earnings</p><div className="space-y-2"><div className="flex justify-between"><span>Basic Salary</span><span>${selectedRecord.basic_salary?.toLocaleString()}</span></div>{selectedRecord.housing_allowance > 0 && (<div className="flex justify-between"><span>Housing Allowance</span><span>${selectedRecord.housing_allowance?.toLocaleString()}</span></div>)}{selectedRecord.transport_allowance > 0 && (<div className="flex justify-between"><span>Transport Allowance</span><span>${selectedRecord.transport_allowance?.toLocaleString()}</span></div>)}{selectedRecord.other_allowances > 0 && (<div className="flex justify-between"><span>Other Allowances</span><span>${selectedRecord.other_allowances?.toLocaleString()}</span></div>)}</div></div><div><p className="font-semibold text-navy mb-2">Deductions</p><div className="space-y-2">{selectedRecord.tax > 0 && (<div className="flex justify-between"><span>Tax</span><span className="text-red-600">-${selectedRecord.tax?.toLocaleString()}</span></div>)}{selectedRecord.social_security > 0 && (<div className="flex justify-between"><span>Social Security</span><span className="text-red-600">-${selectedRecord.social_security?.toLocaleString()}</span></div>)}{selectedRecord.other_deductions > 0 && (<div className="flex justify-between"><span>Other Deductions</span><span className="text-red-600">-${selectedRecord.other_deductions?.toLocaleString()}</span></div>)}</div></div><div className="pt-4 border-t"><div className="flex justify-between items-center"><span className="font-bold text-lg">Net Salary</span><span className="text-2xl font-bold text-green-600">${selectedRecord.net_salary?.toLocaleString()}</span></div></div></div></div><div className="flex justify-end mt-4"><button className="btn-secondary flex items-center space-x-2"><Download className="w-4 h-4" /><span>Download PDF</span></button></div></div></div></div>)}
    </div>
  );
};

export default Payroll;