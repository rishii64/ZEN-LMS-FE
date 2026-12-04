import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  CalendarClock,
  CheckCircle2,
  Clock,
  Download,
  FileCheck2,
  Megaphone,
  MessageSquare,
  Pin,
  Play,
  Plus,
  Save,
  Send,
  Shield,
  ShieldCheck,
  Star,
  Trash2,
  Upload,
  Users,
  XCircle
} from 'lucide-react';
import { api } from '../../api/client.js';
import { useAuthContext } from '../../hooks/useAuthContext.js';
import { useAppStore } from '../../stores/useAppStore.js';
import { DataTable } from '../../components/ui/DataTable.jsx';
import { KpiCard, LoadingSkeleton, Modal, StatusBadge, getInitials } from '../../components/ui/Primitives.jsx';
import { useI18n } from '../../utils/i18nTimezone.js';

export function CompliancePage() {
  const qc = useQueryClient();
  const addToast = useAppStore((s) => s.addToast);
  const { hasPermission } = useAuthContext();
  const { formatDate } = useI18n();
  const [policyForm, setPolicyForm] = useState({
    title: '',
    version: '1.0',
    content: '',
    isMandatory: true,
    renewalDays: '365'
  });
  const [evForm, setEvForm] = useState({ title: '', description: '', courseId: '', assetId: '', assetName: '' });
  const [evUploading, setEvUploading] = useState(false);
  const [expandedPolicyId, setExpandedPolicyId] = useState(null);

  const q = useQuery({ queryKey: ['compliance', 'overview'], queryFn: () => api.get('/compliance/overview') });
  const coursesQ = useQuery({
    queryKey: ['courses', 'comp-ref'],
    queryFn: () => api.get('/courses?limit=100'),
    enabled: hasPermission('courses', 'view')
  });

  const ackMut = useMutation({
    mutationFn: (id) => api.post(`/compliance/policies/${id}/acknowledge`, {}),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['compliance'] });
      addToast({ title: 'Policy acknowledged', message: 'Compliance record timestamped.', type: 'success' });
    },
    onError: (err) => addToast({ title: 'Acknowledge failed', message: err.message, type: 'error' })
  });

  const createMut = useMutation({
    mutationFn: (p) =>
      api.post('/compliance/policies', {
        ...p,
        renewalDays: p.renewalDays ? Number(p.renewalDays) : null
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['compliance'] });
      setPolicyForm({ title: '', version: '1.0', content: '', isMandatory: true, renewalDays: '365' });
      addToast({ title: 'Policy published', message: 'Assigned for workforce acknowledgement.', type: 'success' });
    },
    onError: (err) => addToast({ title: 'Publish failed', message: err.message, type: 'error' })
  });

  const delPolicyMut = useMutation({
    mutationFn: (id) => api.delete(`/compliance/policies/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['compliance'] });
      addToast({ title: 'Policy removed', type: 'info' });
    },
    onError: (err) => addToast({ title: 'Delete failed', message: err.message, type: 'error' })
  });

  const submitEvMut = useMutation({
    mutationFn: (p) =>
      api.post('/compliance/evidence', {
        title: p.title,
        description: p.description || undefined,
        courseId: p.courseId || null,
        assetId: p.assetId || null
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['compliance'] });
      setEvForm({ title: '', description: '', courseId: '', assetId: '', assetName: '' });
      addToast({ title: 'Evidence submitted', message: 'Queued for compliance verification.', type: 'success' });
    },
    onError: (err) => addToast({ title: 'Evidence failed', message: err.message, type: 'error' })
  });

  const reviewEvMut = useMutation({
    mutationFn: ({ id, status }) => api.patch(`/compliance/evidence/${id}/review`, { status }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['compliance'] });
      addToast({ title: 'Evidence updated', type: 'success' });
    },
    onError: (err) => addToast({ title: 'Review failed', message: err.message, type: 'error' })
  });

  const escalateMut = useMutation({
    mutationFn: () => api.post('/compliance/escalations/run', {}),
    onSuccess: (res) => {
      const d = res.data || {};
      addToast({
        title: 'Manager escalations sent',
        message: `Notified ${d.notificationsSent ?? 0} manager(s) covering ${d.overdueEnrollmentsCount ?? 0} overdue course(s) & ${d.unacknowledgedPoliciesCount ?? 0} policy gap(s).`,
        type: 'success'
      });
    },
    onError: (err) => addToast({ title: 'Escalation failed', message: err.message, type: 'error' })
  });

  const retentionMut = useMutation({
    mutationFn: () => api.post('/compliance/retention/run', {}),
    onSuccess: (res) => {
      const d = res.data || {};
      addToast({
        title: 'Retention rules enforced',
        message: `Cleaned ${d.notificationsDeleted ?? 0} notification(s) & ${d.learningEventsDeleted ?? 0} learning event(s).`,
        type: 'success'
      });
    },
    onError: (err) => addToast({ title: 'Retention failed', message: err.message, type: 'error' })
  });

  if (q.isLoading) return <LoadingSkeleton rows={5} />;
  const s = q.data?.summary || {};
  const canViewOrgCompliance = Boolean(q.data?.isComplianceAuditor || hasPermission('compliance', 'view'));
  const canCreatePolicy = hasPermission('compliance', 'create') || hasPermission('compliance', 'manage');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Compliance, Policies, Evidence & Escalations</h1>
          <p className="text-sm text-slate-500">Mandatory training tracking, policy acknowledgements & renewals, manager escalations, and evidence verification.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {hasPermission('compliance', 'approve') && (
            <button type="button" disabled={escalateMut.isPending} className="btn-primary" onClick={() => escalateMut.mutate()}>
              <AlertTriangle className="w-4 h-4" /> {escalateMut.isPending ? 'Escalating...' : 'Run Manager Escalations'}
            </button>
          )}
          {hasPermission('compliance', 'manage') && (
            <button type="button" disabled={retentionMut.isPending} className="btn-secondary" onClick={() => retentionMut.mutate()}>
              <Clock className="w-4 h-4" /> Enforce Retention
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard title="Mandatory Assignments" value={s.total_mandatory ?? 0} subtitle={`${s.compliance_rate_percent ?? 100}% compliant`} icon={ShieldCheck} />
        <KpiCard title="Completed Mandatory" value={s.completed_mandatory ?? 0} icon={FileCheck2} />
        <KpiCard title="Overdue Mandatory" value={s.overdue_mandatory ?? 0} icon={Shield} />
        <KpiCard
          title="Expiring Certs & Evidence"
          value={(s.expiring_certs_count ?? 0) + (s.pending_evidence ?? 0)}
          subtitle={`${s.expiring_certs_count ?? 0} cert(s) · ${s.pending_evidence ?? 0} pending evidence`}
          icon={AlertTriangle}
        />
      </div>

      {/* Department Compliance & Overdue Escalations (Admins / Auditors) */}
      {canViewOrgCompliance && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="card p-5 space-y-3">
            <h3 className="text-sm font-bold">Department Mandatory Compliance</h3>
            {(q.data?.departmentCompliance || []).length === 0 ? (
              <p className="text-xs text-slate-500">No mandatory enrollments recorded yet.</p>
            ) : (
              <div className="space-y-2.5 text-xs">
                {(q.data?.departmentCompliance || []).map((d) => (
                  <div key={d.department} className="space-y-1">
                    <div className="flex justify-between font-semibold">
                      <span>{d.department}</span>
                      <span>
                        {d.completed}/{d.total} ({d.compliance_rate}%)
                        {d.overdue > 0 && <span className="text-rose-600 ml-1.5">· {d.overdue} overdue</span>}
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div className="h-full bg-emerald-500" style={{ width: `${d.compliance_rate}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="card p-5 space-y-3">
            <h3 className="text-sm font-bold">Overdue Mandatory & Escalation Queue</h3>
            {(q.data?.overdueMandatoryList || []).length === 0 ? (
              <p className="text-xs text-emerald-600 font-medium">All mandatory training assignments are on schedule.</p>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto pr-1 text-xs">
                {(q.data?.overdueMandatoryList || []).map((item) => (
                  <div key={item.enrollment_id} className="p-2.5 rounded-xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 flex justify-between gap-2">
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-white">{item.learner_name} — {item.course_title}</p>
                      <p className="text-[11px] text-slate-500">
                        {item.department_name || 'No Dept'} · Manager: {item.manager_name || 'Admin Fallback'}
                      </p>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-700 dark:bg-rose-900/60 dark:text-rose-200 font-semibold h-fit shrink-0">
                      {item.days_overdue}d overdue
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Expiring / Expired Certificates Alert */}
      {(q.data?.expiringOrExpiredCertificates || []).length > 0 && (
        <div className="card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold">Expiring & Expired Certificates (Next 30 Days)</h3>
            <Link to="/certificates" className="text-xs font-semibold text-brand hover:underline">Manage Renewals</Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
            {(q.data?.expiringOrExpiredCertificates || []).map((c) => (
              <div key={c.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2">
                <div>
                  <p className="font-semibold">{c.recipient_name} — {c.course_title}</p>
                  <p className="text-slate-500 font-mono text-[11px]">{c.certificate_number} · Expires {formatDate(c.expires_at)}</p>
                </div>
                <StatusBadge status={c.is_expired ? 'expired' : 'past_due'} />
              </div>
            ))}
          </div>
        </div>
      )}

      {canCreatePolicy && (
        <form onSubmit={(e) => { e.preventDefault(); createMut.mutate(policyForm); }} className="card p-5 space-y-3">
          <h3 className="text-sm font-semibold">Publish Compliance Policy</h3>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1">Policy Title <span className="text-rose-500">*</span></label>
              <input className="input-field" required placeholder="e.g. Information Security Acceptable Use" value={policyForm.title} onChange={(e) => setPolicyForm({ ...policyForm, title: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Version <span className="text-rose-500">*</span></label>
              <input className="input-field" required placeholder="e.g. 1.0" value={policyForm.version} onChange={(e) => setPolicyForm({ ...policyForm, version: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Renewal Cycle (Days)</label>
              <input type="number" min={1} className="input-field" placeholder="365" value={policyForm.renewalDays} onChange={(e) => setPolicyForm({ ...policyForm, renewalDays: e.target.value })} />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Policy Content <span className="text-rose-500">*</span></label>
            <textarea className="input-field" rows={3} required placeholder="Full policy text requiring employee acknowledgement..." value={policyForm.content} onChange={(e) => setPolicyForm({ ...policyForm, content: e.target.value })} />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input type="checkbox" checked={policyForm.isMandatory} onChange={(e) => setPolicyForm({ ...policyForm, isMandatory: e.target.checked })} />
              Mandatory workforce acknowledgement
            </label>
            <button type="submit" disabled={createMut.isPending} className="btn-primary">Publish Policy</button>
          </div>
        </form>
      )}

      <div className="space-y-3">
        {(q.data?.policies || []).map((p) => {
          const isExpanded = expandedPolicyId === p.id;
          const hasBreakdown = canViewOrgCompliance && (p.acknowledged_members || p.pending_members);
          return (
            <div key={p.id} className="card p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="max-w-2xl space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-bold">{p.title} (v{p.version})</h3>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                        p.is_mandatory
                          ? 'bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800'
                          : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {p.is_mandatory ? 'Mandatory' : 'Optional'}
                    </span>
                    <span className="text-xs text-slate-500">
                      {p.ack_count ?? 0}/{p.total_active_members ?? 0} active members acknowledged
                    </span>
                    {p.renewal_days && (
                      <span className="text-[11px] text-slate-400">· Renew every {p.renewal_days}d</span>
                    )}
                    {hasBreakdown && (
                      <button
                        type="button"
                        onClick={() => setExpandedPolicyId(isExpanded ? null : p.id)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand hover:underline ml-1"
                      >
                        <Users className="w-3 h-3" />
                        {isExpanded ? 'Hide recipients' : 'View recipients'}
                      </button>
                    )}
                  </div>
                  <p className="text-sm text-slate-600 dark:text-slate-300">{p.content}</p>
                  {p.my_expires_at && (
                    <p className={`text-[11px] ${p.my_ack_expired ? 'text-rose-600 font-semibold' : 'text-slate-500'}`}>
                      {p.my_ack_expired ? `Acknowledgement expired on ${formatDate(p.my_expires_at)} — re-acknowledgement required.` : `Valid until ${formatDate(p.my_expires_at)}`}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {p.acknowledged_by_me ? (
                    <StatusBadge status="completed" />
                  ) : (
                    <button type="button" disabled={ackMut.isPending} className="btn-primary" onClick={() => ackMut.mutate(p.id)}>
                      {p.my_ack_expired ? 'Re-Acknowledge Policy' : 'Acknowledge Policy'}
                    </button>
                  )}
                  {hasPermission('compliance', 'manage') && (
                    <button type="button" className="btn-secondary p-2 text-rose-600" onClick={() => delPolicyMut.mutate(p.id)} title="Delete policy">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {isExpanded && hasBreakdown && (
                <div className="pt-3 border-t border-slate-200 dark:border-slate-700 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div>
                    <p className="font-semibold text-amber-700 dark:text-amber-300 mb-1.5">
                      Pending Acknowledgement ({p.pending_members?.length || 0})
                    </p>
                    {(p.pending_members || []).length === 0 ? (
                      <p className="text-slate-500">All active organization members have acknowledged.</p>
                    ) : (
                      <ul className="space-y-1 max-h-40 overflow-y-auto pr-1">
                        {(p.pending_members || []).map((m) => (
                          <li key={m.membership_id} className="flex items-center justify-between gap-2 py-1 border-b border-slate-100 dark:border-slate-800 last:border-0">
                            <span className="truncate">
                              <span className="font-medium text-slate-800 dark:text-slate-100">{m.name}</span>
                              {m.email ? <span className="text-slate-400"> ({m.email})</span> : null}
                            </span>
                            <span className="text-[11px] text-slate-400 shrink-0">
                              {m.expired_ack ? 'Expired' : m.department_name || 'Pending'}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <div>
                    <p className="font-semibold text-emerald-700 dark:text-emerald-300 mb-1.5">
                      Acknowledged ({p.acknowledged_members?.length || 0})
                    </p>
                    {(p.acknowledged_members || []).length === 0 ? (
                      <p className="text-slate-500">No acknowledgements recorded yet.</p>
                    ) : (
                      <ul className="space-y-1 max-h-40 overflow-y-auto pr-1">
                        {(p.acknowledged_members || []).map((m) => (
                          <li key={m.membership_id} className="flex items-center justify-between gap-2 py-1 border-b border-slate-100 dark:border-slate-800 last:border-0">
                            <span className="truncate">
                              <span className="font-medium text-slate-800 dark:text-slate-100">{m.name}</span>
                              {m.email ? <span className="text-slate-400"> ({m.email})</span> : null}
                            </span>
                            <span className="text-[11px] text-slate-400 shrink-0">
                              {formatDate(m.acknowledged_at)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Compliance Evidence Submission & Review */}
      <div className="card p-5 space-y-4">
        <h3 className="text-sm font-bold">Compliance Evidence Records</h3>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitEvMut.mutate(evForm);
          }}
          className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end p-3.5 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700"
        >
          <div>
            <label className="block text-xs font-semibold mb-1">Evidence Title <span className="text-rose-500">*</span></label>
            <input className="input-field" required placeholder="e.g. External HIPAA Certificate" value={evForm.title} onChange={(e) => setEvForm({ ...evForm, title: e.target.value })} />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Related Course (Optional)</label>
            <select className="input-field" value={evForm.courseId} onChange={(e) => setEvForm({ ...evForm, courseId: e.target.value })}>
              <option value="">General Compliance</option>
              {(coursesQ.data?.data || []).map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <label className="btn-secondary text-xs cursor-pointer flex-1 justify-center py-2">
              <Upload className="w-3.5 h-3.5" /> {evUploading ? 'Uploading...' : evForm.assetName || 'Attach File'}
              <input
                type="file"
                className="hidden"
                disabled={evUploading}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  setEvUploading(true);
                  try {
                    const fd = new FormData();
                    fd.append('file', file);
                    const res = await api.post('/storage/upload', fd);
                    setEvForm((prev) => ({ ...prev, assetId: res.data.id, assetName: res.data.fileName || file.name }));
                  } catch (err) {
                    addToast({ title: 'Upload failed', message: err.message, type: 'error' });
                  } finally {
                    setEvUploading(false);
                    e.target.value = '';
                  }
                }}
              />
            </label>
            <button type="submit" disabled={submitEvMut.isPending} className="btn-primary text-xs py-2 px-4">Submit</button>
          </div>
          <div className="sm:col-span-3">
            <input className="input-field text-xs" placeholder="Description / verification notes..." value={evForm.description} onChange={(e) => setEvForm({ ...evForm, description: e.target.value })} />
          </div>
        </form>

        <DataTable
          data={q.data?.evidenceRecords || []}
          searchPlaceholder="Search evidence records..."
          columns={[
            { key: 'title', label: 'Evidence Title' },
            { key: 'submitter_name', label: 'Submitted By' },
            { key: 'course_title', label: 'Course', render: (r) => r.course_title || 'General' },
            {
              key: 'asset_name',
              label: 'Attachment',
              render: (r) =>
                r.asset_short_url ? (
                  <a href={r.asset_short_url} target="_blank" rel="noreferrer" className="text-xs text-brand hover:underline">
                    {r.asset_name || 'View File'}
                  </a>
                ) : (
                  <span className="text-xs text-slate-400">—</span>
                )
            },
            { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status === 'verified' ? 'valid' : r.status === 'rejected' ? 'failed' : 'in_review'} /> },
            {
              key: 'actions',
              label: 'Review',
              sortable: false,
              render: (r) =>
                hasPermission('compliance', 'approve') && r.status === 'submitted' ? (
                  <div className="flex gap-1.5">
                    <button type="button" className="btn-secondary px-2 py-1 text-xs text-emerald-600" onClick={() => reviewEvMut.mutate({ id: r.id, status: 'verified' })}>
                      <CheckCircle2 className="w-3.5 h-3.5" /> Verify
                    </button>
                    <button type="button" className="btn-secondary px-2 py-1 text-xs text-rose-600" onClick={() => reviewEvMut.mutate({ id: r.id, status: 'rejected' })}>
                      <XCircle className="w-3.5 h-3.5" /> Reject
                    </button>
                  </div>
                ) : (
                  <span className="text-xs text-slate-400">{r.verifier_name ? `By ${r.verifier_name}` : '—'}</span>
                )
            }
          ]}
        />
      </div>
    </div>
  );
}

const REPORT_DEFAULT_COLUMNS = {
  enrollments: ['learner_name', 'email', 'department', 'course', 'status', 'is_mandatory', 'completion_percent', 'assessment_passed', 'due_date', 'last_activity_at'],
  completions: ['learner_name', 'email', 'department', 'course', 'status', 'completion_percent', 'assessment_passed', 'completed_at'],
  assessments: ['learner_name', 'email', 'course', 'assessment', 'attempt_number', 'status', 'score_earned', 'percentage', 'passed', 'submitted_at'],
  certificates: ['certificate_number', 'recipient_name', 'course_title', 'status', 'issued_at', 'expires_at'],
  attendance: ['session', 'course', 'session_type', 'learner_name', 'email', 'status', 'check_in_at'],
  engagement: ['course', 'status', 'learning_events', 'learning_hours', 'completions', 'live_sessions', 'discussions', 'surveys']
};

export function ReportsPage() {
  const qc = useQueryClient();
  const addToast = useAppStore((s) => s.addToast);
  const { hasPermission } = useAuthContext();
  const { formatDateTime } = useI18n();

  const [reportType, setReportType] = useState('enrollments');
  const [filters, setFilters] = useState({ dateFrom: '', dateTo: '', departmentId: '', courseId: '', status: '', isMandatory: false });
  const [selectedCols, setSelectedCols] = useState(REPORT_DEFAULT_COLUMNS.enrollments);

  const [saveOpen, setSaveOpen] = useState(false);
  const [saveName, setSaveName] = useState('');

  const [scheduleTarget, setScheduleTarget] = useState(null);
  const [scheduleForm, setScheduleForm] = useState({ frequency: 'weekly', exportFormat: 'csv', recipients: '' });

  const [auditFilters, setAuditFilters] = useState({ q: '', action: '', resourceType: '', from: '', to: '' });

  useEffect(() => {
    setSelectedCols(REPORT_DEFAULT_COLUMNS[reportType] || []);
  }, [reportType]);

  const buildQs = () => {
    const p = new URLSearchParams();
    p.set('type', reportType);
    if (filters.dateFrom) p.set('dateFrom', filters.dateFrom);
    if (filters.dateTo) p.set('dateTo', filters.dateTo);
    if (filters.departmentId) p.set('departmentId', filters.departmentId);
    if (filters.courseId) p.set('courseId', filters.courseId);
    if (filters.status) p.set('status', filters.status);
    if (filters.isMandatory) p.set('isMandatory', 'true');
    if (selectedCols.length) p.set('columns', selectedCols.join(','));
    return p.toString();
  };

  const q = useQuery({
    queryKey: ['reports', 'run', reportType, filters, selectedCols],
    queryFn: () => api.get(`/reports/run?${buildQs()}`)
  });

  const engagementQ = useQuery({
    queryKey: ['reports', 'engagement'],
    queryFn: () => api.get('/reports/engagement')
  });

  const coursesQ = useQuery({ queryKey: ['courses', 'rep-ref'], queryFn: () => api.get('/courses?limit=100') });
  const deptsQ = useQuery({
    queryKey: ['departments', 'rep-ref'],
    queryFn: () => api.get('/departments'),
    enabled: hasPermission('departments', 'view')
  });

  const savedQ = useQuery({ queryKey: ['reports', 'saved'], queryFn: () => api.get('/reports/saved') });
  const schedulesQ = useQuery({ queryKey: ['reports', 'schedules'], queryFn: () => api.get('/reports/schedules') });

  const auditQ = useQuery({
    queryKey: ['audit-logs', auditFilters],
    queryFn: () => {
      const p = new URLSearchParams();
      if (auditFilters.q) p.set('q', auditFilters.q);
      if (auditFilters.action) p.set('action', auditFilters.action);
      if (auditFilters.resourceType) p.set('resourceType', auditFilters.resourceType);
      if (auditFilters.from) p.set('from', auditFilters.from);
      if (auditFilters.to) p.set('to', auditFilters.to);
      return api.get(`/audit-logs?${p.toString()}`);
    },
    enabled: hasPermission('audit_logs', 'view')
  });

  const saveReportMut = useMutation({
    mutationFn: (name) =>
      api.post('/reports/saved', {
        name,
        reportType,
        definition: { ...filters, columns: selectedCols }
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['reports', 'saved'] });
      setSaveOpen(false);
      setSaveName('');
      addToast({ title: 'Report saved', message: 'Available in Saved Reports for one-click run & scheduling.', type: 'success' });
    },
    onError: (err) => addToast({ title: 'Save failed', message: err.message, type: 'error' })
  });

  const deleteSavedMut = useMutation({
    mutationFn: (id) => api.delete(`/reports/saved/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['reports', 'saved'] });
      qc.invalidateQueries({ queryKey: ['reports', 'schedules'] });
      addToast({ title: 'Saved report removed', type: 'info' });
    }
  });

  const createScheduleMut = useMutation({
    mutationFn: (p) => api.post('/reports/schedules', p),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['reports', 'schedules'] });
      setScheduleTarget(null);
      setScheduleForm({ frequency: 'weekly', exportFormat: 'csv', recipients: '' });
      addToast({ title: 'Schedule created', message: 'Recurring email delivery configured.', type: 'success' });
    },
    onError: (err) => addToast({ title: 'Schedule failed', message: err.message, type: 'error' })
  });

  const toggleScheduleMut = useMutation({
    mutationFn: ({ id, isActive }) => api.patch(`/reports/schedules/${id}`, { isActive }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['reports', 'schedules'] })
  });

  const runScheduleNowMut = useMutation({
    mutationFn: (id) => api.post(`/reports/schedules/${id}/run-now`, {}),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['reports', 'schedules'] });
      addToast({
        title: 'Report delivered',
        message: `Sent ${res.data?.rowCount ?? 0} row(s) to ${res.data?.recipientsCount ?? 0} recipient(s).`,
        type: 'success'
      });
    },
    onError: (err) => addToast({ title: 'Delivery failed', message: err.message, type: 'error' })
  });

  const delScheduleMut = useMutation({
    mutationFn: (id) => api.delete(`/reports/schedules/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['reports', 'schedules'] })
  });

  const exportFile = async (format) => {
    try {
      const res = await api.download(`/reports/export?${buildQs()}&format=${format}`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${reportType}-report.${format}`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      addToast({ title: 'Export failed', message: err.message, type: 'error' });
    }
  };

  const exportAudit = async (format) => {
    try {
      const p = new URLSearchParams();
      if (auditFilters.q) p.set('q', auditFilters.q);
      if (auditFilters.action) p.set('action', auditFilters.action);
      if (auditFilters.resourceType) p.set('resourceType', auditFilters.resourceType);
      if (auditFilters.from) p.set('from', auditFilters.from);
      if (auditFilters.to) p.set('to', auditFilters.to);
      p.set('format', format);
      const res = await api.download(`/audit-logs/export?${p.toString()}`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `audit-logs.${format}`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      addToast({ title: 'Audit export failed', message: err.message, type: 'error' });
    }
  };

  const rows = q.data?.data || [];
  const availableCols = REPORT_DEFAULT_COLUMNS[reportType] || [];
  const cols = rows.length
    ? Object.keys(rows[0]).map((k) => ({ key: k, label: k.replace(/_/g, ' ') }))
    : [{ key: 'empty', label: 'Report' }];
  const es = engagementQ.data?.data || {};
  const canAuthorReports = hasPermission('reports', 'create') || hasPermission('reports', 'export') || hasPermission('reports', 'manage');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Report Builder, Engagement Analytics & Audit Logs</h1>
          <p className="text-sm text-slate-500">Filter datasets, select columns, save reports, schedule email delivery, and export CSV/Excel/PDF.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canAuthorReports && (
            <button type="button" className="btn-secondary" onClick={() => setSaveOpen(true)}>
              <Save className="w-4 h-4" /> Save Report
            </button>
          )}
          {hasPermission('reports', 'export') && (
            <>
              <button type="button" className="btn-secondary" onClick={() => exportFile('csv')}><Download className="w-4 h-4" /> CSV</button>
              <button type="button" className="btn-secondary" onClick={() => exportFile('xlsx')}><Download className="w-4 h-4" /> Excel</button>
              <button type="button" className="btn-primary" onClick={() => exportFile('pdf')}><Download className="w-4 h-4" /> PDF</button>
            </>
          )}
        </div>
      </div>

      {/* Report Builder & Server-Side Filters */}
      <div className="card p-5 space-y-3">
        <h3 className="text-sm font-bold">Report Builder & Filters</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div>
            <label className="block text-[11px] font-semibold mb-1">Dataset</label>
            <select className="input-field text-xs" value={reportType} onChange={(e) => setReportType(e.target.value)}>
              <option value="enrollments">Enrollments & Progress</option>
              <option value="completions">Course Completions</option>
              <option value="assessments">Assessment Grades</option>
              <option value="certificates">Certificates Issued</option>
              <option value="attendance">Session Attendance</option>
              <option value="engagement">Engagement By Course</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold mb-1">Course Filter</label>
            <select className="input-field text-xs" value={filters.courseId} onChange={(e) => setFilters({ ...filters, courseId: e.target.value })}>
              <option value="">All Courses</option>
              {(coursesQ.data?.data || []).map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold mb-1">Department Filter</label>
            <select className="input-field text-xs" value={filters.departmentId} onChange={(e) => setFilters({ ...filters, departmentId: e.target.value })}>
              <option value="">All Departments</option>
              {(deptsQ.data?.data || []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold mb-1">Status Filter</label>
            <input className="input-field text-xs" placeholder="e.g. active, graded, valid" value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })} />
          </div>
          <div>
            <label className="block text-[11px] font-semibold mb-1">From Date</label>
            <input type="date" className="input-field text-xs" value={filters.dateFrom} onChange={(e) => setFilters({ ...filters, dateFrom: e.target.value })} />
          </div>
          <div>
            <label className="block text-[11px] font-semibold mb-1">To Date</label>
            <input type="date" className="input-field text-xs" value={filters.dateTo} onChange={(e) => setFilters({ ...filters, dateTo: e.target.value })} />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-slate-500 mr-1">Columns:</span>
            {availableCols.map((colKey) => {
              const active = selectedCols.includes(colKey);
              return (
                <button
                  key={colKey}
                  type="button"
                  onClick={() => {
                    if (active && selectedCols.length > 1) {
                      setSelectedCols(selectedCols.filter((c) => c !== colKey));
                    } else if (!active) {
                      setSelectedCols([...selectedCols, colKey]);
                    }
                  }}
                  className={`px-2 py-0.5 rounded-full text-[11px] border transition ${
                    active ? 'bg-brand text-white border-brand' : 'bg-white dark:bg-slate-900 text-slate-500 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {colKey.replace(/_/g, ' ')}
                </button>
              );
            })}
          </div>
          {(reportType === 'enrollments' || reportType === 'completions') && (
            <label className="flex items-center gap-1.5 text-xs font-medium cursor-pointer">
              <input type="checkbox" checked={filters.isMandatory} onChange={(e) => setFilters({ ...filters, isMandatory: e.target.checked })} />
              Mandatory Only
            </label>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          title="Learning Hours"
          value={es.total_learning_hours ?? 0}
          subtitle={`${es.learning_events_count ?? 0} events · ${es.active_learners_30d ?? 0} active (30d)`}
          icon={Clock}
        />
        <KpiCard
          title="Session Attendance"
          value={`${es.attendance_rate_percent ?? 0}%`}
          subtitle={`${es.sessions_count ?? 0} sessions · ${es.attendance_records_count ?? 0} records`}
          icon={Users}
        />
        <KpiCard
          title="Discussions & Announcements"
          value={(es.forum_threads_count ?? 0) + (es.forum_replies_count ?? 0)}
          subtitle={`${es.forum_threads_count ?? 0} threads · ${es.forum_replies_count ?? 0} replies · ${es.announcements_count ?? 0} notices`}
          icon={MessageSquare}
        />
        <KpiCard
          title="Survey Feedback"
          value={es.average_survey_rating ? `${es.average_survey_rating} / 5` : '—'}
          subtitle={`${es.survey_responses_count ?? 0} responses across ${es.surveys_count ?? 0} surveys`}
          icon={BarChart3}
        />
      </div>

      <DataTable data={rows} columns={cols} searchPlaceholder="Quick search preview rows..." />

      {/* Saved Reports & Scheduled Delivery */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card p-5 space-y-3">
          <h3 className="text-sm font-bold">Saved Reports</h3>
          {(savedQ.data?.data || []).length === 0 ? (
            <p className="text-xs text-slate-500">No saved reports yet. Configure filters/columns above and click Save Report.</p>
          ) : (
            <div className="space-y-2 text-xs">
              {(savedQ.data?.data || []).map((sr) => (
                <div key={sr.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold text-sm">{sr.name}</p>
                    <p className="text-slate-500 capitalize">{sr.report_type} · {(sr.definition?.columns || []).length || 'All'} cols</p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      className="btn-secondary px-2 py-1 text-xs"
                      onClick={() => {
                        setReportType(sr.report_type);
                        const d = sr.definition || {};
                        setFilters({
                          dateFrom: d.dateFrom || '',
                          dateTo: d.dateTo || '',
                          departmentId: d.departmentId || '',
                          courseId: d.courseId || '',
                          status: d.status || '',
                          isMandatory: Boolean(d.isMandatory)
                        });
                        if (Array.isArray(d.columns) && d.columns.length) setSelectedCols(d.columns);
                        addToast({ title: 'Loaded saved report', message: sr.name, type: 'info' });
                      }}
                    >
                      <Play className="w-3 h-3" /> Load
                    </button>
                    {canAuthorReports && (
                      <button
                        type="button"
                        className="btn-secondary px-2 py-1 text-xs"
                        onClick={() => setScheduleTarget(sr)}
                      >
                        <CalendarClock className="w-3 h-3" /> Schedule
                      </button>
                    )}
                    {canAuthorReports && (
                      <button type="button" className="btn-secondary p-1 text-rose-600" onClick={() => deleteSavedMut.mutate(sr.id)}>
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card p-5 space-y-3">
          <h3 className="text-sm font-bold">Scheduled Email Deliveries</h3>
          {(schedulesQ.data?.data || []).length === 0 ? (
            <p className="text-xs text-slate-500">No scheduled deliveries configured yet. Click Schedule on a saved report.</p>
          ) : (
            <div className="space-y-2 text-xs">
              {(schedulesQ.data?.data || []).map((sch) => (
                <div key={sch.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm">{sch.report_name}</span>
                      <StatusBadge status={sch.is_active ? 'active' : 'draft'} />
                    </div>
                    <p className="text-slate-500">
                      {String(sch.export_format).toUpperCase()} · Cron <code>{sch.cron_expression}</code> · {(sch.recipients || []).join(', ')}
                    </p>
                    {sch.last_run_at && <p className="text-[11px] text-slate-400">Last sent: {formatDateTime(sch.last_run_at)}</p>}
                  </div>
                  {canAuthorReports && (
                    <div className="flex flex-wrap gap-1.5">
                      <button type="button" className="btn-secondary px-2 py-1 text-xs" onClick={() => runScheduleNowMut.mutate(sch.id)}>
                        <Send className="w-3 h-3" /> Send Now
                      </button>
                      <button type="button" className="btn-secondary px-2 py-1 text-xs" onClick={() => toggleScheduleMut.mutate({ id: sch.id, isActive: !sch.is_active })}>
                        {sch.is_active ? 'Pause' : 'Resume'}
                      </button>
                      <button type="button" className="btn-secondary p-1 text-rose-600" onClick={() => delScheduleMut.mutate(sch.id)}>
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {hasPermission('audit_logs', 'view') && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold">Organization Audit History</h3>
            {hasPermission('audit_logs', 'export') && (
              <div className="flex gap-2">
                <button type="button" className="btn-secondary text-xs py-1 px-2.5" onClick={() => exportAudit('csv')}>
                  <Download className="w-3.5 h-3.5" /> Export Audit CSV
                </button>
                <button type="button" className="btn-secondary text-xs py-1 px-2.5" onClick={() => exportAudit('json')}>
                  <Download className="w-3.5 h-3.5" /> JSON
                </button>
              </div>
            )}
          </div>
          <div className="card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            <input className="input-field text-xs" placeholder="Keyword (action/resource/email)" value={auditFilters.q} onChange={(e) => setAuditFilters({ ...auditFilters, q: e.target.value })} />
            <input className="input-field text-xs" placeholder="Action (e.g. compliance)" value={auditFilters.action} onChange={(e) => setAuditFilters({ ...auditFilters, action: e.target.value })} />
            <input className="input-field text-xs" placeholder="Resource (e.g. policy)" value={auditFilters.resourceType} onChange={(e) => setAuditFilters({ ...auditFilters, resourceType: e.target.value })} />
            <input type="date" className="input-field text-xs" value={auditFilters.from} onChange={(e) => setAuditFilters({ ...auditFilters, from: e.target.value })} />
            <input type="date" className="input-field text-xs" value={auditFilters.to} onChange={(e) => setAuditFilters({ ...auditFilters, to: e.target.value })} />
          </div>
          <DataTable
            data={auditQ.data?.data || []}
            searchPlaceholder="Filter loaded audit rows..."
            columns={[
              { key: 'created_at', label: 'Timestamp', render: (r) => formatDateTime(r.created_at) },
              { key: 'action', label: 'Action' },
              { key: 'resource_type', label: 'Resource' },
              { key: 'actor_email', label: 'Actor' },
              { key: 'ip_address', label: 'IP Address', render: (r) => r.ip_address || '—' }
            ]}
          />
        </div>
      )}

      {/* Save Report Modal */}
      <Modal open={saveOpen} onClose={() => setSaveOpen(false)} title="Save Report Configuration">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveReportMut.mutate(saveName);
          }}
          className="space-y-3.5"
        >
          <div>
            <label className="block text-xs font-semibold mb-1">Report Name <span className="text-rose-500">*</span></label>
            <input className="input-field" required placeholder="e.g. Weekly Mandatory Compliance Summary" value={saveName} onChange={(e) => setSaveName(e.target.value)} />
          </div>
          <p className="text-xs text-slate-500">
            Saves dataset (<strong>{reportType}</strong>), active filters, and <strong>{selectedCols.length}</strong> selected column(s).
          </p>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setSaveOpen(false)}>Cancel</button>
            <button type="submit" disabled={saveReportMut.isPending} className="btn-primary">Save Report</button>
          </div>
        </form>
      </Modal>

      {/* Schedule Delivery Modal */}
      <Modal open={Boolean(scheduleTarget)} onClose={() => setScheduleTarget(null)} title={`Schedule Delivery — ${scheduleTarget?.name || ''}`}>
        {scheduleTarget && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const recipients = scheduleForm.recipients
                .split(',')
                .map((x) => x.trim())
                .filter(Boolean);
              createScheduleMut.mutate({
                savedReportId: scheduleTarget.id,
                frequency: scheduleForm.frequency,
                exportFormat: scheduleForm.exportFormat,
                recipients
              });
            }}
            className="space-y-3.5"
          >
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Cadence</label>
                <select className="input-field" value={scheduleForm.frequency} onChange={(e) => setScheduleForm({ ...scheduleForm, frequency: e.target.value })}>
                  <option value="daily">Daily (08:00 UTC)</option>
                  <option value="weekly">Weekly (Monday)</option>
                  <option value="monthly">Monthly (1st)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Attachment Format</label>
                <select className="input-field" value={scheduleForm.exportFormat} onChange={(e) => setScheduleForm({ ...scheduleForm, exportFormat: e.target.value })}>
                  <option value="csv">CSV</option>
                  <option value="xlsx">Excel (XLSX)</option>
                  <option value="pdf">PDF</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Recipient Email(s) <span className="text-rose-500">*</span></label>
              <input
                className="input-field"
                required
                placeholder="compliance@acme.com, hr@acme.com"
                value={scheduleForm.recipients}
                onChange={(e) => setScheduleForm({ ...scheduleForm, recipients: e.target.value })}
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-secondary" onClick={() => setScheduleTarget(null)}>Cancel</button>
              <button type="submit" disabled={createScheduleMut.isPending} className="btn-primary">Create Schedule</button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}

export function EngagementPage() {
  const qc = useQueryClient();
  const addToast = useAppStore((s) => s.addToast);
  const { hasPermission, isTenantAdmin, isInstructor } = useAuthContext();
  const { formatDateTime } = useI18n();
  const canModerate = Boolean(isTenantAdmin || isInstructor || hasPermission('courses', 'edit'));

  const [tab, setTab] = useState('discussions');
  const [courseFilter, setCourseFilter] = useState('');
  const [threadCourseId, setThreadCourseId] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [expandedThreadId, setExpandedThreadId] = useState(null);
  const [replyDraft, setReplyDraft] = useState('');

  const [annForm, setAnnForm] = useState({
    title: '',
    body: '',
    courseId: '',
    severity: 'info',
    isPinned: false,
    expiresAt: ''
  });

  const [surveyForm, setSurveyForm] = useState({
    title: '',
    courseId: '',
    questions: [{ id: 'q1', prompt: 'How helpful was this training?', type: 'text' }]
  });
  const [activeSurvey, setActiveSurvey] = useState(null);
  const [surveyRating, setSurveyRating] = useState(5);
  const [surveyAnswers, setSurveyAnswers] = useState({});
  const [resultsSurveyId, setResultsSurveyId] = useState(null);

  const coursesQ = useQuery({ queryKey: ['courses', 'engagement'], queryFn: () => api.get('/courses?limit=100') });
  const forumsQ = useQuery({
    queryKey: ['engagement', 'forums', courseFilter],
    queryFn: () => api.get(`/engagement/forums${courseFilter ? `?courseId=${courseFilter}` : ''}`)
  });
  const postsQ = useQuery({
    queryKey: ['engagement', 'forum-posts', expandedThreadId],
    queryFn: () => api.get(`/engagement/forums/${expandedThreadId}/posts`),
    enabled: Boolean(expandedThreadId)
  });
  const annQ = useQuery({
    queryKey: ['engagement', 'announcements'],
    queryFn: () => api.get('/engagement/announcements')
  });
  const surveysQ = useQuery({
    queryKey: ['engagement', 'surveys'],
    queryFn: () => api.get('/engagement/surveys')
  });
  const surveyResultsQ = useQuery({
    queryKey: ['engagement', 'survey-results', resultsSurveyId],
    queryFn: () => api.get(`/engagement/surveys/${resultsSurveyId}/results`),
    enabled: Boolean(resultsSurveyId && canModerate)
  });

  const postMut = useMutation({
    mutationFn: (p) => api.post('/engagement/forums', p),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['engagement', 'forums'] });
      setTitle('');
      setBody('');
      setThreadCourseId('');
      addToast({ title: 'Discussion posted', message: 'Visible to your organization.', type: 'success' });
    }
  });

  const replyMut = useMutation({
    mutationFn: ({ threadId, text }) => api.post(`/engagement/forums/${threadId}/posts`, { body: text }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['engagement', 'forum-posts', expandedThreadId] });
      qc.invalidateQueries({ queryKey: ['engagement', 'forums'] });
      setReplyDraft('');
      addToast({ title: 'Reply posted', type: 'success' });
    }
  });

  const pinMut = useMutation({
    mutationFn: (threadId) => api.patch(`/engagement/forums/${threadId}/pin`, {}),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['engagement', 'forums'] })
  });

  const delThreadMut = useMutation({
    mutationFn: (threadId) => api.delete(`/engagement/forums/${threadId}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['engagement', 'forums'] });
      setExpandedThreadId(null);
      addToast({ title: 'Thread removed', type: 'info' });
    }
  });

  const createAnnMut = useMutation({
    mutationFn: (p) =>
      api.post('/engagement/announcements', {
        ...p,
        courseId: p.courseId || null,
        expiresAt: p.expiresAt ? new Date(p.expiresAt).toISOString() : null
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['engagement', 'announcements'] });
      qc.invalidateQueries({ queryKey: ['notifications'] });
      setAnnForm({ title: '', body: '', courseId: '', severity: 'info', isPinned: false, expiresAt: '' });
      addToast({ title: 'Announcement published', message: 'In-app & email notifications dispatched.', type: 'success' });
    },
    onError: (err) => addToast({ title: 'Announcement failed', message: err.message, type: 'error' })
  });

  const delAnnMut = useMutation({
    mutationFn: (id) => api.delete(`/engagement/announcements/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['engagement', 'announcements'] });
      addToast({ title: 'Announcement deleted', type: 'info' });
    }
  });

  const createSurveyMut = useMutation({
    mutationFn: (p) =>
      api.post('/engagement/surveys', {
        title: p.title,
        courseId: p.courseId || null,
        questions: p.questions.filter((q) => q.prompt.trim())
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['engagement', 'surveys'] });
      setSurveyForm({ title: '', courseId: '', questions: [{ id: 'q1', prompt: 'How helpful was this training?', type: 'text' }] });
      addToast({ title: 'Survey created', type: 'success' });
    },
    onError: (err) => addToast({ title: 'Survey error', message: err.message, type: 'error' })
  });

  const respondSurveyMut = useMutation({
    mutationFn: ({ id, rating, answers }) => api.post(`/engagement/surveys/${id}/respond`, { rating, answers }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['engagement', 'surveys'] });
      qc.invalidateQueries({ queryKey: ['reports', 'engagement'] });
      setActiveSurvey(null);
      setSurveyAnswers({});
      addToast({ title: 'Feedback submitted', message: 'Thank you for your response.', type: 'success' });
    },
    onError: (err) => addToast({ title: 'Submit failed', message: err.message, type: 'error' })
  });

  const delSurveyMut = useMutation({
    mutationFn: (id) => api.delete(`/engagement/surveys/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['engagement', 'surveys'] });
      addToast({ title: 'Survey deleted', type: 'info' });
    }
  });

  const dispatchRemindersMut = useMutation({
    mutationFn: () => api.post('/engagement/reminders/dispatch', {}),
    onSuccess: (res) => {
      const d = res.data || {};
      addToast({
        title: 'Reminders sent',
        message: `${d.totalSent ?? 0} reminder(s) delivered via in-app & email.`,
        type: 'success'
      });
    },
    onError: (err) => addToast({ title: 'Dispatch failed', message: err.message, type: 'error' })
  });

  if (forumsQ.isLoading) return <LoadingSkeleton rows={4} />;

  const courses = coursesQ.data?.data || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Engagement, Announcements, Discussions & Surveys</h1>
          <p className="text-sm text-slate-500">Course discussions with replies, tenant announcements with email alerts, reminders, and feedback surveys.</p>
        </div>
        {canModerate && (
          <button
            type="button"
            disabled={dispatchRemindersMut.isPending}
            className="btn-secondary"
            onClick={() => dispatchRemindersMut.mutate()}
          >
            <Bell className="w-4 h-4" /> {dispatchRemindersMut.isPending ? 'Sending...' : 'Run Reminders'}
          </button>
        )}
      </div>

      <div className="inline-flex flex-wrap rounded-xl border border-slate-200 dark:border-slate-700 p-1 bg-white dark:bg-slate-900">
        {[
          { key: 'discussions', label: 'Discussions' },
          { key: 'announcements', label: `Announcements (${(annQ.data?.data || []).length})` },
          { key: 'surveys', label: `Surveys & Feedback (${(surveysQ.data?.data || []).length})` }
        ].map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
              tab === item.key ? 'bg-brand text-white' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'discussions' && (
        <div className="space-y-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              postMut.mutate({ title, body, courseId: threadCourseId || null });
            }}
            className="card p-5 space-y-3"
          >
            <h3 className="text-sm font-semibold flex items-center gap-2"><MessageSquare className="w-4 h-4 text-brand" /> Start a Discussion</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">Topic Title <span className="text-rose-500">*</span></label>
                <input className="input-field" required placeholder="e.g. Best practices for phishing drills" value={title} onChange={(e) => setTitle(e.target.value)} />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Course (Optional)</label>
                <select className="input-field" value={threadCourseId} onChange={(e) => setThreadCourseId(e.target.value)}>
                  <option value="">General Organization</option>
                  {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Message <span className="text-rose-500">*</span></label>
              <textarea className="input-field" rows={3} required placeholder="Share a question or insight..." value={body} onChange={(e) => setBody(e.target.value)} />
            </div>
            <button type="submit" disabled={postMut.isPending} className="btn-primary">Post Thread</button>
          </form>

          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold">Discussion Threads</h3>
            <select className="input-field py-1.5 text-xs w-56" value={courseFilter} onChange={(e) => setCourseFilter(e.target.value)}>
              <option value="">All Courses & Topics</option>
              {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
            </select>
          </div>

          <div className="space-y-3">
            {(forumsQ.data?.data || []).map((th) => {
              const isExpanded = expandedThreadId === th.id;
              return (
                <div key={th.id} className="card p-5 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        {th.is_pinned && <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 font-semibold">Pinned</span>}
                        <span className="font-medium text-slate-700 dark:text-slate-200">{th.author_name}</span>
                        {th.course_title && <span className="px-1.5 py-0.5 rounded bg-brand-soft text-brand">{th.course_title}</span>}
                        <span>{formatDateTime(th.created_at)}</span>
                      </div>
                      <h3 className="font-bold mt-1">{th.title}</h3>
                      <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">{th.body}</p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        className="btn-secondary px-2.5 py-1 text-xs"
                        onClick={() => setExpandedThreadId(isExpanded ? null : th.id)}
                      >
                        <MessageSquare className="w-3.5 h-3.5" /> {isExpanded ? 'Hide' : `Replies (${th.reply_count || 0})`}
                      </button>
                      {canModerate && (
                        <>
                          <button type="button" className="btn-secondary p-1.5 text-xs" onClick={() => pinMut.mutate(th.id)} title={th.is_pinned ? 'Unpin' : 'Pin'}>
                            <Pin className="w-3.5 h-3.5" />
                          </button>
                          <button type="button" className="btn-secondary p-1.5 text-xs text-rose-600" onClick={() => delThreadMut.mutate(th.id)} title="Delete thread">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
                      <div className="space-y-2">
                        {(postsQ.data?.data || []).length === 0 ? (
                          <p className="text-xs text-slate-400">No replies yet. Be the first to reply.</p>
                        ) : (
                          (postsQ.data?.data || []).map((post) => (
                            <div key={post.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 text-xs space-y-1">
                              <div className="flex justify-between text-slate-500">
                                <span className="font-semibold text-slate-700 dark:text-slate-200">{post.author_name}</span>
                                <span>{formatDateTime(post.created_at)}</span>
                              </div>
                              <p className="text-slate-700 dark:text-slate-200">{post.body}</p>
                            </div>
                          ))
                        )}
                      </div>
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (replyDraft.trim()) replyMut.mutate({ threadId: th.id, text: replyDraft.trim() });
                        }}
                        className="flex gap-2"
                      >
                        <input
                          className="input-field flex-1 text-xs"
                          required
                          placeholder="Write a reply..."
                          value={replyDraft}
                          onChange={(e) => setReplyDraft(e.target.value)}
                        />
                        <button type="submit" disabled={replyMut.isPending} className="btn-primary text-xs px-3">
                          <Send className="w-3.5 h-3.5" /> Reply
                        </button>
                      </form>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'announcements' && (
        <div className="space-y-5">
          {canModerate && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                createAnnMut.mutate(annForm);
              }}
              className="card p-5 space-y-3"
            >
              <h3 className="text-sm font-semibold flex items-center gap-2"><Megaphone className="w-4 h-4 text-brand" /> Publish Organization / Course Announcement</h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold mb-1">Announcement Title <span className="text-rose-500">*</span></label>
                  <input className="input-field" required placeholder="e.g. Live Q&A Schedule Updated" value={annForm.title} onChange={(e) => setAnnForm({ ...annForm, title: e.target.value })} />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Audience Course</label>
                  <select className="input-field" value={annForm.courseId} onChange={(e) => setAnnForm({ ...annForm, courseId: e.target.value })}>
                    <option value="">All Organization Members</option>
                    {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Severity</label>
                  <select className="input-field" value={annForm.severity} onChange={(e) => setAnnForm({ ...annForm, severity: e.target.value })}>
                    <option value="info">Info</option>
                    <option value="important">Important</option>
                    <option value="warning">Warning</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Expires At (Optional)</label>
                  <input type="datetime-local" className="input-field" value={annForm.expiresAt} onChange={(e) => setAnnForm({ ...annForm, expiresAt: e.target.value })} />
                </div>
                <label className="flex items-center gap-2 text-xs font-medium cursor-pointer pt-5">
                  <input type="checkbox" checked={annForm.isPinned} onChange={(e) => setAnnForm({ ...annForm, isPinned: e.target.checked })} />
                  Pin to top
                </label>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Announcement Body <span className="text-rose-500">*</span></label>
                <textarea className="input-field" rows={3} required placeholder="Write announcement details (also sent via in-app & email notifications)..." value={annForm.body} onChange={(e) => setAnnForm({ ...annForm, body: e.target.value })} />
              </div>
              <button type="submit" disabled={createAnnMut.isPending} className="btn-primary">Publish Announcement</button>
            </form>
          )}

          <div className="space-y-3">
            {(annQ.data?.data || []).length === 0 ? (
              <div className="card p-6 text-center text-sm text-slate-500">No announcements published yet.</div>
            ) : (
              (annQ.data?.data || []).map((a) => (
                <div key={a.id} className="card p-5 flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1 max-w-3xl">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <StatusBadge status={a.severity === 'warning' ? 'past_due' : a.severity === 'important' ? 'in_review' : 'active'} />
                      {a.is_pinned && <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 text-[10px] font-semibold">Pinned</span>}
                      {a.course_title && <span className="px-1.5 py-0.5 rounded bg-brand-soft text-brand text-[10px] font-semibold">{a.course_title}</span>}
                      <span className="text-slate-500">{a.author_name} · {formatDateTime(a.created_at)}</span>
                    </div>
                    <h3 className="font-bold text-base">{a.title}</h3>
                    <p className="text-sm text-slate-600 dark:text-slate-300">{a.body}</p>
                  </div>
                  {canModerate && (
                    <button type="button" className="btn-secondary p-1.5 text-xs text-rose-600" onClick={() => delAnnMut.mutate(a.id)} title="Delete announcement">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'surveys' && (
        <div className="space-y-5">
          {canModerate && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                createSurveyMut.mutate(surveyForm);
              }}
              className="card p-5 space-y-3"
            >
              <h3 className="text-sm font-semibold flex items-center gap-2"><Star className="w-4 h-4 text-brand" /> Create Feedback Survey</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Survey Title <span className="text-rose-500">*</span></label>
                  <input className="input-field" required placeholder="e.g. Post-Course Training Feedback" value={surveyForm.title} onChange={(e) => setSurveyForm({ ...surveyForm, title: e.target.value })} />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Linked Course (Optional)</label>
                  <select className="input-field" value={surveyForm.courseId} onChange={(e) => setSurveyForm({ ...surveyForm, courseId: e.target.value })}>
                    <option value="">Organization-wide Feedback</option>
                    {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
                  </select>
                </div>
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold">Survey Questions</span>
                  <button
                    type="button"
                    className="btn-secondary text-xs py-1 px-2"
                    onClick={() =>
                      setSurveyForm({
                        ...surveyForm,
                        questions: [...surveyForm.questions, { id: `q${surveyForm.questions.length + 1}`, prompt: '', type: 'text' }]
                      })
                    }
                  >
                    <Plus className="w-3 h-3" /> Add Question
                  </button>
                </div>
                {surveyForm.questions.map((qItem, idx) => (
                  <div key={qItem.id} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                    <input
                      className="input-field sm:col-span-3 text-xs"
                      required
                      placeholder={`Question ${idx + 1} prompt...`}
                      value={qItem.prompt}
                      onChange={(e) => {
                        const next = [...surveyForm.questions];
                        next[idx] = { ...next[idx], prompt: e.target.value };
                        setSurveyForm({ ...surveyForm, questions: next });
                      }}
                    />
                    <select
                      className="input-field text-xs"
                      value={qItem.type}
                      onChange={(e) => {
                        const next = [...surveyForm.questions];
                        next[idx] = { ...next[idx], type: e.target.value };
                        setSurveyForm({ ...surveyForm, questions: next });
                      }}
                    >
                      <option value="text">Text Feedback</option>
                      <option value="rating">1–5 Scale</option>
                    </select>
                  </div>
                ))}
              </div>
              <button type="submit" disabled={createSurveyMut.isPending} className="btn-primary">Create Survey</button>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(surveysQ.data?.data || []).map((sv) => (
              <div key={sv.id} className="card p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-bold text-sm">{sv.title}</h3>
                    <p className="text-xs text-slate-500">
                      {sv.course_title || 'General Feedback'} · {(sv.questions || []).length} question(s)
                      {canModerate && ` · ${sv.response_count ?? 0} response(s)`}
                      {canModerate && sv.average_rating ? ` · Avg ${sv.average_rating}/5` : ''}
                    </p>
                  </div>
                  {sv.my_response && <StatusBadge status="completed" />}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="btn-primary text-xs px-3 py-1.5"
                    onClick={() => {
                      setActiveSurvey(sv);
                      setSurveyRating(sv.my_response?.rating || 5);
                      setSurveyAnswers(sv.my_response?.answers || {});
                    }}
                  >
                    {sv.my_response ? 'Update Feedback' : 'Submit Feedback'}
                  </button>
                  {canModerate && (
                    <>
                      <button type="button" className="btn-secondary text-xs px-3 py-1.5" onClick={() => setResultsSurveyId(sv.id)}>
                        View Results
                      </button>
                      <button type="button" className="btn-secondary p-1.5 text-xs text-rose-600" onClick={() => delSurveyMut.mutate(sv.id)}>
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Submit Survey Feedback Modal */}
      <Modal open={Boolean(activeSurvey)} onClose={() => setActiveSurvey(null)} title={activeSurvey?.title || 'Submit Feedback'}>
        {activeSurvey && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              respondSurveyMut.mutate({ id: activeSurvey.id, rating: surveyRating, answers: surveyAnswers });
            }}
            className="space-y-4"
          >
            <div>
              <label className="block text-xs font-semibold mb-1.5">Overall Rating (1–5)</label>
              <div className="flex gap-2">
                {[1, 2, 3, 4, 5].map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => setSurveyRating(num)}
                    className={`w-9 h-9 rounded-lg border text-xs font-bold transition ${
                      surveyRating === num ? 'bg-brand text-white border-brand' : 'border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {num}
                  </button>
                ))}
              </div>
            </div>
            {(activeSurvey.questions || []).map((qItem) => (
              <div key={qItem.id}>
                <label className="block text-xs font-semibold mb-1">{qItem.prompt}</label>
                {qItem.type === 'rating' ? (
                  <select
                    className="input-field"
                    value={surveyAnswers[qItem.id] || '5'}
                    onChange={(e) => setSurveyAnswers({ ...surveyAnswers, [qItem.id]: e.target.value })}
                  >
                    {[5, 4, 3, 2, 1].map((v) => <option key={v} value={String(v)}>{v} / 5</option>)}
                  </select>
                ) : (
                  <textarea
                    className="input-field"
                    rows={2}
                    placeholder="Your feedback..."
                    value={surveyAnswers[qItem.id] || ''}
                    onChange={(e) => setSurveyAnswers({ ...surveyAnswers, [qItem.id]: e.target.value })}
                  />
                )}
              </div>
            ))}
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-secondary" onClick={() => setActiveSurvey(null)}>Cancel</button>
              <button type="submit" disabled={respondSurveyMut.isPending} className="btn-primary">Submit Feedback</button>
            </div>
          </form>
        )}
      </Modal>

      {/* Survey Results Modal */}
      <Modal open={Boolean(resultsSurveyId)} onClose={() => setResultsSurveyId(null)} title="Survey Responses & Analytics" maxWidth="max-w-2xl">
        {surveyResultsQ.isLoading ? (
          <LoadingSkeleton rows={3} />
        ) : (
          <div className="space-y-4 max-h-[75vh] overflow-y-auto pr-1">
            <div className="flex flex-wrap gap-4 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 text-xs">
              <span>Responses: <strong>{surveyResultsQ.data?.data?.total_responses ?? 0}</strong></span>
              <span>Average Rating: <strong>{surveyResultsQ.data?.data?.average_rating ?? '—'} / 5</strong></span>
            </div>
            <div className="space-y-2">
              {(surveyResultsQ.data?.data?.responses || []).map((r) => (
                <div key={r.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs space-y-1">
                  <div className="flex justify-between text-slate-500">
                    <span className="font-semibold text-slate-800 dark:text-slate-100">{r.respondent_name} ({r.respondent_email})</span>
                    <span>Rating: <strong>{r.rating ?? '—'}/5</strong> · {formatDateTime(r.submitted_at)}</span>
                  </div>
                  <div className="space-y-0.5 text-slate-600 dark:text-slate-300">
                    {Object.entries(r.answers || {}).map(([k, v]) => (
                      <p key={k}><span className="font-mono text-[11px] text-slate-400">{k}:</span> {String(v)}</p>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

export function ProfileSecurityPage() {
  const qc = useQueryClient();
  const addToast = useAppStore((s) => s.addToast);
  const { user, activeOrg, activeMembership, memberships, roles } = useAuthContext();
  const [mfaSetup, setMfaSetup] = useState(null);
  const [totpCode, setTotpCode] = useState('');

  const sessionsQ = useQuery({ queryKey: ['auth', 'sessions'], queryFn: () => api.get('/auth/sessions') });

  const setupMfa = async () => {
    const res = await api.post('/auth/mfa/setup', {});
    setMfaSetup(res);
  };

  const enableMfa = async (e) => {
    e.preventDefault();
    try {
      await api.post('/auth/mfa/verify', { code: totpCode });
      setMfaSetup(null);
      setTotpCode('');
      qc.invalidateQueries({ queryKey: ['auth', 'me'] });
      addToast({ title: 'MFA enabled', message: 'Two-factor authentication is now active.', type: 'success' });
    } catch (err) {
      addToast({ title: 'Invalid code', message: err.message, type: 'error' });
    }
  };

  const revokeMut = useMutation({
    mutationFn: (id) => api.delete(`/auth/sessions/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['auth', 'sessions'] });
      addToast({ title: 'Session revoked', message: 'Device signed out.', type: 'info' });
    }
  });
  const { formatDateTime } = useI18n();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">User Profile & Security</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">Account details, organization memberships, MFA, and active login sessions.</p>
      </div>

      {/* User Identity & Details Card */}
      <div className="card p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-4 min-w-0">
            <div
              className="w-14 h-14 rounded-2xl text-white font-bold text-base flex items-center justify-center shrink-0 shadow-md px-1"
              style={{ backgroundColor: 'var(--brand-primary, #2563eb)' }}
            >
              {getInitials(user?.fullName, 'U')}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white truncate">{user?.fullName}</h2>
                {user?.isPlatformAdmin && (
                  <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full border badge-brand-secondary">
                    Platform Super Admin
                  </span>
                )}
                {activeMembership?.is_org_admin && (
                  <span
                    className="px-2 py-0.5 text-[11px] font-semibold rounded-full border"
                    style={{
                      color: 'var(--brand-secondary, #0f172a)',
                      backgroundColor: 'color-mix(in srgb, var(--brand-secondary, #0f172a) 12%, transparent)',
                      borderColor: 'color-mix(in srgb, var(--brand-secondary, #0f172a) 28%, transparent)'
                    }}
                  >
                    Tenant Admin
                  </span>
                )}
                {(roles || []).filter((r) => r.slug !== 'tenant_admin').map((r) => (
                  <span
                    key={r.id || r.slug}
                    className="px-2 py-0.5 text-[11px] font-medium rounded-full border"
                    style={{
                      color: 'var(--brand-secondary, #0f172a)',
                      backgroundColor: 'color-mix(in srgb, var(--brand-secondary, #0f172a) 10%, transparent)',
                      borderColor: 'color-mix(in srgb, var(--brand-secondary, #0f172a) 22%, transparent)'
                    }}
                  >
                    {r.name}
                  </span>
                ))}
              </div>
              <p className="text-sm text-slate-500 dark:text-slate-400 truncate mt-0.5">{user?.email || user?.phone}</p>
            </div>
          </div>

          {!user?.mfaEnabled && (
            <button className="btn-primary shrink-0" onClick={setupMfa}>Configure TOTP MFA</button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-800">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Email</p>
            <p className="font-medium text-slate-900 dark:text-white mt-1 break-all">{user?.email || '—'}</p>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-800">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Phone</p>
            <p className="font-medium text-slate-900 dark:text-white mt-1">{user?.phone || '—'}</p>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-800">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Active Workspace</p>
            <p className="font-medium text-slate-900 dark:text-white mt-1 truncate">
              {activeOrg ? activeOrg.name : user?.isPlatformAdmin ? 'Platform Control' : 'None'}
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-800">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Security Status</p>
            <p className="font-medium text-slate-900 dark:text-white mt-1">
              MFA: <span className={user?.mfaEnabled ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}>{user?.mfaEnabled ? 'Enabled' : 'Disabled'}</span>
            </p>
          </div>
        </div>

        {(memberships || []).length > 0 && (
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">Organization Memberships</p>
            <div className="flex flex-wrap gap-2">
              {memberships.map((m) => (
                <div key={m.organization_id} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs flex items-center gap-2">
                  <span className="font-semibold text-slate-900 dark:text-white">{m.organization_name}</span>
                  {m.is_org_admin && <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 text-[10px] font-semibold">Admin</span>}
                  {m.jobTitle && <span className="text-slate-500">· {m.jobTitle}</span>}
                </div>
              ))}
            </div>
          </div>
        )}

        {mfaSetup && (
          <form onSubmit={enableMfa} className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 space-y-3">
            <p className="text-xs">Add this secret key to your authenticator app: <code className="font-mono font-bold">{mfaSetup.secret}</code></p>
            <div className="flex flex-wrap gap-2 max-w-xs">
              <input className="input-field" required maxLength={6} placeholder="6-digit code" value={totpCode} onChange={(e) => setTotpCode(e.target.value)} />
              <button className="btn-primary">Verify</button>
            </div>
          </form>
        )}
      </div>

      <DataTable
        data={sessionsQ.data?.data || []}
        searchPlaceholder="Search sessions..."
        columns={[
          { key: 'ip_address', label: 'IP Address' },
          { key: 'user_agent', label: 'Device / Client', render: (r) => <span className="text-xs truncate max-w-xs block">{r.user_agent || 'API Client'}</span> },
          { key: 'last_active_at', label: 'Last Active', render: (r) => formatDateTime(r.last_active_at) },
          { key: 'revoked_at', label: 'State', render: (r) => <StatusBadge status={r.revoked_at ? 'cancelled' : 'active'} /> },
          {
            key: 'actions',
            label: 'Action',
            sortable: false,
            render: (r) => !r.revoked_at && (
              <button className="btn-secondary px-2.5 py-1 text-xs text-rose-600" onClick={() => revokeMut.mutate(r.id)}>Revoke</button>
            )
          }
        ]}
      />
    </div>
  );
}
