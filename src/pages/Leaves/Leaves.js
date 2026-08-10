import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Calendar, Plus, CheckCircle2, XCircle, Clock3, FileText } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../services/supabaseClient';

const LEAVE_BUCKET = process.env.REACT_APP_LEAVE_DOCS_BUCKET || 'leave-docs';

const Leaves = () => {
  const { t } = useTranslation();
  const { user, userRole, isAdmin, isHR } = useAuth();
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [employees, setEmployees] = useState([]);
  const [requests, setRequests] = useState([]);
  const [employeeMap, setEmployeeMap] = useState({});
  const [myEmployee, setMyEmployee] = useState(null);
  const [policy, setPolicy] = useState({ annual_days: 21, sick_days: 14, monthly_hours: 8 });
  const [balance, setBalance] = useState({
    annual_total: 21, annual_used: 0,
    sick_total: 14, sick_used: 0,
    monthly_hours_total: 8, monthly_hours_used: 0
  });
  const [approvalNote, setApprovalNote] = useState({});
  const [logsByLeave, setLogsByLeave] = useState({});
  const [balancesByEmployee, setBalancesByEmployee] = useState({});
  const [balanceSearch, setBalanceSearch] = useState('');
  const [balancePage, setBalancePage] = useState(1);
  const [balancePageSize, setBalancePageSize] = useState(25);
  const [attachment, setAttachment] = useState(null);
  const [profilesByUserId, setProfilesByUserId] = useState({});
  const [form, setForm] = useState({
    leave_type: 'annual',
    start_date: '',
    end_date: '',
    duration_days: 1,
    duration_hours: '',
    reason: ''
  });

  const canApproveAll = isAdmin || isHR;

  useEffect(() => {
    fetchLeavesData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, user?.profile?.company_id, userRole]);

  const uploadAttachment = async (file, companyId) => {
    const ext = file.name.split('.').pop();
    const path = `${companyId}/leave-attachments/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
    const { error } = await supabase.storage.from(LEAVE_BUCKET).upload(path, file, { upsert: false });
    if (error) throw error;
    const { data } = await supabase.storage.from(LEAVE_BUCKET).createSignedUrl(path, 60 * 60);
    return { bucket: LEAVE_BUCKET, path, url: data?.signedUrl || '', name: file.name };
  };

  const fetchLeavesData = async () => {
    try {
      setLoading(true);
      const companyId = user?.profile?.company_id;
      if (!companyId || !user?.id) return;

      const { data: empData } = await supabase
        .from('employees')
        .select('id, full_name, employee_id, user_id, manager_id, status')
        .eq('company_id', companyId);

      const employeesList = (empData || []).filter((e) => e.status === 'active');
      setEmployees(employeesList);
      const empMap = {};
      employeesList.forEach((e) => { empMap[e.id] = e; });
      setEmployeeMap(empMap);

      let roleMap = {};
      try {
        const userIds = employeesList.map((e) => e.user_id).filter(Boolean);
        if (userIds.length) {
          const { data: profiles } = await supabase
            .from('profiles')
            .select('id, role')
            .eq('company_id', companyId)
            .in('id', userIds);
          (profiles || []).forEach((p) => { roleMap[p.id] = p.role; });
          setProfilesByUserId(roleMap);
        } else {
          setProfilesByUserId({});
        }
      } catch {
        setProfilesByUserId({});
      }

      const myEmp = employeesList.find((e) => e.user_id === user.id) || null;
      setMyEmployee(myEmp);

      let policyData = null;
      try {
        const { data } = await supabase
          .from('company_leave_policies')
          .select('*')
          .eq('company_id', companyId)
          .maybeSingle();
        policyData = data || null;
      } catch {
        policyData = null;
      }
      const effectivePolicy = {
        annual_days: policyData?.annual_days ?? 21,
        sick_days: policyData?.sick_days ?? 14,
        monthly_hours: policyData?.monthly_hours ?? 8
      };
      setPolicy(effectivePolicy);

      if (myEmp?.id) {
        let myBalance = null;
        try {
          const { data } = await supabase
            .from('employee_leave_balances')
            .select('*')
            .eq('employee_id', myEmp.id)
            .maybeSingle();
          myBalance = data || null;
        } catch {
          myBalance = null;
        }
        setBalance({
          annual_total: myBalance?.annual_total ?? effectivePolicy.annual_days,
          annual_used: myBalance?.annual_used ?? 0,
          sick_total: myBalance?.sick_total ?? effectivePolicy.sick_days,
          sick_used: myBalance?.sick_used ?? 0,
          monthly_hours_total: myBalance?.monthly_hours_total ?? effectivePolicy.monthly_hours,
          monthly_hours_used: myBalance?.monthly_hours_used ?? 0
        });
      }

      const { data: leaveRows, error: leaveErr } = await supabase
        .from('leaves')
        .select('*')
        .eq('company_id', companyId)
        .order('created_at', { ascending: false });
      if (leaveErr) throw leaveErr;

      let visible = leaveRows || [];
      if (!canApproveAll) {
        if (userRole === 'employee') {
          visible = visible.filter((l) => l.requester_profile_id === user.id || (myEmp && l.employee_id === myEmp.id));
        } else if (userRole === 'manager') {
          const managerEmp = employeesList.find((e) => e.user_id === user.id);
          const managedIds = new Set(
            employeesList.filter((e) => e.manager_id && managerEmp && e.manager_id === managerEmp.id).map((e) => e.id)
          );
          visible = visible.filter((l) => managedIds.has(l.employee_id) || l.requester_profile_id === user.id);
        }
      } else if (userRole === 'hr') {
        const allowedEmployeeIds = new Set(
          employeesList
            .filter((e) => (roleMap[e.user_id] || 'employee') !== 'admin')
            .map((e) => e.id)
        );
        visible = visible.filter((l) => allowedEmployeeIds.has(l.employee_id));
      }

      const withSigned = await Promise.all(
        visible.map(async (row) => {
          if (row.attachment_bucket && row.attachment_path) {
            const { data } = await supabase.storage
              .from(row.attachment_bucket)
              .createSignedUrl(row.attachment_path, 60 * 60);
            return { ...row, attachment_url: data?.signedUrl || row.attachment_url || '' };
          }
          return row;
        })
      );
      setRequests(withSigned);

      try {
        const empIds = employeesList.map((e) => e.id);
        if (empIds.length) {
          const { data: allBalances } = await supabase
            .from('employee_leave_balances')
            .select('*')
            .in('employee_id', empIds);
          const map = {};
          (allBalances || []).forEach((b) => { map[b.employee_id] = b; });
          setBalancesByEmployee(map);
        } else {
          setBalancesByEmployee({});
        }
      } catch {
        setBalancesByEmployee({});
      }

      const ids = withSigned.map((l) => l.id);
      if (ids.length) {
        let logs = [];
        try {
          const { data } = await supabase
            .from('leave_approval_logs')
            .select('*')
            .in('leave_id', ids)
            .order('created_at', { ascending: false });
          logs = data || [];
        } catch {
          logs = [];
        }
        const grouped = {};
        logs.forEach((l) => {
          grouped[l.leave_id] = grouped[l.leave_id] || [];
          grouped[l.leave_id].push(l);
        });
        setLogsByLeave(grouped);
      } else {
        setLogsByLeave({});
      }
    } catch (e) {
      toast.error(e?.message || 'Failed to load leaves');
    } finally {
      setLoading(false);
    }
  };

  const submitLeave = async (e) => {
    e.preventDefault();
    try {
      setSubmitting(true);
      const companyId = user?.profile?.company_id;
      if (!companyId) throw new Error('Missing company');
      if (!myEmployee?.id) throw new Error('Employee record not found for your account');
      if (!form.reason.trim()) throw new Error('Reason is required');
      if (!form.start_date) throw new Error('Start date is required');
      if (form.leave_type !== 'hours' && !form.end_date) throw new Error('End date is required');
      if (form.leave_type === 'hours' && (!form.duration_hours || Number(form.duration_hours) <= 0)) {
        throw new Error('Hours must be greater than zero');
      }

      let uploaded = null;
      if (attachment) {
        uploaded = await uploadAttachment(attachment, companyId);
      }

      const payload = {
        company_id: companyId,
        user_id: user.id,
        employee_id: myEmployee.id,
        requester_profile_id: user.id,
        leave_type: form.leave_type,
        start_date: form.start_date,
        end_date: form.leave_type === 'hours' ? form.start_date : form.end_date,
        duration_days: form.leave_type === 'hours' ? null : Number(form.duration_days || 1),
        duration_hours: form.leave_type === 'hours' ? Number(form.duration_hours) : null,
        reason: form.reason.trim(),
        status: 'pending',
        review_note: null,
        reviewed_by: null,
        reviewed_at: null,
        attachment_bucket: uploaded?.bucket || null,
        attachment_path: uploaded?.path || null,
        attachment_url: uploaded?.url || null,
        attachment_name: uploaded?.name || null
      };

      let insertError = null;
      const { error } = await supabase.from('leaves').insert([payload]);
      insertError = error || null;
      if (insertError && String(insertError.message || '').includes('attachment_bucket')) {
        const fallbackPayload = { ...payload };
        delete fallbackPayload.attachment_bucket;
        delete fallbackPayload.attachment_path;
        delete fallbackPayload.attachment_url;
        delete fallbackPayload.attachment_name;
        const { error: fallbackErr } = await supabase.from('leaves').insert([fallbackPayload]);
        insertError = fallbackErr || null;
      }
      if (insertError) throw insertError;
      toast.success('Leave request submitted');
      setForm({
        leave_type: 'annual',
        start_date: '',
        end_date: '',
        duration_days: 1,
        duration_hours: '',
        reason: ''
      });
      setAttachment(null);
      fetchLeavesData();
    } catch (e2) {
      toast.error(e2?.message || 'Failed to submit leave');
    } finally {
      setSubmitting(false);
    }
  };

  const canApproveLeave = (leave) => {
    if (canApproveAll) return true;
    if (userRole !== 'manager') return false;
    const managerEmp = employees.find((e) => e.user_id === user.id);
    const target = employeeMap[leave.employee_id];
    if (!managerEmp || !target) return false;
    return target.manager_id === managerEmp.id;
  };

  const applyLeaveBalanceUsage = async (leave, companyId) => {
    let existing = null;
    try {
      const { data } = await supabase
        .from('employee_leave_balances')
        .select('*')
        .eq('employee_id', leave.employee_id)
        .maybeSingle();
      existing = data || null;
    } catch {
      existing = null;
    }

    const base = {
      company_id: companyId,
      employee_id: leave.employee_id,
      annual_total: existing?.annual_total ?? policy.annual_days,
      annual_used: existing?.annual_used ?? 0,
      sick_total: existing?.sick_total ?? policy.sick_days,
      sick_used: existing?.sick_used ?? 0,
      monthly_hours_total: existing?.monthly_hours_total ?? policy.monthly_hours,
      monthly_hours_used: existing?.monthly_hours_used ?? 0
    };

    if (leave.leave_type === 'annual') {
      base.annual_used = Number(base.annual_used) + Number(leave.duration_days || 0);
    } else if (leave.leave_type === 'sick') {
      base.sick_used = Number(base.sick_used) + Number(leave.duration_days || 0);
    } else if (leave.leave_type === 'hours') {
      base.monthly_hours_used = Number(base.monthly_hours_used) + Number(leave.duration_hours || 0);
    }

    const { error } = await supabase
      .from('employee_leave_balances')
      .upsert(base, { onConflict: 'employee_id' });
    if (error) {
      // If table/column not ready yet, don't block approval flow.
      return;
    }
  };

  const decideLeave = async (leave, decision) => {
    try {
      const note = (approvalNote[leave.id] || '').trim();
      if (!note) {
        toast.error('Please add approval/rejection reason');
        return;
      }
      if (!canApproveLeave(leave)) {
        toast.error('You are not allowed to review this leave');
        return;
      }
      const companyId = user?.profile?.company_id;
      const nextStatus = decision === 'approve' ? 'approved' : 'rejected';

      const { error: leaveError } = await supabase
        .from('leaves')
        .update({
          status: nextStatus,
          review_note: note,
          reviewed_by: user.id,
          reviewed_at: new Date().toISOString()
        })
        .eq('id', leave.id)
        .eq('status', 'pending');
      if (leaveError) throw leaveError;

      try {
        await supabase.from('leave_approval_logs').insert([{
          company_id: companyId,
          leave_id: leave.id,
          action: decision === 'approve' ? 'APPROVED' : 'REJECTED',
          actor_profile_id: user.id,
          actor_role: userRole,
          note
        }]);
      } catch {
        // keep flow working if log table not migrated yet
      }

      if (decision === 'approve') {
        await applyLeaveBalanceUsage(leave, companyId);
      }

      setApprovalNote((p) => ({ ...p, [leave.id]: '' }));
      toast.success(`Leave ${nextStatus}`);
      fetchLeavesData();
    } catch (e) {
      toast.error(e?.message || 'Failed to review leave');
    }
  };

  const annualLeft = Math.max(0, Number(balance.annual_total) - Number(balance.annual_used));
  const sickLeft = Math.max(0, Number(balance.sick_total) - Number(balance.sick_used));
  const monthlyHoursLeft = Math.max(0, Number(balance.monthly_hours_total) - Number(balance.monthly_hours_used));

  const myVisibleEmployees = useMemo(() => {
    if (canApproveAll) return employees;
    if (userRole !== 'manager') return [];
    const managerEmp = employees.find((e) => e.user_id === user.id);
    if (!managerEmp) return [];
    return employees.filter((e) => e.manager_id === managerEmp.id);
  }, [employees, canApproveAll, userRole, user.id]);

  const balanceRows = useMemo(() => {
    const base = employees.filter((e) => !balanceSearch || (e.full_name || '').toLowerCase().includes(balanceSearch.toLowerCase()));
    if (userRole === 'hr') {
      return base.filter((e) => (profilesByUserId[e.user_id] || 'employee') !== 'admin');
    }
    return base;
  }, [employees, balanceSearch, profilesByUserId, userRole]);
  const totalBalancePages = Math.max(1, Math.ceil(balanceRows.length / balancePageSize));
  const pagedBalanceRows = useMemo(() => {
    const start = (balancePage - 1) * balancePageSize;
    return balanceRows.slice(start, start + balancePageSize);
  }, [balanceRows, balancePage, balancePageSize]);

  useEffect(() => {
    if (balancePage > totalBalancePages) setBalancePage(1);
  }, [balancePage, totalBalancePages]);

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold text-navy flex items-center">
          <Calendar className="w-6 h-6 mr-2 text-sand" />
          {t('leaves.title', 'Leave Management')}
        </h1>
      </div>

      {/* Leave balances for employee */}
      {myEmployee && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="card">
            <div className="text-sm text-gray-500">Annual Leave</div>
            <div className="text-2xl font-bold text-navy">{annualLeft}</div>
            <div className="text-xs text-gray-500">Used: {balance.annual_used} / Total: {balance.annual_total}</div>
          </div>
          <div className="card">
            <div className="text-sm text-gray-500">Sick Leave</div>
            <div className="text-2xl font-bold text-navy">{sickLeft}</div>
            <div className="text-xs text-gray-500">Used: {balance.sick_used} / Total: {balance.sick_total}</div>
          </div>
          <div className="card">
            <div className="text-sm text-gray-500">Monthly Hours</div>
            <div className="text-2xl font-bold text-navy">{monthlyHoursLeft}</div>
            <div className="text-xs text-gray-500">Used: {balance.monthly_hours_used} / Total: {balance.monthly_hours_total}</div>
          </div>
        </div>
      )}

      {/* Submit leave request (employee) */}
      {userRole === 'employee' && (
        <div className="card">
          <h2 className="text-lg font-semibold mb-4 flex items-center">
            <Plus className="w-5 h-5 mr-2 text-sand" />
              {t('leaves.request_leave', 'Request Leave')}
          </h2>
          <form onSubmit={submitLeave} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1">{t('leaves.type', 'Type')}</label>
                <select
                  className="input-field"
                  value={form.leave_type}
                  onChange={(e) => setForm((p) => ({ ...p, leave_type: e.target.value }))}
                >
                  <option value="annual">{t('leaves.annual', 'Annual')}</option>
                  <option value="sick">{t('leaves.sick', 'Sick')}</option>
                  <option value="hours">{t('leaves.hours', 'Hours')}</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">{t('leaves.start_date', 'Start Date')}</label>
                <input
                  type="date"
                  className="input-field"
                  value={form.start_date}
                  onChange={(e) => setForm((p) => ({ ...p, start_date: e.target.value }))}
                />
              </div>
              {form.leave_type !== 'hours' && (
                <>
                  <div>
                    <label className="block text-sm font-medium mb-1">{t('leaves.end_date', 'End Date')}</label>
                    <input
                      type="date"
                      className="input-field"
                      value={form.end_date}
                      onChange={(e) => setForm((p) => ({ ...p, end_date: e.target.value }))}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">{t('leaves.duration_days', 'Duration (days)')}</label>
                    <input
                      type="number"
                      min="1"
                      className="input-field"
                      value={form.duration_days}
                      onChange={(e) => setForm((p) => ({ ...p, duration_days: e.target.value }))}
                    />
                  </div>
                </>
              )}
              {form.leave_type === 'hours' && (
                <div>
                  <label className="block text-sm font-medium mb-1">{t('leaves.duration_hours', 'Duration (hours)')}</label>
                  <input
                    type="number"
                    min="1"
                    step="0.5"
                    className="input-field"
                    value={form.duration_hours}
                    onChange={(e) => setForm((p) => ({ ...p, duration_hours: e.target.value }))}
                  />
                </div>
              )}
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">{t('leaves.reason', 'Reason')}</label>
              <textarea
                className="input-field"
                rows="3"
                value={form.reason}
                onChange={(e) => setForm((p) => ({ ...p, reason: e.target.value }))}
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">{t('leaves.attachment_optional', 'Attachment (optional)')}</label>
              <input
                type="file"
                accept=".pdf,.doc,.docx,.png,.jpg,.jpeg,.webp"
                onChange={(e) => setAttachment(e.target.files?.[0] || null)}
              />
            </div>
            <button className="btn-primary" disabled={submitting}>
              {submitting ? t('leaves.submitting', 'Submitting...') : t('leaves.submit_leave', 'Submit Leave Request')}
            </button>
          </form>
        </div>
      )}

      {/* Approval scope summary */}
      {(canApproveAll || userRole === 'manager') && (
        <div className="card">
          <div className="text-sm text-gray-600">
            {canApproveAll
              ? t('leaves.review_all', 'You can review all company leave requests.')
              : t('leaves.review_managed', { count: myVisibleEmployees.length, defaultValue: `You can review leaves for ${myVisibleEmployees.length} managed employee(s).` })}
          </div>
        </div>
      )}

      {canApproveAll && (
        <div className="card">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-lg font-semibold text-navy">{t('leaves.employee_balances', 'Employee Leave Balances')}</h2>
            <div className="flex gap-2">
              <input
                className="input-field max-w-xs"
                placeholder={t('leaves.search_employee', 'Search employee...')}
                value={balanceSearch}
                onChange={(e) => {
                  setBalanceSearch(e.target.value);
                  setBalancePage(1);
                }}
              />
              <select
                className="input-field w-28"
                value={balancePageSize}
                onChange={(e) => {
                  setBalancePageSize(Number(e.target.value));
                  setBalancePage(1);
                }}
              >
                <option value={10}>10</option>
                <option value={25}>25</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
              </select>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-3 py-2 text-left">{t('employees.table.name', 'Employee')}</th>
                  <th className="px-3 py-2 text-left">{t('employees.table.id', 'Employee ID')}</th>
                  <th className="px-3 py-2 text-left">{t('leaves.annual_used_left', 'Annual (used/left)')}</th>
                  <th className="px-3 py-2 text-left">{t('leaves.sick_used_left', 'Sick (used/left)')}</th>
                  <th className="px-3 py-2 text-left">{t('leaves.hours_used_left', 'Hours (used/left)')}</th>
                </tr>
              </thead>
              <tbody>
            {pagedBalanceRows.map((e) => {
              const b = balancesByEmployee[e.id];
              const aTotal = Number(b?.annual_total ?? policy.annual_days);
              const aUsed = Number(b?.annual_used ?? 0);
              const sTotal = Number(b?.sick_total ?? policy.sick_days);
              const sUsed = Number(b?.sick_used ?? 0);
              const hTotal = Number(b?.monthly_hours_total ?? policy.monthly_hours);
              const hUsed = Number(b?.monthly_hours_used ?? 0);
              return (
                <tr key={e.id} className="border-t">
                  <td className="px-3 py-2 font-medium">{e.full_name}</td>
                  <td className="px-3 py-2">{e.employee_id || '-'}</td>
                  <td className="px-3 py-2">{aUsed} / {Math.max(0, aTotal - aUsed)}</td>
                  <td className="px-3 py-2">{sUsed} / {Math.max(0, sTotal - sUsed)}</td>
                  <td className="px-3 py-2">{hUsed} / {Math.max(0, hTotal - hUsed)}</td>
                </tr>
              );
            })}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between mt-3 text-sm text-gray-600">
            <span>{t('leaves.pagination_count', { from: balanceRows.length ? (balancePage - 1) * balancePageSize + 1 : 0, to: Math.min(balancePage * balancePageSize, balanceRows.length), total: balanceRows.length, defaultValue: `${balanceRows.length ? (balancePage - 1) * balancePageSize + 1 : 0}-${Math.min(balancePage * balancePageSize, balanceRows.length)} of ${balanceRows.length}` })}</span>
            <div className="flex gap-2">
              <button
                className="px-3 py-1 border rounded disabled:opacity-50"
                disabled={balancePage <= 1}
                onClick={() => setBalancePage((p) => Math.max(1, p - 1))}
              >
                {t('leaves.prev', 'Prev')}
              </button>
              <button
                className="px-3 py-1 border rounded disabled:opacity-50"
                disabled={balancePage >= totalBalancePages}
                onClick={() => setBalancePage((p) => Math.min(totalBalancePages, p + 1))}
              >
                {t('leaves.next', 'Next')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Requests list */}
      <div className="space-y-4">
        {loading ? (
          <div className="card text-center py-8 text-gray-500">{t('loading', 'Loading...')}</div>
        ) : requests.length === 0 ? (
          <div className="card text-center py-8 text-gray-500">{t('leaves.no_requests', 'No leave requests found.')}</div>
        ) : (
          requests.map((leave) => {
            const emp = employeeMap[leave.employee_id];
            const bal = balancesByEmployee[leave.employee_id];
            const annualTotal = Number(bal?.annual_total ?? policy.annual_days);
            const annualUsed = Number(bal?.annual_used ?? 0);
            const sickTotal = Number(bal?.sick_total ?? policy.sick_days);
            const sickUsed = Number(bal?.sick_used ?? 0);
            const hoursTotal = Number(bal?.monthly_hours_total ?? policy.monthly_hours);
            const hoursUsed = Number(bal?.monthly_hours_used ?? 0);
            const canReview = canApproveLeave(leave) && leave.status === 'pending';
            const statusStyle =
              leave.status === 'approved'
                ? 'bg-green-100 text-green-700'
                : leave.status === 'rejected'
                ? 'bg-red-100 text-red-700'
                : 'bg-yellow-100 text-yellow-700';
            return (
              <div key={leave.id} className="card">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2 mb-2">
                      <span className={`px-2 py-1 rounded-full text-xs ${statusStyle}`}>{leave.status}</span>
                      <span className="text-xs text-gray-500">{leave.leave_type}</span>
                    </div>
                    <div className="font-semibold text-navy">
                      {emp?.full_name || 'Unknown Employee'} {emp?.employee_id ? `(${emp.employee_id})` : ''}
                    </div>
                    <div className="text-sm text-gray-600 mt-1">
                      {leave.start_date} - {leave.end_date}
                      {leave.duration_days ? ` • ${leave.duration_days} day(s)` : ''}
                      {leave.duration_hours ? ` • ${leave.duration_hours} hour(s)` : ''}
                    </div>
                    {(canApproveAll || userRole === 'manager') && (
                      <div className="text-xs text-gray-500 mt-1">
                        Annual: used {annualUsed}, left {Math.max(0, annualTotal - annualUsed)} •
                        Sick: used {sickUsed}, left {Math.max(0, sickTotal - sickUsed)} •
                        Hours: used {hoursUsed}, left {Math.max(0, hoursTotal - hoursUsed)}
                      </div>
                    )}
                    <div className="text-sm mt-2">{leave.reason}</div>
                    {leave.attachment_url && (
                      <a
                        href={leave.attachment_url}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-2 inline-flex items-center text-sand underline text-sm"
                      >
                        <FileText className="w-4 h-4 mr-1" />
                        {leave.attachment_name || 'Open attachment'}
                      </a>
                    )}
                    {leave.review_note && (
                      <div className="mt-3 text-sm">
                        <span className="font-medium">Review note: </span>{leave.review_note}
                      </div>
                    )}
                  </div>
                  {leave.status === 'approved' ? (
                    <CheckCircle2 className="w-5 h-5 text-green-600" />
                  ) : leave.status === 'rejected' ? (
                    <XCircle className="w-5 h-5 text-red-600" />
                  ) : (
                    <Clock3 className="w-5 h-5 text-yellow-600" />
                  )}
                </div>

                {canReview && (
                  <div className="mt-4 border-t pt-4 space-y-2">
                    <textarea
                      className="input-field"
                      rows="2"
                      placeholder="Add approval/rejection reason"
                      value={approvalNote[leave.id] || ''}
                      onChange={(e) => setApprovalNote((p) => ({ ...p, [leave.id]: e.target.value }))}
                    />
                    <div className="flex gap-2">
                      <button className="btn-primary" onClick={() => decideLeave(leave, 'approve')}>Approve</button>
                      <button className="px-4 py-2 rounded-lg bg-red-600 text-white" onClick={() => decideLeave(leave, 'reject')}>Reject</button>
                    </div>
                  </div>
                )}

                {(logsByLeave[leave.id] || []).length > 0 && (
                  <div className="mt-4 border-t pt-3 space-y-2">
                    {(logsByLeave[leave.id] || []).map((log) => (
                      <div key={log.id} className="text-xs text-gray-600 bg-gray-50 rounded p-2">
                        <span className="font-medium">{log.action}</span> by {log.actor_role} • {new Date(log.created_at).toLocaleString()}
                        <div>{log.note}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

export default Leaves;