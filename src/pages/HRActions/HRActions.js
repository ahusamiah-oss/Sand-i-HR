import React, { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useTranslation } from 'react-i18next';
import { supabase } from '../../services/supabaseClient';
import { ClipboardList, Plus, Send, FileText, Download } from 'lucide-react';
import toast from 'react-hot-toast';

const HR_BUCKET = process.env.REACT_APP_HR_DOCS_BUCKET || 'hr-docs';

const HRActions = () => {
  const { user, userRole, isAdmin, isHR, companyBranding } = useAuth();
  const { t } = useTranslation();
  const [loading, setLoading] = useState(true);
  const [cases, setCases] = useState([]);
  const [commentsByCase, setCommentsByCase] = useState({});
  const [employees, setEmployees] = useState([]);
  const [profilesById, setProfilesById] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [commentText, setCommentText] = useState({});
  const [requestAttachment, setRequestAttachment] = useState(null);
  const [issueAttachment, setIssueAttachment] = useState(null);
  const [commentAttachment, setCommentAttachment] = useState({});

  const [requestForm, setRequestForm] = useState({
    request_type: 'warning_request',
    employee_id: '',
    comment: ''
  });

  const [issueForm, setIssueForm] = useState({
    issue_type: 'warning',
    title: '',
    employee_id: '',
    details: '',
    signature_name: '',
    signature_title: '',
    effective_date: new Date().toISOString().split('T')[0],
    expiry_date: ''
  });

  const canIssue = isAdmin || isHR;

  useEffect(() => {
    fetchAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchAll = async () => {
    try {
      setLoading(true);
      const companyId = user?.profile?.company_id;
      if (!companyId) return;

      const { data: empData, error: empErr } = await supabase
        .from('employees')
        .select('id, full_name, employee_id, department_id, user_id')
        .eq('company_id', companyId)
        .eq('status', 'active')
        .order('full_name');
      if (empErr) throw empErr;
      setEmployees(empData || []);

      const userIds = (empData || []).map((e) => e.user_id).filter(Boolean);
      if (userIds.length) {
        const { data: profs } = await supabase
          .from('profiles')
          .select('id, full_name, role, email')
          .in('id', userIds);
        const map = {};
        (profs || []).forEach((p) => (map[p.id] = p));
        setProfilesById(map);
      }

      let query = supabase
        .from('hr_cases')
        .select('*')
        .eq('company_id', companyId)
        .order('created_at', { ascending: false });

      if (userRole === 'manager') {
        query = query.eq('requester_id', user.id);
      }

      const { data: caseData, error: caseErr } = await query;
      if (caseErr) throw caseErr;

      const withSigned = await Promise.all(
        (caseData || []).map(async (c) => {
          const next = { ...c };
          if (c.pdf_bucket && c.pdf_path) {
            const { data } = await supabase.storage.from(c.pdf_bucket).createSignedUrl(c.pdf_path, 60 * 60);
            next.pdf_url = data?.signedUrl || c.pdf_url || '';
          }
          if (c.logo_bucket && c.logo_path) {
            const { data } = await supabase.storage.from(c.logo_bucket).createSignedUrl(c.logo_path, 60 * 60);
            next.logo_url = data?.signedUrl || c.logo_url || '';
          }
          return next;
        })
      );
      setCases(withSigned);

      const caseIds = (withSigned || []).map((c) => c.id);
      if (caseIds.length) {
        const { data: comments } = await supabase
          .from('hr_case_comments')
          .select('*')
          .in('case_id', caseIds)
          .order('created_at', { ascending: true });
        const grouped = {};
        (comments || []).forEach((row) => {
          grouped[row.case_id] = grouped[row.case_id] || [];
          grouped[row.case_id].push(row);
        });
        setCommentsByCase(grouped);
      } else {
        setCommentsByCase({});
      }
    } catch (e) {
      toast.error(e?.message || 'Failed to load HR actions');
    } finally {
      setLoading(false);
    }
  };

  const uploadToBucket = async (file, kind) => {
    const companyId = user?.profile?.company_id;
    const ext = file.name.split('.').pop();
    const path = `${companyId}/${kind}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
    const { error } = await supabase.storage.from(HR_BUCKET).upload(path, file, { upsert: false });
    if (error) throw error;
    const { data } = await supabase.storage.from(HR_BUCKET).createSignedUrl(path, 60 * 60);
    return { bucket: HR_BUCKET, path, url: data?.signedUrl || '' };
  };

  const submitManagerRequest = async (e) => {
    e.preventDefault();
    try {
      setSubmitting(true);
      if (!requestForm.employee_id || !requestForm.comment.trim()) {
        throw new Error(t('hr_actions.validation.employee_comment_required'));
      }
      const companyId = user?.profile?.company_id;
      const emp = employees.find((x) => x.id === requestForm.employee_id);
      if (!emp) throw new Error(t('hr_actions.validation.employee_not_found'));

      const { error } = await supabase.from('hr_cases').insert([
        {
          company_id: companyId,
          requester_id: user.id,
          target_employee_id: emp.id,
          target_profile_id: emp.user_id || null,
          request_type: requestForm.request_type,
          title: requestForm.request_type,
          description: requestForm.comment,
          issue_mode: 'request',
          status: 'open'
        }
      ]);
      if (error) throw error;
      if (requestAttachment) {
        const uploaded = await uploadToBucket(requestAttachment, 'request-attachment');
        await supabase.from('hr_cases').update({
          request_attachment_bucket: uploaded.bucket,
          request_attachment_path: uploaded.path,
          request_attachment_url: uploaded.url,
          request_attachment_name: requestAttachment.name
        }).eq('company_id', companyId).eq('requester_id', user.id).eq('target_employee_id', emp.id).eq('description', requestForm.comment);
      }
      toast.success(t('hr_actions.toasts.request_submitted'));
      setRequestForm({ request_type: 'warning_request', employee_id: '', comment: '' });
      setRequestAttachment(null);
      fetchAll();
    } catch (e2) {
      toast.error(e2?.message || t('hr_actions.toasts.submit_request_failed'));
    } finally {
      setSubmitting(false);
    }
  };

  const submitIssue = async (e) => {
    e.preventDefault();
    try {
      setSubmitting(true);
      if (!issueForm.employee_id || !issueForm.title.trim() || !issueForm.details.trim()) {
        throw new Error(t('hr_actions.validation.required_fields'));
      }
      const companyId = user?.profile?.company_id;
      const emp = employees.find((x) => x.id === issueForm.employee_id);
      if (!emp) throw new Error(t('hr_actions.validation.employee_not_found'));

      // HR cannot issue against admin users
      const targetProfile = emp.user_id ? profilesById[emp.user_id] : null;
      if (isHR && targetProfile?.role === 'admin') {
        throw new Error(t('hr_actions.validation.hr_cannot_issue_admin'));
      }

      const { error } = await supabase.from('hr_cases').insert([
        {
          company_id: companyId,
          requester_id: user.id,
          target_employee_id: emp.id,
          target_profile_id: emp.user_id || null,
          request_type: issueForm.issue_type,
          title: issueForm.title,
          description: issueForm.details,
          issue_mode: 'issued',
          signature_name: issueForm.signature_name || null,
          signature_title: issueForm.signature_title || null,
          effective_date: issueForm.effective_date || null,
          expiry_date: issueForm.expiry_date || null,
          status: 'open'
        }
      ]);
      if (error) throw error;
      if (issueAttachment) {
        const uploaded = await uploadToBucket(issueAttachment, 'issue-attachment');
        await supabase.from('hr_cases').update({
          issue_attachment_bucket: uploaded.bucket,
          issue_attachment_path: uploaded.path,
          issue_attachment_url: uploaded.url,
          issue_attachment_name: issueAttachment.name
        }).eq('company_id', companyId).eq('requester_id', user.id).eq('target_employee_id', emp.id).eq('description', issueForm.details);
      }

      toast.success(t('hr_actions.toasts.action_issued'));
      setIssueForm({
        issue_type: 'warning',
        title: '',
        employee_id: '',
        details: '',
        signature_name: '',
        signature_title: '',
        effective_date: new Date().toISOString().split('T')[0],
        expiry_date: ''
      });
      setIssueAttachment(null);
      fetchAll();
    } catch (e2) {
      toast.error(e2?.message || t('hr_actions.toasts.issue_failed'));
    } finally {
      setSubmitting(false);
    }
  };

  const addComment = async (hrCase) => {
    const text = (commentText[hrCase.id] || '').trim();
    if (!text) return;
    try {
      let uploaded = null;
      if (commentAttachment[hrCase.id]) {
        uploaded = await uploadToBucket(commentAttachment[hrCase.id], 'comment-attachment');
      }
      const { error } = await supabase.from('hr_case_comments').insert([
        {
          case_id: hrCase.id,
          company_id: hrCase.company_id,
          author_id: user.id,
          author_role: userRole,
          comment: text,
          attachment_bucket: uploaded?.bucket || null,
          attachment_path: uploaded?.path || null,
          attachment_url: uploaded?.url || null,
          attachment_name: commentAttachment[hrCase.id]?.name || null
        }
      ]);
      if (error) throw error;
      setCommentText((p) => ({ ...p, [hrCase.id]: '' }));
      setCommentAttachment((p) => ({ ...p, [hrCase.id]: null }));
      toast.success(t('hr_actions.toasts.comment_added'));
    } catch (e) {
      toast.error(e?.message || t('hr_actions.toasts.comment_failed'));
    }
  };

  const updateStatus = async (hrCase, status) => {
    try {
      const { error } = await supabase.from('hr_cases').update({ status }).eq('id', hrCase.id);
      if (error) throw error;
      fetchAll();
    } catch (e) {
      toast.error(e?.message || t('hr_actions.toasts.status_failed'));
    }
  };

  const uploadAttachment = async (hrCase, file, kind) => {
    try {
      const uploaded = await uploadToBucket(file, kind);
      const patch =
        kind === 'pdf'
          ? { pdf_bucket: uploaded.bucket, pdf_path: uploaded.path, pdf_url: uploaded.url }
          : { logo_bucket: uploaded.bucket, logo_path: uploaded.path, logo_url: uploaded.url };
      const { error } = await supabase.from('hr_cases').update(patch).eq('id', hrCase.id);
      if (error) throw error;
      fetchAll();
      toast.success(t('hr_actions.toasts.uploaded', { kind: kind.toUpperCase() }));
    } catch (e) {
      toast.error(e?.message || t('hr_actions.toasts.upload_failed', { kind }));
    }
  };

  const deleteCase = async (hrCase) => {
    if (!window.confirm(t('hr_actions.confirm.delete_record'))) return;
    try {
      const { error } = await supabase.from('hr_cases').delete().eq('id', hrCase.id);
      if (error) throw error;
      fetchAll();
    } catch (e) {
      toast.error(e?.message || t('hr_actions.toasts.delete_failed'));
    }
  };

  const downloadCasePdf = (c) => {
    const emp = employeeMap[c.target_employee_id];
    const logo = companyBranding?.logo_url || '';
    const primary = companyBranding?.primary_color || '#1f2937';
    const companyName = companyBranding?.company_name || 'Company';
    const hrSignatureUrl = companyBranding?.hr_signature_url || '';
    const companyStampUrl = companyBranding?.company_stamp_url || '';
    const typeLabel = (c.request_type || '').toLowerCase().includes('warning') || c.request_type === 'warning'
      ? t('hr_actions.pdf.warning_letter')
      : (c.title || t('hr_actions.pdf.hr_action_letter')).toUpperCase();
    const subject = c.title || t('hr_actions.pdf.official_notice');
    const createdDate = new Date(c.created_at);
    const win = window.open('', '_blank');
    if (!win) return;
    win.document.write(`<!doctype html><html><head><meta charset="utf-8"/><title>${c.title || 'HR Action'}</title>
      <style>
      body{font-family:Arial,sans-serif;padding:36px;color:#1b1b1b;line-height:1.65;background:#fff}
      .head{display:flex;align-items:center;justify-content:space-between}
      .logo{height:64px;object-fit:contain}
      .rule{border-bottom:1px solid #cfcfcf;margin:14px 0 20px 0}
      .letter-title{font-size:42px;font-weight:800;letter-spacing:.8px;color:#222;margin:4px 0 6px}
      .title-rule{width:310px;border-bottom:3px solid ${primary};margin-bottom:20px}
      .meta{font-size:24px;text-align:right;margin-bottom:18px}
      .line{margin:10px 0;font-size:22px}
      .subject{font-size:28px;font-weight:700;margin:24px 0;text-decoration:underline}
      .content{font-size:19px;white-space:pre-wrap}
      .signature-wrap{margin-top:36px}
      .signature-name{font-size:22px;margin-top:8px}
      .footer{margin-top:44px;border-top:1px solid #cfcfcf;padding-top:14px;display:flex;justify-content:space-between;font-size:18px}
      </style></head><body>
      <div class="head">
        ${logo ? `<img src="${logo}" class="logo"/>` : `<div style="font-size:26px;font-weight:700;color:${primary}">${companyName}</div>`}
      </div>
      <div class="rule"></div>
      <div class="letter-title">${typeLabel}</div>
      <div class="title-rule"></div>
      <div class="meta">Date: ${createdDate.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })}</div>
      <div class="line"><strong>${t('hr_actions.pdf.employee_name')}:</strong> ${emp?.full_name || ''}</div>
      <div class="line"><strong>${t('hr_actions.pdf.employee_id')}:</strong> ${emp?.employee_id || ''}</div>
      <div class="subject">${t('hr_actions.pdf.subject')}: ${subject}</div>
      <div class="content">Dear ${emp?.full_name || 'Employee'},\n\n${c.description || ''}\n\nPlease sign below to acknowledge receipt of this letter.</div>
      <div class="signature-wrap">
        <div class="line">${t('hr_actions.pdf.sincerely')}</div>
        <div class="signature-name">${c.signature_name || 'HR Manager'}</div>
        <div class="line">${c.signature_title || companyName}</div>
        ${hrSignatureUrl ? `<div style="margin-top:10px"><img src="${hrSignatureUrl}" style="height:70px;object-fit:contain"/></div>` : ''}
        ${companyStampUrl ? `<div style="margin-top:10px"><img src="${companyStampUrl}" style="height:90px;object-fit:contain"/></div>` : ''}
      </div>
      <div class="footer">
        <div>${t('hr_actions.pdf.employee_signature')}: ____________________</div>
        <div>${t('hr_actions.pdf.date')}: ______________</div>
      </div>
      </body></html>`);
    win.document.close();
    setTimeout(() => win.print(), 300);
  };

  const employeeMap = useMemo(() => {
    const m = {};
    employees.forEach((e) => (m[e.id] = e));
    return m;
  }, [employees]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-sand"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-navy flex items-center">
        <ClipboardList className="w-6 h-6 mr-2 text-sand" />
        {t('hr_actions.title')}
      </h1>

      {/* Manager request form */}
      {userRole === 'manager' && (
        <div className="card">
          <h2 className="text-lg font-semibold mb-4 flex items-center">
            <Send className="w-5 h-5 mr-2 text-sand" />
            {t('hr_actions.submit_request')}
          </h2>
          <form onSubmit={submitManagerRequest} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1">{t('hr_actions.request_type')}</label>
                <select
                  className="input-field"
                  value={requestForm.request_type}
                  onChange={(e) => setRequestForm({ ...requestForm, request_type: e.target.value })}
                >
                  <option value="warning_request">{t('hr_actions.types.warning_request')}</option>
                  <option value="termination_request">{t('hr_actions.types.termination_request')}</option>
                  <option value="memo_request">{t('hr_actions.types.memo_request')}</option>
                  <option value="other_request">{t('hr_actions.types.other')}</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">{t('hr_actions.employee')}</label>
                <select
                  className="input-field"
                  value={requestForm.employee_id}
                  onChange={(e) => setRequestForm({ ...requestForm, employee_id: e.target.value })}
                >
                  <option value="">{t('hr_actions.select_employee')}</option>
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.full_name} ({emp.employee_id})
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">{t('hr_actions.comment')}</label>
              <textarea
                className="input-field"
                rows="3"
                value={requestForm.comment}
                onChange={(e) => setRequestForm({ ...requestForm, comment: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">{t('hr_actions.attachment_optional')}</label>
              <input type="file" onChange={(e) => setRequestAttachment(e.target.files?.[0] || null)} />
            </div>
            <button className="btn-primary" disabled={submitting}>
              {t('hr_actions.submit_request_btn')}
            </button>
          </form>
        </div>
      )}

      {/* HR/Admin issue form */}
      {canIssue && (
        <div className="card">
          <h2 className="text-lg font-semibold mb-4 flex items-center">
            <Plus className="w-5 h-5 mr-2 text-sand" />
            {t('hr_actions.issue_title')}
          </h2>
          <form onSubmit={submitIssue} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1">{t('hr_actions.type')}</label>
                <select
                  className="input-field"
                  value={issueForm.issue_type}
                  onChange={(e) => setIssueForm({ ...issueForm, issue_type: e.target.value })}
                >
                  <option value="warning">{t('hr_actions.types.warning')}</option>
                  <option value="memo">{t('hr_actions.types.memo')}</option>
                  <option value="termination">{t('hr_actions.types.termination')}</option>
                  <option value="other">{t('hr_actions.types.other')}</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">{t('hr_actions.employee')}</label>
                <select
                  className="input-field"
                  value={issueForm.employee_id}
                  onChange={(e) => setIssueForm({ ...issueForm, employee_id: e.target.value })}
                >
                  <option value="">{t('hr_actions.select_employee')}</option>
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.full_name} ({emp.employee_id})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">{t('hr_actions.title_label')}</label>
                <input
                  className="input-field"
                  value={issueForm.title}
                  onChange={(e) => setIssueForm({ ...issueForm, title: e.target.value })}
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">{t('hr_actions.details')}</label>
              <textarea
                className="input-field"
                rows="3"
                value={issueForm.details}
                onChange={(e) => setIssueForm({ ...issueForm, details: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">{t('hr_actions.attachment_optional')}</label>
              <input type="file" onChange={(e) => setIssueAttachment(e.target.files?.[0] || null)} />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1">{t('hr_actions.signature_name')}</label>
                <input
                  className="input-field"
                  value={issueForm.signature_name}
                  onChange={(e) => setIssueForm({ ...issueForm, signature_name: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">{t('hr_actions.signature_title')}</label>
                <input
                  className="input-field"
                  value={issueForm.signature_title}
                  onChange={(e) => setIssueForm({ ...issueForm, signature_title: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">{t('hr_actions.effective_date')}</label>
                <input
                  type="date"
                  className="input-field"
                  value={issueForm.effective_date}
                  onChange={(e) => setIssueForm({ ...issueForm, effective_date: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">{t('hr_actions.expiry_date')}</label>
                <input
                  type="date"
                  className="input-field"
                  value={issueForm.expiry_date}
                  onChange={(e) => setIssueForm({ ...issueForm, expiry_date: e.target.value })}
                />
              </div>
            </div>
            <button className="btn-primary" disabled={submitting}>
              {t('hr_actions.issue_btn')}
            </button>
          </form>
        </div>
      )}

      {/* Cases list */}
      <div className="space-y-4">
        {cases.length === 0 ? (
          <div className="card text-gray-600">{t('hr_actions.empty')}</div>
        ) : (
          cases.map((c) => {
            const emp = employeeMap[c.target_employee_id];
            const statusColor =
              c.status === 'open'
                ? 'bg-blue-100 text-blue-800'
                : c.status === 'pending'
                ? 'bg-yellow-100 text-yellow-800'
                : 'bg-green-100 text-green-800';
            return (
              <div key={c.id} className="card">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className={`px-2 py-1 text-xs rounded-full ${statusColor}`}>{c.status}</span>
                      <span className="px-2 py-1 text-xs rounded-full bg-gray-100 text-gray-700">{c.issue_mode}</span>
                    </div>
                    <h3 className="text-lg font-semibold text-navy mt-2">{c.title || c.request_type}</h3>
                    <p className="text-sm text-gray-600 mt-1">{c.description}</p>
                    <div className="text-xs text-gray-500 mt-2">
                      Target: {emp?.full_name || 'Unknown'} {emp?.employee_id ? `(${emp.employee_id})` : ''}
                    </div>
                    <div className="text-xs text-gray-500">
                      Created: {new Date(c.created_at).toLocaleString()}
                    </div>
                    {c.request_attachment_url && (
                      <div className="text-xs mt-1">
                        <a href={c.request_attachment_url} target="_blank" rel="noreferrer" className="text-sand underline">
                          Request attachment
                        </a>
                      </div>
                    )}
                    {c.issue_attachment_url && (
                      <div className="text-xs mt-1">
                        <a href={c.issue_attachment_url} target="_blank" rel="noreferrer" className="text-sand underline">
                          Issued action attachment
                        </a>
                      </div>
                    )}
                    {c.effective_date && (
                      <div className="text-xs text-gray-500">
                        Effective: {c.effective_date} {c.expiry_date ? `• Expires: ${c.expiry_date}` : ''}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col gap-2 items-end">
                    {(isAdmin || isHR) && (
                      <>
                        <select
                          className="input-field"
                          value={c.status || 'open'}
                          onChange={(e) => updateStatus(c, e.target.value)}
                        >
                          <option value="open">{t('status_open')}</option>
                          <option value="pending">{t('status_pending')}</option>
                          <option value="closed">{t('status_closed')}</option>
                        </select>
                        <button className="text-red-600 text-sm" onClick={() => deleteCase(c)}>
                          {t('delete')}
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {(isAdmin || isHR) && (
                  <div className="mt-4 flex flex-wrap gap-3">
                    <label className="px-3 py-2 border rounded-lg cursor-pointer text-sm flex items-center gap-2">
                      <FileText className="w-4 h-4" />
                      Upload PDF
                      <input
                        type="file"
                        accept="application/pdf"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) uploadAttachment(c, f, 'pdf');
                        }}
                      />
                    </label>
                    {c.pdf_url && (
                      <a className="text-sm text-sand underline" href={c.pdf_url} target="_blank" rel="noreferrer">
                        {t('hr_actions.view_pdf')}
                      </a>
                    )}
                    <button className="px-3 py-2 border rounded-lg text-sm flex items-center gap-2" onClick={() => downloadCasePdf(c)}>
                      <Download className="w-4 h-4" />
                      {t('hr_actions.download_branded_pdf')}
                    </button>
                  </div>
                )}

                <div className="mt-4 border-t pt-4">
                  <div className="text-sm font-medium mb-2">{t('hr_actions.comments')}</div>
                  {(commentsByCase[c.id] || []).length > 0 && (
                    <div className="space-y-2 mb-2">
                      {commentsByCase[c.id].map((cm) => (
                        <div key={cm.id} className="text-sm bg-gray-50 rounded p-2">
                          <div className="text-xs text-gray-500 mb-1">
                            {cm.author_role} • {new Date(cm.created_at).toLocaleString()}
                          </div>
                          {cm.comment}
                          {cm.attachment_url && (
                            <div className="mt-1">
                              <a className="text-sand underline text-xs" href={cm.attachment_url} target="_blank" rel="noreferrer">
                                {cm.attachment_name || t('hr_actions.open_attachment')}
                              </a>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="flex gap-2">
                    <input
                      className="input-field"
                      placeholder={t('hr_actions.add_comment')}
                      value={commentText[c.id] || ''}
                      onChange={(e) => setCommentText((p) => ({ ...p, [c.id]: e.target.value }))}
                    />
                    <input type="file" className="max-w-[220px]" onChange={(e) => setCommentAttachment((p) => ({ ...p, [c.id]: e.target.files?.[0] || null }))} />
                    <button className="btn-primary" onClick={() => addComment(c)}>
                      {t('add')}
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

export default HRActions;

