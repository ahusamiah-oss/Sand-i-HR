import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../services/supabaseClient';
import { useTranslation } from 'react-i18next';
import { 
  Clock, CheckCircle, XCircle, Calendar, Search, 
  Edit2, Save, X, Filter, Download, User
} from 'lucide-react';
import toast from 'react-hot-toast';
import { getApplicableWorkLocation, haversineDistanceMeters } from '../../services/locationService';

const Attendance = () => {
  const { user, isAdmin, isHR } = useAuth();
  const { t } = useTranslation();
  const [attendance, setAttendance] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [checkedIn, setCheckedIn] = useState(false);
  const [currentAttendance, setCurrentAttendance] = useState(null);
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);
  const [selectedEmployee, setSelectedEmployee] = useState('');
  const [editingRecord, setEditingRecord] = useState(null);
  const [employeeRecord, setEmployeeRecord] = useState(null);
  const [employeeLookupDone, setEmployeeLookupDone] = useState(false);
  const [stats, setStats] = useState({
    present: 0,
    absent: 0,
    late: 0,
    onTime: 0
  });

  useEffect(() => {
    fetchEmployeeRecord();
    fetchEmployees();
  }, []);

  useEffect(() => {
    if (isAdmin || isHR) {
      fetchAttendance();
      return;
    }
    if (employeeRecord) {
      checkTodayAttendance();
      fetchAttendance();
    } else if (employeeLookupDone) {
      setLoading(false);
    }
  }, [selectedDate, selectedEmployee, employeeRecord, employeeLookupDone, isAdmin, isHR]);

  const fetchEmployeeRecord = async () => {
    try {
      let data = null;
      let error = null;
      const byUser = await supabase
        .from('employees')
        .select('id, department_id, user_id, email')
        .eq('user_id', user?.id)
        .maybeSingle();
      data = byUser.data;
      error = byUser.error;
      if (!data && user?.email) {
        const byEmail = await supabase
          .from('employees')
          .select('id, department_id, user_id, email')
          .eq('email', user.email)
          .maybeSingle();
        data = byEmail.data;
        error = byEmail.error;
      }
      if (error) throw error;
      if (data?.id && !data.user_id) {
        await supabase.from('employees').update({ user_id: user?.id }).eq('id', data.id);
      }
      setEmployeeRecord(data);
    } catch (error) {
      console.error('Error fetching employee record:', error);
    } finally {
      setEmployeeLookupDone(true);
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

  const checkTodayAttendance = async () => {
    try {
      if (!employeeRecord) return;
      
      const today = new Date().toISOString().split('T')[0];
      const { data, error } = await supabase
        .from('attendance')
        .select('*')
        .eq('employee_id', employeeRecord.id)
        .eq('date', today)
        .maybeSingle();
      
      if (error && error.code !== 'PGRST116') throw error;
      
      if (data) {
        setCheckedIn(!!data.check_in);
        setCurrentAttendance(data);
      }
    } catch (error) {
      console.error('Error checking attendance:', error);
    }
  };

  const fetchAttendance = async () => {
    try {
      setLoading(true);
      const companyId = user?.profile?.company_id;
      
      let query = supabase
        .from('attendance')
        .select(`
          *,
          employee:employee_id(id, full_name, employee_id, job_title)
        `)
        .eq('company_id', companyId)
        .eq('date', selectedDate);
      
      if (!isAdmin && !isHR && employeeRecord) {
        query = query.eq('employee_id', employeeRecord.id);
      } else if (selectedEmployee && (isAdmin || isHR)) {
        query = query.eq('employee_id', selectedEmployee);
      }
      
      const { data, error } = await query;
      
      if (error) throw error;
      setAttendance(data || []);
      
      const present = data?.filter(a => a.check_in)?.length || 0;
      const total = (isAdmin || isHR) ? employees.length : 1;
      const late = data?.filter(a => a.check_in && a.check_in > '09:00:00')?.length || 0;
      
      setStats({
        present,
        absent: total - present,
        late,
        onTime: present - late
      });
    } catch (error) {
      console.error('Error fetching attendance:', error);
      toast.error('Failed to load attendance records');
    } finally {
      setLoading(false);
    }
  };

  const handleCheckIn = async () => {
    try {
      if (!employeeRecord) {
        toast.error('Employee record not found. Please contact HR.');
        return;
      }
      
      // Enforce geofence if a location policy exists for this user/department/company
      const companyId = user?.profile?.company_id;
      const locationPolicy = await getApplicableWorkLocation({
        companyId,
        userId: user?.id,
        departmentId: employeeRecord.department_id
      });

      if (locationPolicy) {
        const position = await new Promise((resolve, reject) => {
          if (!navigator.geolocation) {
            reject(new Error('Geolocation not supported'));
            return;
          }
          navigator.geolocation.getCurrentPosition(resolve, reject, {
            enableHighAccuracy: true,
            timeout: 15000,
            maximumAge: 0
          });
        });

        const userPoint = {
          lat: position.coords.latitude,
          lng: position.coords.longitude
        };
        const officePoint = { lat: locationPolicy.latitude, lng: locationPolicy.longitude };
        const distanceM = Math.round(haversineDistanceMeters(userPoint, officePoint));

        if (distanceM > locationPolicy.radius_meters) {
          toast.error(
            `You are not inside the company location. Distance: ${distanceM}m (allowed ${locationPolicy.radius_meters}m).`
          );
          return;
        }
      }

      const now = new Date();
      const time = now.toTimeString().split(' ')[0];
      const today = now.toISOString().split('T')[0];
      
      const { error } = await supabase
        .from('attendance')
        .insert([{
          employee_id: employeeRecord.id,
          company_id: companyId,
          date: today,
          check_in: time,
          status: time <= '09:00:00' ? 'on_time' : 'late'
        }]);
      
      if (error) throw error;
      
      toast.success('Check-in recorded successfully');
      setCheckedIn(true);
      fetchAttendance();
      checkTodayAttendance();
    } catch (error) {
      console.error('Error checking in:', error);
      toast.error('Failed to check in');
    }
  };

  const handleCheckOut = async () => {
    try {
      if (!employeeRecord) return;
      
      const now = new Date();
      const time = now.toTimeString().split(' ')[0];
      const today = new Date().toISOString().split('T')[0];
      
      const { error } = await supabase
        .from('attendance')
        .update({ check_out: time })
        .eq('employee_id', employeeRecord.id)
        .eq('date', today);
      
      if (error) throw error;
      
      toast.success('Check-out recorded successfully');
      setCheckedIn(false);
      fetchAttendance();
      checkTodayAttendance();
    } catch (error) {
      console.error('Error checking out:', error);
      toast.error('Failed to check out');
    }
  };

  const handleEditRecord = async () => {
    if (!editingRecord) return;
    
    try {
      const { error } = await supabase
        .from('attendance')
        .update({
          check_in: editingRecord.check_in,
          check_out: editingRecord.check_out,
          status: editingRecord.check_in && editingRecord.check_in <= '09:00:00' ? 'on_time' : 'late'
        })
        .eq('id', editingRecord.id);
      
      if (error) throw error;
      
      toast.success('Attendance record updated');
      setEditingRecord(null);
      fetchAttendance();
    } catch (error) {
      console.error('Error updating record:', error);
      toast.error('Failed to update record');
    }
  };

  const getStatusBadge = (record) => {
    if (!record.check_in) return { text: 'Absent', color: 'bg-red-100 text-red-800' };
    if (record.check_in <= '09:00:00') return { text: 'On Time', color: 'bg-green-100 text-green-800' };
    return { text: 'Late', color: 'bg-yellow-100 text-yellow-800' };
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-sand"></div>
      </div>
    );
  }

  if (!isAdmin && !isHR && !employeeLookupDone) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-sand"></div>
      </div>
    );
  }

  // If a non-admin/non-HR user has no linked employee record, show a helpful message
  if (!isAdmin && !isHR && employeeLookupDone && !employeeRecord) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold text-navy flex items-center">
          <Clock className="w-6 h-6 mr-2 text-sand" />
          {t('attendance.title', 'Attendance Management')}
        </h1>
        <div className="card text-center py-12">
          <XCircle className="w-14 h-14 text-yellow-500 mx-auto mb-4" />
          <h3 className="text-lg font-semibold text-navy mb-2">{t('attendance.employee_not_linked', 'Employee record not linked')}</h3>
          <p className="text-gray-600">
            {t('attendance.employee_not_linked_desc', 'Your user account is not linked to an employee record, so check-in is disabled. Please contact HR to link your user to your employee profile.')}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-navy flex items-center">
        <Clock className="w-6 h-6 mr-2 text-sand" />
        {t('attendance.title', 'Attendance Management')}
      </h1>

      {/* Check-in card should be for employees. Admin/HR usually manage attendance. */}
      {!isAdmin && !isHR && (
        <div className="card">
          <div className="text-center">
            {checkedIn ? (
              <>
                <CheckCircle className="w-16 h-16 text-green-500 mx-auto mb-4" />
                <h3 className="text-xl font-semibold mb-2">{t('attendance.checked_in', 'You are checked in')}</h3>
                <p className="text-gray-600 mb-4">{t('attendance.check_in_time', { time: currentAttendance?.check_in, defaultValue: `Check-in time: ${currentAttendance?.check_in || ''}` })}</p>
                <button onClick={handleCheckOut} className="btn-primary bg-red-500 hover:bg-red-600">{t('check_out', 'Check Out')}</button>
              </>
            ) : (
              <>
                <Clock className="w-16 h-16 text-sand mx-auto mb-4" />
                <h3 className="text-xl font-semibold mb-2">{t('attendance.ready_to_start', 'Ready to start your day?')}</h3>
                <p className="text-gray-600 mb-4">{t('attendance.dont_forget_checkin', "Don't forget to check in when you arrive")}</p>
                <button onClick={handleCheckIn} className="btn-primary">{t('check_in', 'Check In')}</button>
              </>
            )}
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="card text-center"><p className="text-2xl font-bold text-green-600">{stats.present}</p><p className="text-sm text-gray-600">Present</p></div>
        <div className="card text-center"><p className="text-2xl font-bold text-red-600">{stats.absent}</p><p className="text-sm text-gray-600">Absent</p></div>
        <div className="card text-center"><p className="text-2xl font-bold text-yellow-600">{stats.late}</p><p className="text-sm text-gray-600">Late</p></div>
        <div className="card text-center"><p className="text-2xl font-bold text-blue-600">{stats.onTime}</p><p className="text-sm text-gray-600">On Time</p></div>
      </div>

      <div className="card">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium mb-1">Date</label>
            <div className="relative"><Calendar className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" /><input type="date" value={selectedDate} onChange={(e) => setSelectedDate(e.target.value)} className="input-field pl-10" /></div>
          </div>
          {(isAdmin || isHR) && (
            <div>
              <label className="block text-sm font-medium mb-1">Employee</label>
              <div className="relative"><User className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" /><select value={selectedEmployee} onChange={(e) => setSelectedEmployee(e.target.value)} className="input-field pl-10"><option value="">All Employees</option>{employees.map(emp => (<option key={emp.id} value={emp.id}>{emp.full_name}</option>))}</select></div>
            </div>
          )}
        </div>
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500">Employee</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500">Employee ID</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500">Check In</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500">Check Out</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500">Status</th>
              {(isAdmin || isHR) && <th className="px-6 py-3 text-left text-xs font-medium text-gray-500">Actions</th>}
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {attendance.length === 0 ? (
              <tr><td colSpan="6" className="px-6 py-12 text-center text-gray-500">{t('attendance.no_records', 'No attendance records found')}</td></tr>
            ) : (
              attendance.map((record) => {
                const status = getStatusBadge(record);
                return (
                  <tr key={record.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 text-sm">{record.employee?.full_name || 'N/A'}</td>
                    <td className="px-6 py-4 text-sm">{record.employee?.employee_id || 'N/A'}</td>
                    <td className="px-6 py-4 text-sm">
                      {editingRecord?.id === record.id ? (
                        <input type="time" value={editingRecord.check_in || ''} onChange={(e) => setEditingRecord({...editingRecord, check_in: e.target.value})} className="input-field w-32" />
                      ) : (
                        record.check_in || '—'
                      )}
                    </td>
                    <td className="px-6 py-4 text-sm">
                      {editingRecord?.id === record.id ? (
                        <input type="time" value={editingRecord.check_out || ''} onChange={(e) => setEditingRecord({...editingRecord, check_out: e.target.value})} className="input-field w-32" />
                      ) : (
                        record.check_out || '—'
                      )}
                    </td>
                    <td className="px-6 py-4"><span className={`px-2 py-1 text-xs rounded-full ${status.color}`}>{status.text}</span></td>
                    {(isAdmin || isHR) && (
                      <td className="px-6 py-4">
                        {editingRecord?.id === record.id ? (
                          <div className="flex space-x-2">
                            <button onClick={handleEditRecord} className="text-green-600"><Save className="w-4 h-4" /></button>
                            <button onClick={() => setEditingRecord(null)} className="text-red-600"><X className="w-4 h-4" /></button>
                          </div>
                        ) : (
                          <button onClick={() => setEditingRecord(record)} className="text-blue-600"><Edit2 className="w-4 h-4" /></button>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default Attendance;