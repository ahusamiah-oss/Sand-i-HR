import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../services/supabaseClient';
import { useTranslation } from 'react-i18next';
import { 
  FileText, Download, Calendar, Users, Clock, 
  CheckCircle, XCircle, TrendingUp, Filter
} from 'lucide-react';
import toast from 'react-hot-toast';

const Reports = () => {
  const { user, isAdmin, isHR } = useAuth();
  const { t } = useTranslation();
  const [reportType, setReportType] = useState('attendance');
  const [dateRange, setDateRange] = useState({
    start_date: new Date(new Date().setDate(1)).toISOString().split('T')[0],
    end_date: new Date().toISOString().split('T')[0]
  });
  const [selectedEmployee, setSelectedEmployee] = useState('');
  const [employees, setEmployees] = useState([]);
  const [reportData, setReportData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [summary, setSummary] = useState({
    total: 0,
    present: 0,
    absent: 0,
    late: 0,
    onTime: 0
  });

  useEffect(() => {
    fetchEmployees();
  }, []);

  useEffect(() => {
    if (reportType) {
      generateReport();
    }
  }, [reportType, dateRange, selectedEmployee]);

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

  const generateReport = async () => {
    try {
      setLoading(true);
      const companyId = user?.profile?.company_id;
      
      if (reportType === 'attendance') {
        let query = supabase
          .from('attendance')
          .select(`
            *,
            employee:employee_id(id, full_name, employee_id, job_title)
          `)
          .eq('company_id', companyId)
          .gte('date', dateRange.start_date)
          .lte('date', dateRange.end_date);
        
        if (selectedEmployee && !isAdmin && !isHR) {
          query = query.eq('employee_id', selectedEmployee);
        } else if (selectedEmployee) {
          query = query.eq('employee_id', selectedEmployee);
        }
        
        const { data, error } = await query.order('date', { ascending: false });
        
        if (error) throw error;
        setReportData(data || []);
        
        // Calculate summary
        const present = data?.filter(a => a.check_in)?.length || 0;
        const late = data?.filter(a => a.check_in && a.check_in > '09:00:00')?.length || 0;
        setSummary({
          total: data?.length || 0,
          present,
          absent: (data?.length || 0) - present,
          late,
          onTime: present - late
        });
      } 
      else if (reportType === 'leaves') {
        let query = supabase
          .from('leaves')
          .select(`
            *,
            employee:employee_id(id, full_name, employee_id, job_title)
          `)
          .eq('company_id', companyId)
          .gte('start_date', dateRange.start_date)
          .lte('end_date', dateRange.end_date);
        
        if (selectedEmployee && !isAdmin && !isHR) {
          query = query.eq('employee_id', selectedEmployee);
        } else if (selectedEmployee) {
          query = query.eq('employee_id', selectedEmployee);
        }
        
        const { data, error } = await query.order('created_at', { ascending: false });
        
        if (error) throw error;
        setReportData(data || []);
        
        // Calculate summary
        const approved = data?.filter(l => l.status === 'approved')?.length || 0;
        const pending = data?.filter(l => l.status === 'pending')?.length || 0;
        const rejected = data?.filter(l => l.status === 'rejected')?.length || 0;
        setSummary({
          total: data?.length || 0,
          approved,
          pending,
          rejected
        });
      }
      else if (reportType === 'employees') {
        let query = supabase
          .from('employees')
          .select(`
            *,
            departments(name_en, name_ar)
          `)
          .eq('company_id', companyId);
        
        const { data, error } = await query.order('created_at', { ascending: false });
        
        if (error) throw error;
        setReportData(data || []);
        
        // Calculate summary
        const active = data?.filter(e => e.status === 'active')?.length || 0;
        const inactive = data?.filter(e => e.status === 'inactive')?.length || 0;
        setSummary({
          total: data?.length || 0,
          active,
          inactive
        });
      }
    } catch (error) {
      console.error('Error generating report:', error);
      toast.error(t('reports.generate_failed', 'Failed to generate report'));
    } finally {
      setLoading(false);
    }
  };

  const exportToCSV = () => {
    if (reportData.length === 0) {
      toast.error(t('reports.no_data_export', 'No data to export'));
      return;
    }
    
    let headers = [];
    let rows = [];
    
    if (reportType === 'attendance') {
      headers = [t('employees.table.name', 'Employee Name'), t('employees.table.id', 'Employee ID'), t('date', 'Date'), t('check_in', 'Check In'), t('check_out', 'Check Out'), t('status', 'Status')];
      rows = reportData.map(record => [
        record.employee?.full_name || t('common.na', 'N/A'),
        record.employee?.employee_id || t('common.na', 'N/A'),
        record.date,
        record.check_in || '—',
        record.check_out || '—',
        !record.check_in ? t('absent', 'Absent') : (record.check_in <= '09:00:00' ? t('on_time', 'On Time') : t('late', 'Late'))
      ]);
    } 
    else if (reportType === 'leaves') {
      headers = [t('employees.table.name', 'Employee Name'), t('employees.table.id', 'Employee ID'), t('leave_types', 'Leave Type'), t('start_date', 'Start Date'), t('end_date', 'End Date'), t('status', 'Status'), t('reason', 'Reason')];
      rows = reportData.map(record => [
        record.employee?.full_name || t('common.na', 'N/A'),
        record.employee?.employee_id || t('common.na', 'N/A'),
        record.leave_type,
        record.start_date,
        record.end_date,
        record.status,
        record.reason || '—'
      ]);
    }
    else if (reportType === 'employees') {
      headers = [t('employees.table.id', 'Employee ID'), t('full_name', 'Full Name'), t('job_title', 'Job Title'), t('department', 'Department'), t('email', 'Email'), t('phone', 'Phone'), t('hire_date', 'Hire Date'), t('status', 'Status')];
      rows = reportData.map(record => [
        record.employee_id,
        record.full_name,
        record.job_title,
        record.departments?.name_en || t('common.na', 'N/A'),
        record.email,
        record.phone || '—',
        record.hire_date,
        record.status
      ]);
    }
    
    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.map(cell => `"${cell}"`).join(','))
    ].join('\n');
    
    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${reportType}_report_${dateRange.start_date}_to_${dateRange.end_date}.csv`;
    a.click();
    window.URL.revokeObjectURL(url);
    toast.success(t('reports.exported', 'Report exported successfully'));
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <h1 className="text-2xl font-bold text-navy flex items-center">
        <FileText className="w-6 h-6 mr-2 text-sand" />
        {t('reports.title', 'Reports')}
      </h1>

      {/* Report Controls */}
      <div className="card">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-sm font-medium mb-1">{t('reports.report_type', 'Report Type')}</label>
            <select
              value={reportType}
              onChange={(e) => setReportType(e.target.value)}
              className="input-field"
            >
              <option value="attendance">{t('attendance_reports', 'Attendance Report')}</option>
              <option value="leaves">{t('leave_reports', 'Leave Report')}</option>
              <option value="employees">{t('employee_summary', 'Employee Summary')}</option>
            </select>
          </div>
          
          <div>
            <label className="block text-sm font-medium mb-1">{t('start_date', 'Start Date')}</label>
            <input
              type="date"
              value={dateRange.start_date}
              onChange={(e) => setDateRange({...dateRange, start_date: e.target.value})}
              className="input-field"
            />
          </div>
          
          <div>
            <label className="block text-sm font-medium mb-1">{t('end_date', 'End Date')}</label>
            <input
              type="date"
              value={dateRange.end_date}
              onChange={(e) => setDateRange({...dateRange, end_date: e.target.value})}
              className="input-field"
            />
          </div>
          
          <div>
            <label className="block text-sm font-medium mb-1">{t('employees.table.name', 'Employee')}</label>
            <select
              value={selectedEmployee}
              onChange={(e) => setSelectedEmployee(e.target.value)}
              className="input-field"
            >
              <option value="">{t('reports.all_employees', 'All Employees')}</option>
              {employees.map(emp => (
                <option key={emp.id} value={emp.id}>{emp.full_name}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {reportType === 'attendance' && (
          <>
            <div className="card text-center">
              <Users className="w-8 h-8 text-blue-500 mx-auto mb-2" />
              <p className="text-2xl font-bold">{summary.total}</p>
              <p className="text-sm text-gray-600">{t('reports.total_records', 'Total Records')}</p>
            </div>
            <div className="card text-center">
              <CheckCircle className="w-8 h-8 text-green-500 mx-auto mb-2" />
              <p className="text-2xl font-bold">{summary.present}</p>
              <p className="text-sm text-gray-600">{t('present', 'Present')}</p>
            </div>
            <div className="card text-center">
              <XCircle className="w-8 h-8 text-red-500 mx-auto mb-2" />
              <p className="text-2xl font-bold">{summary.absent}</p>
              <p className="text-sm text-gray-600">{t('absent', 'Absent')}</p>
            </div>
            <div className="card text-center">
              <Clock className="w-8 h-8 text-yellow-500 mx-auto mb-2" />
              <p className="text-2xl font-bold">{summary.late}</p>
              <p className="text-sm text-gray-600">{t('late', 'Late')}</p>
            </div>
          </>
        )}
        
        {reportType === 'leaves' && (
          <>
            <div className="card text-center">
              <FileText className="w-8 h-8 text-blue-500 mx-auto mb-2" />
              <p className="text-2xl font-bold">{summary.total}</p>
              <p className="text-sm text-gray-600">{t('reports.total_requests', 'Total Requests')}</p>
            </div>
            <div className="card text-center">
              <CheckCircle className="w-8 h-8 text-green-500 mx-auto mb-2" />
              <p className="text-2xl font-bold">{summary.approved}</p>
              <p className="text-sm text-gray-600">{t('approved', 'Approved')}</p>
            </div>
            <div className="card text-center">
              <Clock className="w-8 h-8 text-yellow-500 mx-auto mb-2" />
              <p className="text-2xl font-bold">{summary.pending}</p>
              <p className="text-sm text-gray-600">{t('pending', 'Pending')}</p>
            </div>
            <div className="card text-center">
              <XCircle className="w-8 h-8 text-red-500 mx-auto mb-2" />
              <p className="text-2xl font-bold">{summary.rejected}</p>
              <p className="text-sm text-gray-600">{t('rejected', 'Rejected')}</p>
            </div>
          </>
        )}
        
        {reportType === 'employees' && (
          <>
            <div className="card text-center">
              <Users className="w-8 h-8 text-blue-500 mx-auto mb-2" />
              <p className="text-2xl font-bold">{summary.total}</p>
              <p className="text-sm text-gray-600">{t('reports.total_employees', 'Total Employees')}</p>
            </div>
            <div className="card text-center">
              <CheckCircle className="w-8 h-8 text-green-500 mx-auto mb-2" />
              <p className="text-2xl font-bold">{summary.active}</p>
              <p className="text-sm text-gray-600">{t('active', 'Active')}</p>
            </div>
            <div className="card text-center">
              <XCircle className="w-8 h-8 text-red-500 mx-auto mb-2" />
              <p className="text-2xl font-bold">{summary.inactive}</p>
              <p className="text-sm text-gray-600">{t('inactive', 'Inactive')}</p>
            </div>
          </>
        )}
      </div>

      {/* Export Button */}
      <div className="flex justify-end">
        <button onClick={exportToCSV} className="btn-secondary flex items-center space-x-2">
          <Download className="w-4 h-4" />
          <span>{t('reports.export_csv', 'Export to CSV')}</span>
        </button>
      </div>

      {/* Report Table */}
      <div className="card overflow-x-auto">
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-sand"></div>
          </div>
        ) : reportData.length === 0 ? (
          <div className="text-center py-12 text-gray-500">
            {t('reports.no_data_criteria', 'No data found for the selected criteria')}
          </div>
        ) : (
          <table className="w-full">
            <thead className="bg-gray-50">
              <tr>
                {reportType === 'attendance' && (
                  <>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500">{t('employees.table.name', 'Employee')}</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500">{t('employees.table.id', 'Employee ID')}</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500">{t('date', 'Date')}</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500">{t('check_in', 'Check In')}</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500">{t('check_out', 'Check Out')}</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500">{t('status', 'Status')}</th>
                  </>
                )}
                {reportType === 'leaves' && (
                  <>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500">{t('employees.table.name', 'Employee')}</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500">{t('employees.table.id', 'Employee ID')}</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500">{t('leave_types', 'Leave Type')}</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500">{t('start_date', 'Start Date')}</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500">{t('end_date', 'End Date')}</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500">{t('status', 'Status')}</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500">{t('reason', 'Reason')}</th>
                  </>
                )}
                {reportType === 'employees' && (
                  <>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500">{t('employees.table.id', 'Employee ID')}</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500">{t('full_name', 'Full Name')}</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500">{t('job_title', 'Job Title')}</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500">{t('department', 'Department')}</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500">{t('email', 'Email')}</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500">{t('phone', 'Phone')}</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500">{t('hire_date', 'Hire Date')}</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500">{t('status', 'Status')}</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {reportData.map((record, index) => (
                <tr key={index} className="hover:bg-gray-50">
                  {reportType === 'attendance' && (
                    <>
                      <td className="px-6 py-4 text-sm">{record.employee?.full_name || 'N/A'}</td>
                      <td className="px-6 py-4 text-sm">{record.employee?.employee_id || 'N/A'}</td>
                      <td className="px-6 py-4 text-sm">{record.date}</td>
                      <td className="px-6 py-4 text-sm">{record.check_in || '—'}</td>
                      <td className="px-6 py-4 text-sm">{record.check_out || '—'}</td>
                      <td className="px-6 py-4">
                        <span className={`px-2 py-1 text-xs rounded-full ${
                          !record.check_in ? 'bg-red-100 text-red-800' :
                          record.check_in <= '09:00:00' ? 'bg-green-100 text-green-800' :
                          'bg-yellow-100 text-yellow-800'
                        }`}>
                          {!record.check_in ? 'Absent' : (record.check_in <= '09:00:00' ? 'On Time' : 'Late')}
                        </span>
                      </td>
                    </>
                  )}
                  {reportType === 'leaves' && (
                    <>
                      <td className="px-6 py-4 text-sm">{record.employee?.full_name || 'N/A'}</td>
                      <td className="px-6 py-4 text-sm">{record.employee?.employee_id || 'N/A'}</td>
                      <td className="px-6 py-4 text-sm capitalize">{record.leave_type}</td>
                      <td className="px-6 py-4 text-sm">{record.start_date}</td>
                      <td className="px-6 py-4 text-sm">{record.end_date}</td>
                      <td className="px-6 py-4">
                        <span className={`px-2 py-1 text-xs rounded-full ${
                          record.status === 'approved' ? 'bg-green-100 text-green-800' :
                          record.status === 'pending' ? 'bg-yellow-100 text-yellow-800' :
                          'bg-red-100 text-red-800'
                        }`}>
                          {record.status}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-sm">{record.reason || '—'}</td>
                    </>
                  )}
                  {reportType === 'employees' && (
                    <>
                      <td className="px-6 py-4 text-sm">{record.employee_id}</td>
                      <td className="px-6 py-4 text-sm font-medium">{record.full_name}</td>
                      <td className="px-6 py-4 text-sm">{record.job_title}</td>
                      <td className="px-6 py-4 text-sm">{record.departments?.name_en || 'N/A'}</td>
                      <td className="px-6 py-4 text-sm">{record.email}</td>
                      <td className="px-6 py-4 text-sm">{record.phone || '—'}</td>
                      <td className="px-6 py-4 text-sm">{record.hire_date}</td>
                      <td className="px-6 py-4">
                        <span className={`px-2 py-1 text-xs rounded-full ${
                          record.status === 'active' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
                        }`}>
                          {record.status}
                        </span>
                      </td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};

export default Reports;