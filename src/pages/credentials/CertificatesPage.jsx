import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Award, Ban, Download, ExternalLink, FileCog, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { api } from '../../api/client.js';
import { useAuthContext } from '../../hooks/useAuthContext.js';
import { useAppStore } from '../../stores/useAppStore.js';
import { DataTable } from '../../components/ui/DataTable.jsx';
import { Modal, StatusBadge, LoadingSkeleton } from '../../components/ui/Primitives.jsx';
import { useI18n } from '../../utils/i18nTimezone.js';

function stripRoleSuffix(name) {
  const cleaned = String(name || '').replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
  return cleaned || String(name || '').trim() || 'Learner';
}

export function CertificatesPage() {
  const qc = useQueryClient();
  const addToast = useAppStore((s) => s.addToast);
  const { hasPermission } = useAuthContext();
  const { formatDate } = useI18n();

  const canIssueOrRenew = hasPermission('certificates', 'create') || hasPermission('certificates', 'manage');
  const canRevoke = hasPermission('certificates', 'delete') || hasPermission('certificates', 'manage');

  const [statusFilter, setStatusFilter] = useState('all');
  const [openIssue, setOpenIssue] = useState(false);
  const [issueForm, setIssueForm] = useState({
    membershipId: '',
    courseId: '',
    templateId: '',
    validityDays: ''
  });

  const [renewTarget, setRenewTarget] = useState(null);
  const [renewForm, setRenewForm] = useState({ validityDays: '365', expiresAt: '', notes: '' });

  const [revokeTarget, setRevokeTarget] = useState(null);
  const [revokeReason, setRevokeReason] = useState('');

  const [openTemplates, setOpenTemplates] = useState(false);
  const [confirmDeleteTplId, setConfirmDeleteTplId] = useState(null);
  const [tplForm, setTplForm] = useState({
    name: '',
    titleText: 'Certificate of Completion',
    subtitleText: 'This certifies that',
    bodyTemplate: 'has successfully completed {{course_title}} on {{issued_date}}.',
    signatureName: '',
    signatureTitle: '',
    accentColor: '#2563eb',
    validityDays: '',
    isDefault: false
  });

  const certsQ = useQuery({ queryKey: ['certificates'], queryFn: () => api.get('/certificates') });
  const templatesQ = useQuery({
    queryKey: ['certificate-templates'],
    queryFn: () => api.get('/certificates/templates'),
    enabled: canIssueOrRenew
  });
  const usersQ = useQuery({
    queryKey: ['org', 'users'],
    queryFn: () => api.get('/users'),
    enabled: canIssueOrRenew && hasPermission('users', 'view')
  });
  const coursesQ = useQuery({
    queryKey: ['courses'],
    queryFn: () => api.get('/courses?limit=100'),
    enabled: canIssueOrRenew
  });

  const issueMut = useMutation({
    mutationFn: (p) =>
      api.post('/certificates/issue', {
        membershipId: p.membershipId,
        courseId: p.courseId,
        templateId: p.templateId || null,
        validityDays: p.validityDays ? Number(p.validityDays) : null
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['certificates'] });
      setOpenIssue(false);
      setIssueForm({ membershipId: '', courseId: '', templateId: '', validityDays: '' });
      addToast({ title: 'Certificate issued', message: 'PDF and QR verification ready.', type: 'success' });
    },
    onError: (err) => addToast({ title: 'Issue failed', message: err.message, type: 'error' })
  });

  const renewMut = useMutation({
    mutationFn: ({ id, ...payload }) => api.post(`/certificates/${id}/renew`, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['certificates'] });
      qc.invalidateQueries({ queryKey: ['compliance'] });
      setRenewTarget(null);
      setRenewForm({ validityDays: '365', expiresAt: '', notes: '' });
      addToast({ title: 'Certificate renewed', message: 'Credential expiration extended.', type: 'success' });
    },
    onError: (err) => addToast({ title: 'Renewal failed', message: err.message, type: 'error' })
  });

  const revokeMut = useMutation({
    mutationFn: ({ id, reason }) => api.post(`/certificates/${id}/revoke`, { reason }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['certificates'] });
      qc.invalidateQueries({ queryKey: ['compliance'] });
      setRevokeTarget(null);
      setRevokeReason('');
      addToast({ title: 'Certificate revoked', message: 'Verification status updated to revoked.', type: 'info' });
    },
    onError: (err) => addToast({ title: 'Revoke failed', message: err.message, type: 'error' })
  });

  const createTplMut = useMutation({
    mutationFn: (p) =>
      api.post('/certificates/templates', {
        ...p,
        validityDays: p.validityDays ? Number(p.validityDays) : null
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['certificate-templates'] });
      setTplForm({
        name: '',
        titleText: 'Certificate of Completion',
        subtitleText: 'This certifies that',
        bodyTemplate: 'has successfully completed {{course_title}} on {{issued_date}}.',
        signatureName: '',
        signatureTitle: '',
        accentColor: '#2563eb',
        validityDays: '',
        isDefault: false
      });
      addToast({ title: 'Template created', type: 'success' });
    },
    onError: (err) => addToast({ title: 'Template error', message: err.message, type: 'error' })
  });

  const setDefaultTplMut = useMutation({
    mutationFn: (templateId) => api.patch(`/certificates/templates/${templateId}`, { isDefault: true }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['certificate-templates'] });
      addToast({ title: 'Default template updated', type: 'success' });
    },
    onError: (err) => addToast({ title: 'Update failed', message: err.message, type: 'error' })
  });

  const deleteTplMut = useMutation({
    mutationFn: (templateId) => api.delete(`/certificates/templates/${templateId}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['certificate-templates'] });
      qc.invalidateQueries({ queryKey: ['certificates'] });
      setConfirmDeleteTplId(null);
      addToast({ title: 'Template removed', type: 'info' });
    },
    onError: (err) => addToast({ title: 'Remove failed', message: err.message, type: 'error' })
  });

  const downloadPdf = async (cert) => {
    try {
      const res = await api.download(`/certificates/${cert.id}/pdf`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${cert.certificate_number}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      addToast({ title: 'Download failed', message: err.message, type: 'error' });
    }
  };

  if (certsQ.isLoading) return <LoadingSkeleton rows={5} />;

  const allCerts = certsQ.data?.data || [];
  const filteredCerts =
    statusFilter === 'all'
      ? allCerts
      : allCerts.filter((c) => {
          const st = c.effective_status || (c.revoked_at ? 'revoked' : c.is_expired ? 'expired' : 'valid');
          return st === statusFilter;
        });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Certificates & Digital Credentials</h1>
          <p className="text-sm text-slate-500">Issue, verify, renew, and revoke verifiable PDF credentials with QR codes.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canIssueOrRenew && (
            <>
              <button type="button" className="btn-secondary" onClick={() => setOpenTemplates(true)}>
                <FileCog className="w-4 h-4" /> Templates
              </button>
              <button type="button" className="btn-primary" onClick={() => setOpenIssue(true)}>
                <Plus className="w-4 h-4" /> Issue Certificate
              </button>
            </>
          )}
        </div>
      </div>

      <div className="inline-flex flex-wrap rounded-xl border border-slate-200 dark:border-slate-700 p-1 bg-white dark:bg-slate-900">
        {['all', 'valid', 'expired', 'revoked'].map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`px-3 py-1 rounded-lg text-xs font-semibold capitalize transition ${
              statusFilter === st ? 'bg-brand text-white' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {st}
          </button>
        ))}
      </div>

      <DataTable
        data={filteredCerts}
        searchPlaceholder="Search certificates..."
        columns={[
          { key: 'certificate_number', label: 'Certificate ID', render: (r) => <span className="font-mono text-xs font-semibold">{r.certificate_number}</span> },
          { key: 'recipient_name', label: 'Recipient', render: (r) => stripRoleSuffix(r.recipient_name) },
          { key: 'course_title', label: 'Course' },
          { key: 'issued_at', label: 'Issued', render: (r) => formatDate(r.issued_at) },
          {
            key: 'expires_at',
            label: 'Expires',
            render: (r) => {
              if (!r.expires_at) return <span className="text-xs text-slate-400">Never</span>;
              const expMs = new Date(r.expires_at).getTime();
              const isExp = expMs < Date.now();
              const isSoon = !isExp && expMs - Date.now() <= 30 * 86400000;
              return (
                <span className={`text-xs ${isExp ? 'text-rose-600 font-semibold' : isSoon ? 'text-amber-600 font-semibold' : 'text-slate-600 dark:text-slate-300'}`}>
                  {formatDate(r.expires_at)}
                </span>
              );
            }
          },
          {
            key: 'effective_status',
            label: 'Status',
            render: (r) => {
              const st = r.effective_status || (r.revoked_at ? 'revoked' : r.is_expired ? 'expired' : 'valid');
              return (
                <div>
                  <StatusBadge status={st} />
                  {r.revoked_at && r.revocation_reason && (
                    <p className="text-[11px] text-rose-600 mt-0.5 max-w-[160px] truncate" title={r.revocation_reason}>
                      {r.revocation_reason}
                    </p>
                  )}
                </div>
              );
            }
          },
          {
            key: 'actions',
            label: 'Credential',
            sortable: false,
            render: (r) => (
              <div className="flex flex-wrap gap-1.5">
                <button type="button" className="btn-secondary px-2.5 py-1 text-xs" onClick={() => downloadPdf(r)}>
                  <Download className="w-3.5 h-3.5" /> PDF
                </button>
                {r.revoked_at ? (
                  <button
                    type="button"
                    disabled
                    className="btn-secondary px-2.5 py-1 text-xs opacity-50 cursor-not-allowed"
                    title="Verification is disabled for revoked certificates"
                  >
                    <ExternalLink className="w-3.5 h-3.5" /> Verify
                  </button>
                ) : (
                  <a
                    href={`/verify/${r.verification_code}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-secondary px-2.5 py-1 text-xs"
                  >
                    <ExternalLink className="w-3.5 h-3.5" /> Verify
                  </a>
                )}
                {canIssueOrRenew && !r.revoked_at && (
                  <button
                    type="button"
                    className="btn-secondary px-2.5 py-1 text-xs"
                    onClick={() => {
                      setRenewTarget(r);
                      setRenewForm({
                        validityDays: String(r.template_validity_days || 365),
                        expiresAt: '',
                        notes: ''
                      });
                    }}
                    title="Renew expiration"
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> Renew
                  </button>
                )}
                {canRevoke && !r.revoked_at && (
                  <button
                    type="button"
                    className="btn-secondary px-2.5 py-1 text-xs text-rose-600"
                    onClick={() => {
                      setRevokeTarget(r);
                      setRevokeReason('');
                    }}
                    title="Revoke credential"
                  >
                    <Ban className="w-3.5 h-3.5" /> Revoke
                  </button>
                )}
              </div>
            )
          }
        ]}
      />

      {/* Issue Certificate Modal */}
      <Modal open={openIssue} onClose={() => setOpenIssue(false)} title="Issue Certificate">
        <form onSubmit={(e) => { e.preventDefault(); issueMut.mutate(issueForm); }} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold mb-1">Recipient (Member) <span className="text-rose-500">*</span></label>
            <select className="input-field" required value={issueForm.membershipId} onChange={(e) => setIssueForm({ ...issueForm, membershipId: e.target.value })}>
              <option value="">Select member...</option>
              {(usersQ.data?.data || []).map((u) => <option key={u.membership_id} value={u.membership_id}>{stripRoleSuffix(u.full_name)}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Course <span className="text-rose-500">*</span></label>
            <select className="input-field" required value={issueForm.courseId} onChange={(e) => setIssueForm({ ...issueForm, courseId: e.target.value })}>
              <option value="">Select course...</option>
              {(coursesQ.data?.data || []).map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Certificate Template</label>
              <select className="input-field" value={issueForm.templateId} onChange={(e) => setIssueForm({ ...issueForm, templateId: e.target.value })}>
                <option value="">Organization default</option>
                {(templatesQ.data?.data || []).map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}{t.validity_days ? ` (${t.validity_days}d)` : ''}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Validity Override (Days)</label>
              <input
                type="number"
                min={1}
                placeholder="Template default / Never"
                className="input-field"
                value={issueForm.validityDays}
                onChange={(e) => setIssueForm({ ...issueForm, validityDays: e.target.value })}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn-secondary" onClick={() => setOpenIssue(false)}>Cancel</button>
            <button type="submit" disabled={issueMut.isPending} className="btn-primary"><Award className="w-4 h-4" /> Issue Credential</button>
          </div>
        </form>
      </Modal>

      {/* Renew Certificate Modal */}
      <Modal open={Boolean(renewTarget)} onClose={() => setRenewTarget(null)} title="Renew Certificate">
        {renewTarget && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              renewMut.mutate({
                id: renewTarget.id,
                validityDays: renewForm.expiresAt ? null : (Number(renewForm.validityDays) || 365),
                expiresAt: renewForm.expiresAt ? new Date(renewForm.expiresAt).toISOString() : null,
                notes: renewForm.notes || undefined
              });
            }}
            className="space-y-3.5"
          >
            <p className="text-xs text-slate-500">
              Renewing <strong>{renewTarget.certificate_number}</strong> for <strong>{stripRoleSuffix(renewTarget.recipient_name)}</strong> ({renewTarget.course_title}).
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Extend By (Days)</label>
                <input
                  type="number"
                  min={1}
                  disabled={Boolean(renewForm.expiresAt)}
                  className="input-field"
                  value={renewForm.validityDays}
                  onChange={(e) => setRenewForm({ ...renewForm, validityDays: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Or Explicit Expiry Date</label>
                <input
                  type="date"
                  className="input-field"
                  value={renewForm.expiresAt}
                  onChange={(e) => setRenewForm({ ...renewForm, expiresAt: e.target.value })}
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Renewal Notes (Optional)</label>
              <input
                className="input-field"
                placeholder="e.g. Annual compliance recertification"
                value={renewForm.notes}
                onChange={(e) => setRenewForm({ ...renewForm, notes: e.target.value })}
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className="btn-secondary" onClick={() => setRenewTarget(null)}>Cancel</button>
              <button type="submit" disabled={renewMut.isPending} className="btn-primary">
                <RefreshCw className="w-4 h-4" /> Confirm Renewal
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Revoke Certificate Modal */}
      <Modal open={Boolean(revokeTarget)} onClose={() => setRevokeTarget(null)} title="Revoke Certificate">
        {revokeTarget && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              revokeMut.mutate({ id: revokeTarget.id, reason: revokeReason });
            }}
            className="space-y-3.5"
          >
            <p className="text-xs text-slate-500">
              Revoking <strong>{revokeTarget.certificate_number}</strong> immediately invalidates public QR/URL verification for{' '}
              <strong>{stripRoleSuffix(revokeTarget.recipient_name)}</strong>.
            </p>
            <div>
              <label className="block text-xs font-semibold mb-1">Revocation Reason</label>
              <textarea
                className="input-field"
                rows={3}
                required
                placeholder="e.g. Issued in error / Policy violation / Superseded"
                value={revokeReason}
                onChange={(e) => setRevokeReason(e.target.value)}
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className="btn-secondary" onClick={() => setRevokeTarget(null)}>Cancel</button>
              <button type="submit" disabled={revokeMut.isPending} className="btn-primary bg-rose-600 hover:bg-rose-700">
                <Ban className="w-4 h-4" /> Revoke Credential
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Templates Modal */}
      <Modal
        open={openTemplates}
        onClose={() => {
          setOpenTemplates(false);
          setConfirmDeleteTplId(null);
        }}
        title="Certificate Templates & Validity Rules"
        maxWidth="max-w-2xl"
      >
        <div className="space-y-4 max-h-[75vh] overflow-y-auto pr-1">
          <div className="space-y-2">
            {(templatesQ.data?.data || []).map((tpl) => (
              <div key={tpl.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm">{tpl.name}</span>
                    {tpl.is_default && <StatusBadge status="active" />}
                  </div>
                  <p className="text-xs text-slate-500">
                    {tpl.title_text} · Validity: {tpl.validity_days ? `${tpl.validity_days} days` : 'Non-expiring'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {!tpl.is_default && (
                    <button
                      type="button"
                      className="btn-secondary text-xs py-1 px-2.5"
                      disabled={setDefaultTplMut.isPending}
                      onClick={() => setDefaultTplMut.mutate(tpl.id)}
                    >
                      Set Default
                    </button>
                  )}
                  {canRevoke && (
                    confirmDeleteTplId === tpl.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          className="btn-primary bg-rose-600 hover:bg-rose-700 text-xs py-1 px-2.5"
                          disabled={deleteTplMut.isPending}
                          onClick={() => deleteTplMut.mutate(tpl.id)}
                        >
                          Confirm Remove
                        </button>
                        <button
                          type="button"
                          className="btn-secondary text-xs py-1 px-2"
                          onClick={() => setConfirmDeleteTplId(null)}
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="btn-secondary text-xs py-1 px-2.5 text-rose-600"
                        onClick={() => setConfirmDeleteTplId(tpl.id)}
                        title="Remove template"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Remove
                      </button>
                    )
                  )}
                </div>
              </div>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              createTplMut.mutate(tplForm);
            }}
            className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 space-y-3"
          >
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">New Certificate Template</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Template Name <span className="text-rose-500">*</span></label>
                <input className="input-field" required placeholder="e.g. Annual Compliance Cert" value={tplForm.name} onChange={(e) => setTplForm({ ...tplForm, name: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Validity Period (Days, blank = never)</label>
                <input type="number" min={1} className="input-field" placeholder="e.g. 365" value={tplForm.validityDays} onChange={(e) => setTplForm({ ...tplForm, validityDays: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Header Title</label>
                <input className="input-field" value={tplForm.titleText} onChange={(e) => setTplForm({ ...tplForm, titleText: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Signatory Name</label>
                <input className="input-field" placeholder="e.g. Jordan Mercer" value={tplForm.signatureName} onChange={(e) => setTplForm({ ...tplForm, signatureName: e.target.value })} />
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input type="checkbox" checked={tplForm.isDefault} onChange={(e) => setTplForm({ ...tplForm, isDefault: e.target.checked })} />
              Set as organization default template
            </label>
            <div className="flex justify-end">
              <button type="submit" disabled={createTplMut.isPending} className="btn-primary text-xs">
                <Plus className="w-3.5 h-3.5" /> Create Template
              </button>
            </div>
          </form>
        </div>
      </Modal>
    </div>
  );
}
