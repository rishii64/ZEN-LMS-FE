import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Shield, Building2, CreditCard, Megaphone, Copy, Mail, KeyRound, Palette, RotateCcw } from 'lucide-react';
import { api } from '../../api/client.js';
import { useAuthContext } from '../../hooks/useAuthContext.js';
import { useAppStore } from '../../stores/useAppStore.js';
import { DataTable } from '../../components/ui/DataTable.jsx';
import { Modal, StatusBadge, LoadingSkeleton, PasswordInput } from '../../components/ui/Primitives.jsx';
import { BrandColorField, BrandLivePreview, BrandPresetPicker, ThemeModeSelector } from '../../components/ui/BrandConfigurator.jsx';
import { MODULE_CATALOG, useI18n } from '../../utils/i18nTimezone.js';

export function PlatformTenantsPage() {
  const qc = useQueryClient();
  const addToast = useAppStore((s) => s.addToast);
  const [open, setOpen] = useState(false);
  const [inviteModal, setInviteModal] = useState(null);
  const [manageModal, setManageModal] = useState(null);
  const [suspendModal, setSuspendModal] = useState(null);
  const [form, setForm] = useState({
    name: '', slug: '', parentOrganizationId: '', industry: '', organizationType: 'corporate',
    contactEmail: '', country: '', planId: '', billingCycle: 'monthly',
    adminEmail: '', adminFullName: '', adminTemporaryPassword: '', activateImmediately: true
  });

  const orgsQuery = useQuery({
    queryKey: ['platform', 'orgs'],
    queryFn: () => api.get('/platform/organizations?limit=500'),
    refetchInterval: 15000
  });
  const plansQuery = useQuery({ queryKey: ['platform', 'plans'], queryFn: () => api.get('/platform/plans') });

  const createMutation = useMutation({
    mutationFn: (payload) => api.post('/platform/organizations', payload),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['platform'] });
      setOpen(false);
      const token = res.invitationToken || res.inviteToken;
      const msg = res.adminUser
        ? `Admin ${res.adminUser.email} created and ready to sign in.`
        : `Invite email dispatched. Share /accept-invite?token=${token}`;
      addToast({ title: 'Organization onboarded', message: msg, type: 'success' });
      if (!res.adminUser && token) {
        setInviteModal({
          orgId: res.organization?.id,
          orgName: res.organization?.name,
          email: res.organization?.contact_email || form.adminEmail,
          token
        });
      }
    },
    onError: (err) => addToast({ title: 'Error', message: err.message, type: 'error' })
  });

  const resendInviteMutation = useMutation({
    mutationFn: (orgId) => api.post(`/platform/organizations/${orgId}/resend-invite`, {}),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['platform'] });
      setInviteModal((prev) => (prev ? { ...prev, token: res.inviteToken, email: res.email } : null));
      addToast({ title: 'Invitation email sent', message: `Dispatched to ${res.email}`, type: 'success' });
    },
    onError: (err) => addToast({ title: 'Resend failed', message: err.message, type: 'error' })
  });

  const copyText = async (text, label) => {
    try {
      await navigator.clipboard.writeText(text);
      addToast({ title: `${label} copied`, message: 'Copied to clipboard.', type: 'success' });
    } catch {
      addToast({ title: label, message: text, type: 'info' });
    }
  };

  const statusMutation = useMutation({
    mutationFn: ({ id, status, suspensionReason }) => api.patch(`/platform/organizations/${id}/status`, { status, suspensionReason }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['platform'] });
      setSuspendModal(null);
      addToast({ title: 'Tenant status updated', message: 'Organization lifecycle state updated.', type: 'success' });
    },
    onError: (err) => addToast({ title: 'Status update failed', message: err.message, type: 'error' })
  });

  const updateOrgMutation = useMutation({
    mutationFn: ({ id, payload }) => api.patch(`/platform/organizations/${id}`, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['platform'] });
      addToast({ title: 'Organization updated', message: 'Hierarchy and profile details saved.', type: 'success' });
    },
    onError: (err) => addToast({ title: 'Update failed', message: err.message, type: 'error' })
  });

  const modulesMutation = useMutation({
    mutationFn: ({ id, modules }) => api.put(`/platform/organizations/${id}/modules`, { modules }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['platform'] });
      qc.invalidateQueries({ queryKey: ['auth', 'me'] });
      addToast({ title: 'Module entitlements saved', message: 'Tenant module overrides updated.', type: 'success' });
    },
    onError: (err) => addToast({ title: 'Module update failed', message: err.message, type: 'error' })
  });

  if (orgsQuery.isLoading) return <LoadingSkeleton rows={6} />;

  const orgRows = orgsQuery.data?.data || [];
  const activeCount = orgRows.filter((o) => o.status === 'active').length;
  const suspendedCount = orgRows.filter((o) => o.status === 'suspended').length;
  const pendingCount = orgRows.filter((o) => o.status === 'pending_approval').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Tenant Organizations</h1>
          <p className="text-sm text-slate-500">
            Onboard, approve, activate, suspend, and monitor SaaS tenants ·{' '}
            <span className="font-medium text-slate-700 dark:text-slate-300">
              {orgRows.length} total ({activeCount} active · {pendingCount} pending · {suspendedCount} suspended)
            </span>
          </p>
        </div>
        <button className="btn-primary" onClick={() => setOpen(true)}>
          <Plus className="w-4 h-4" /> Onboard Organization
        </button>
      </div>

      <DataTable
        data={orgRows}
        searchPlaceholder="Search organizations..."
        columns={[
          {
            key: 'name',
            label: 'Organization',
            render: (r) => (
              <div>
                <p className="font-semibold">{r.name}</p>
                <p className="text-xs text-slate-500">{r.slug} · {r.organization_type}</p>
                {r.parent_organization_name && (
                  <p className="text-[11px] text-brand font-medium mt-0.5">
                    Subsidiary of {r.parent_organization_name}
                  </p>
                )}
              </div>
            )
          },
          { key: 'plan_name', label: 'Plan', render: (r) => <span>{r.plan_name || '—'} <span className="text-xs text-slate-500">({r.subscription_status})</span></span> },
          { key: 'users_count', label: 'Users' },
          { key: 'courses_count', label: 'Courses' },
          { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
          {
            key: 'actions',
            label: 'Lifecycle & Controls',
            sortable: false,
            render: (r) => (
              <div className="flex flex-wrap gap-1.5">
                {r.pending_invite_token && (
                  <button
                    className="btn-secondary px-2.5 py-1 text-xs"
                    onClick={() =>
                      setInviteModal({
                        orgId: r.id,
                        orgName: r.name,
                        email: r.pending_invite_email || r.contact_email,
                        token: r.pending_invite_token
                      })
                    }
                    title="View or copy admin invitation link"
                  >
                    <KeyRound className="w-3 h-3" /> Invite
                  </button>
                )}
                {r.status === 'pending_approval' && (
                  <button className="btn-secondary px-2.5 py-1 text-xs text-emerald-600" onClick={() => statusMutation.mutate({ id: r.id, status: 'active' })}>
                    Approve
                  </button>
                )}
                {(r.status === 'suspended' || r.status === 'inactive') && (
                  <button className="btn-secondary px-2.5 py-1 text-xs" onClick={() => statusMutation.mutate({ id: r.id, status: 'active' })}>
                    Activate
                  </button>
                )}
                {r.status === 'active' && (
                  <button
                    className="btn-secondary px-2.5 py-1 text-xs text-rose-600"
                    onClick={() => setSuspendModal({ id: r.id, name: r.name, reason: '' })}
                  >
                    Suspend
                  </button>
                )}
                <button
                  className="btn-secondary px-2.5 py-1 text-xs"
                  onClick={() => {
                    const existingMap = Object.fromEntries((r.modules || []).map((m) => [m.module_key, m.is_enabled]));
                    const moduleState = Object.fromEntries(
                      MODULE_CATALOG.map((m) => [m.key, existingMap[m.key] !== undefined ? existingMap[m.key] : true])
                    );
                    setManageModal({
                      org: r,
                      parentOrganizationId: r.parent_organization_id || '',
                      status: r.status,
                      suspensionReason: r.suspension_reason || '',
                      modules: moduleState
                    });
                  }}
                >
                  Manage
                </button>
              </div>
            )
          }
        ]}
      />

      <Modal open={open} onClose={() => setOpen(false)} title="Onboard New Tenant Organization" maxWidth="max-w-2xl">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const planId = form.planId || plansQuery.data?.data?.[0]?.id;
            createMutation.mutate({
              ...form,
              parentOrganizationId: form.parentOrganizationId || null,
              planId,
              adminTemporaryPassword: form.adminTemporaryPassword?.trim() || undefined
            });
          }}
          className="grid grid-cols-1 sm:grid-cols-2 gap-4"
        >
          <div>
            <label className="block text-xs font-semibold mb-1">Organization Name</label>
            <input
              className="input-field"
              required
              value={form.name}
              onChange={(e) =>
                setForm({
                  ...form,
                  name: e.target.value,
                  slug: e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')
                })
              }
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Unique Slug</label>
            <input className="input-field" required value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Parent Organization (Optional Subsidiary Link)</label>
            <select
              className="input-field"
              value={form.parentOrganizationId}
              onChange={(e) => setForm({ ...form, parentOrganizationId: e.target.value })}
            >
              <option value="">None (Root Organization)</option>
              {orgRows.map((o) => (
                <option key={o.id} value={o.id}>{o.name} ({o.slug})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Initial Lifecycle State</label>
            <select
              className="input-field"
              value={form.activateImmediately ? 'active' : 'pending_approval'}
              onChange={(e) => setForm({ ...form, activateImmediately: e.target.value === 'active' })}
            >
              <option value="active">Activate Immediately</option>
              <option value="pending_approval">Pending Approval (Review Queue)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Sector / Type</label>
            <select className="input-field" value={form.organizationType} onChange={(e) => setForm({ ...form, organizationType: e.target.value })}>
              <option value="corporate">Corporate</option>
              <option value="educational">Educational Institution</option>
              <option value="government">Government Agency</option>
              <option value="nonprofit">Non-Profit</option>
              <option value="training_institute">Training Institute</option>
              <option value="other">Other</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Industry</label>
            <input className="input-field" value={form.industry} onChange={(e) => setForm({ ...form, industry: e.target.value })} />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Contact Email</label>
            <input type="email" className="input-field" required value={form.contactEmail} onChange={(e) => setForm({ ...form, contactEmail: e.target.value })} />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Subscription Plan</label>
            <select className="input-field" value={form.planId || plansQuery.data?.data?.[0]?.id || ''} onChange={(e) => setForm({ ...form, planId: e.target.value })}>
              {(plansQuery.data?.data || []).map((p) => (
                <option key={p.id} value={p.id}>{p.name} (${(p.monthly_price_cents / 100).toFixed(0)}/mo)</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Initial Tenant Admin Name</label>
            <input className="input-field" required value={form.adminFullName} onChange={(e) => setForm({ ...form, adminFullName: e.target.value })} />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Initial Tenant Admin Email</label>
            <input type="email" className="input-field" required value={form.adminEmail} onChange={(e) => setForm({ ...form, adminEmail: e.target.value })} />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold mb-1">Temporary Password (optional, min 8 chars — leave empty to invite via token)</label>
            <PasswordInput minLength={8} value={form.adminTemporaryPassword} onChange={(e) => setForm({ ...form, adminTemporaryPassword: e.target.value })} placeholder="Min 8 characters, or leave empty to invite via token" />
          </div>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <button type="button" className="btn-secondary" onClick={() => setOpen(false)}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={createMutation.isPending}>
              {createMutation.isPending ? 'Creating...' : 'Create & Provision Tenant'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(suspendModal)} onClose={() => setSuspendModal(null)} title={`Suspend ${suspendModal?.name || ''}`}>
        {suspendModal && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              statusMutation.mutate({
                id: suspendModal.id,
                status: 'suspended',
                suspensionReason: suspendModal.reason.trim() || 'Administrative suspension'
              });
            }}
            className="space-y-4"
          >
            <div>
              <label className="block text-xs font-semibold mb-1">Suspension Reason</label>
              <textarea
                className="input-field"
                rows={3}
                placeholder="Reason visible in audit trail..."
                value={suspendModal.reason}
                onChange={(e) => setSuspendModal({ ...suspendModal, reason: e.target.value })}
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-secondary" onClick={() => setSuspendModal(null)}>Cancel</button>
              <button type="submit" disabled={statusMutation.isPending} className="btn-primary bg-rose-600">
                {statusMutation.isPending ? 'Suspending...' : 'Confirm Suspension'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      <Modal open={Boolean(manageModal)} onClose={() => setManageModal(null)} title={`Manage Tenant — ${manageModal?.org?.name || ''}`} maxWidth="max-w-2xl">
        {manageModal && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">Parent Organization</label>
                <select
                  className="input-field"
                  value={manageModal.parentOrganizationId}
                  onChange={(e) => setManageModal({ ...manageModal, parentOrganizationId: e.target.value })}
                >
                  <option value="">None (Root Organization)</option>
                  {orgRows
                    .filter((o) => o.id !== manageModal.org.id)
                    .map((o) => (
                      <option key={o.id} value={o.id}>{o.name}</option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Lifecycle Status</label>
                <select
                  className="input-field"
                  value={manageModal.status}
                  onChange={(e) => setManageModal({ ...manageModal, status: e.target.value })}
                >
                  <option value="active">Active</option>
                  <option value="pending_approval">Pending Approval</option>
                  <option value="suspended">Suspended</option>
                  <option value="inactive">Inactive</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>
              {manageModal.status === 'suspended' && (
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold mb-1">Suspension Reason</label>
                  <input
                    className="input-field"
                    value={manageModal.suspensionReason}
                    onChange={(e) => setManageModal({ ...manageModal, suspensionReason: e.target.value })}
                    placeholder="Reason for suspension"
                  />
                </div>
              )}
              <div className="sm:col-span-2 flex justify-end gap-2">
                <button
                  type="button"
                  className="btn-secondary text-xs"
                  disabled={updateOrgMutation.isPending}
                  onClick={() =>
                    updateOrgMutation.mutate({
                      id: manageModal.org.id,
                      payload: { parentOrganizationId: manageModal.parentOrganizationId || null }
                    })
                  }
                >
                  Save Parent Link
                </button>
                {manageModal.status !== 'pending_approval' && (
                  <button
                    type="button"
                    className="btn-primary text-xs"
                    disabled={statusMutation.isPending}
                    onClick={() =>
                      statusMutation.mutate({
                        id: manageModal.org.id,
                        status: manageModal.status,
                        suspensionReason: manageModal.suspensionReason || undefined
                      })
                    }
                  >
                    Apply Status
                  </button>
                )}
              </div>
            </div>

            <div className="border-t border-slate-200 dark:border-slate-800 pt-4 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-semibold">Module Entitlement Overrides</h4>
                  <p className="text-xs text-slate-500">Enable or restrict individual LMS modules independently of plan defaults.</p>
                </div>
                <button
                  type="button"
                  className="btn-primary text-xs"
                  disabled={modulesMutation.isPending}
                  onClick={() => {
                    const modules = Object.entries(manageModal.modules).map(([moduleKey, isEnabled]) => ({
                      moduleKey,
                      isEnabled
                    }));
                    modulesMutation.mutate({ id: manageModal.org.id, modules });
                  }}
                >
                  {modulesMutation.isPending ? 'Saving...' : 'Save Module Overrides'}
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-1">
                {MODULE_CATALOG.map((m) => (
                  <label
                    key={m.key}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-xs cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50"
                  >
                    <span className="font-medium">{m.label}</span>
                    <input
                      type="checkbox"
                      checked={Boolean(manageModal.modules[m.key])}
                      onChange={(e) =>
                        setManageModal({
                          ...manageModal,
                          modules: { ...manageModal.modules, [m.key]: e.target.checked }
                        })
                      }
                    />
                  </label>
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={Boolean(inviteModal)} onClose={() => setInviteModal(null)} title={`Tenant Admin Invitation — ${inviteModal?.orgName || ''}`}>
        {inviteModal && (() => {
          const inviteUrl = `${window.location.origin}/accept-invite?token=${encodeURIComponent(inviteModal.token)}`;
          return (
            <div className="space-y-4 text-sm">
              <p className="text-xs text-slate-600 dark:text-slate-300">
                The Tenant Admin (<strong>{inviteModal.email}</strong>) activates their account by opening the activation link below or entering the token on <code>/accept-invite</code> to set their password before signing in.
              </p>
              <div>
                <label className="block text-xs font-semibold mb-1">Direct Activation Link</label>
                <div className="flex gap-2">
                  <input className="input-field font-mono text-xs" readOnly value={inviteUrl} />
                  <button type="button" className="btn-secondary shrink-0" onClick={() => copyText(inviteUrl, 'Invite link')}>
                    <Copy className="w-3.5 h-3.5" /> Copy
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Invitation Token</label>
                <div className="flex gap-2">
                  <input className="input-field font-mono text-xs" readOnly value={inviteModal.token} />
                  <button type="button" className="btn-secondary shrink-0" onClick={() => copyText(inviteModal.token, 'Invite token')}>
                    <Copy className="w-3.5 h-3.5" /> Copy
                  </button>
                </div>
              </div>
              <div className="flex justify-between items-center pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  className="btn-secondary text-xs"
                  disabled={resendInviteMutation.isPending}
                  onClick={() => resendInviteMutation.mutate(inviteModal.orgId)}
                >
                  <Mail className="w-3.5 h-3.5" />
                  {resendInviteMutation.isPending ? 'Sending...' : 'Resend Invite Email'}
                </button>
                <button type="button" className="btn-primary text-xs" onClick={() => setInviteModal(null)}>Done</button>
              </div>
            </div>
          );
        })()}
      </Modal>
    </div>
  );
}

export function PlatformPlansPage() {
  const qc = useQueryClient();
  const addToast = useAppStore((s) => s.addToast);
  const plansQuery = useQuery({ queryKey: ['platform', 'plans'], queryFn: () => api.get('/platform/plans') });
  const [editPlan, setEditPlan] = useState(null);

  const updatePlanMut = useMutation({
    mutationFn: ({ id, payload }) => api.patch(`/platform/plans/${id}`, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['platform', 'plans'] });
      qc.invalidateQueries({ queryKey: ['billing'] });
      setEditPlan(null);
      addToast({ title: 'Plan updated', message: 'Storage quotas and options saved.', type: 'success' });
    },
    onError: (err) => addToast({ title: 'Update failed', message: err.message, type: 'error' })
  });

  if (plansQuery.isLoading) return <LoadingSkeleton rows={4} />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Subscription Plans, Storage & Entitlements</h1>
        <p className="text-sm text-slate-500">Configurable SaaS tiers governing quotas, plan storage options, and module availability.</p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {(plansQuery.data?.data || []).map((p) => {
          const storageGb = Math.round(Number(p.max_storage_bytes || 0) / (1024 * 1024 * 1024));
          const so = p.storageOptions || {};
          return (
            <div key={p.id} className="card p-5 flex flex-col justify-between space-y-4">
              <div>
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-base">{p.name}</h3>
                  <CreditCard className="w-4 h-4 text-brand" />
                </div>
                <p className="text-2xl font-bold mt-2">${(p.monthly_price_cents / 100).toFixed(0)}<span className="text-xs font-normal text-slate-500">/mo</span></p>
                <p className="text-xs text-slate-500 mt-1">{p.description}</p>
                <div className="mt-4 space-y-1 text-xs border-t border-slate-100 dark:border-slate-800 pt-3">
                  <p>Max Users: <strong>{p.max_users.toLocaleString()}</strong></p>
                  <p>Max Courses: <strong>{p.max_courses.toLocaleString()}</strong></p>
                  <p>Storage Quota: <strong>{storageGb} GB</strong></p>
                  <p>Storage Tier: <strong>{so.storageTier || 'Standard'}</strong></p>
                  <p>Max Upload: <strong>{so.maxFileSizeMb || 100} MB/file</strong> · CDN: <strong>{so.cdnEnabled ? 'Yes' : 'No'}</strong></p>
                </div>
                <div className="mt-2 flex flex-wrap gap-1">
                  {(so.allowedDrivers || ['local']).map((drv) => (
                    <span key={drv} className="px-2 py-0.5 text-[10px] rounded border badge-brand-secondary font-medium">
                      {drv}
                    </span>
                  ))}
                </div>
                <div className="mt-3 flex flex-wrap gap-1">
                  {(p.features || []).filter((f) => f.is_enabled).map((f) => (
                    <span key={f.id} className="px-2 py-0.5 text-[10px] rounded bg-brand-soft text-brand">
                      {f.module_key}
                    </span>
                  ))}
                </div>
              </div>
              <button
                type="button"
                className="btn-secondary w-full text-xs py-1.5"
                onClick={() =>
                  setEditPlan({
                    id: p.id,
                    name: p.name,
                    maxUsers: p.max_users,
                    maxCourses: p.max_courses,
                    storageGb: Math.max(1, storageGb),
                    storageTier: so.storageTier || 'Standard Local Vault',
                    maxFileSizeMb: so.maxFileSizeMb || 25,
                    allowedDrivers: so.allowedDrivers || ['local'],
                    defaultDriver: so.defaultDriver || 'local',
                    cdnEnabled: Boolean(so.cdnEnabled)
                  })
                }
              >
                Configure Storage & Quotas
              </button>
            </div>
          );
        })}
      </div>

      <Modal open={Boolean(editPlan)} onClose={() => setEditPlan(null)} title={`Configure Plan Storage & Quotas — ${editPlan?.name || ''}`}>
        {editPlan && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              updatePlanMut.mutate({
                id: editPlan.id,
                payload: {
                  maxUsers: Number(editPlan.maxUsers),
                  maxCourses: Number(editPlan.maxCourses),
                  maxStorageBytes: Number(editPlan.storageGb) * 1024 * 1024 * 1024,
                  storageOptions: {
                    storageTier: editPlan.storageTier,
                    maxFileSizeMb: Number(editPlan.maxFileSizeMb),
                    allowedDrivers: editPlan.allowedDrivers,
                    defaultDriver: editPlan.defaultDriver,
                    cdnEnabled: editPlan.cdnEnabled
                  }
                }
              });
            }}
            className="space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Max Storage Quota (GB)</label>
                <input type="number" min={1} className="input-field" value={editPlan.storageGb} onChange={(e) => setEditPlan({ ...editPlan, storageGb: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Max File Upload Size (MB)</label>
                <input type="number" min={1} className="input-field" value={editPlan.maxFileSizeMb} onChange={(e) => setEditPlan({ ...editPlan, maxFileSizeMb: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Storage Tier Label</label>
                <input className="input-field" value={editPlan.storageTier} onChange={(e) => setEditPlan({ ...editPlan, storageTier: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Default Storage Driver</label>
                <select className="input-field" value={editPlan.defaultDriver} onChange={(e) => setEditPlan({ ...editPlan, defaultDriver: e.target.value })}>
                  <option value="local">local</option>
                  <option value="s3">s3</option>
                  <option value="private_onprem">private_onprem</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Max Users</label>
                <input type="number" min={1} className="input-field" value={editPlan.maxUsers} onChange={(e) => setEditPlan({ ...editPlan, maxUsers: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Max Courses</label>
                <input type="number" min={1} className="input-field" value={editPlan.maxCourses} onChange={(e) => setEditPlan({ ...editPlan, maxCourses: e.target.value })} />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5">Allowed Storage Drivers</label>
              <div className="flex flex-wrap gap-3 text-xs">
                {['local', 's3', 'private_onprem'].map((drv) => (
                  <label key={drv} className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editPlan.allowedDrivers.includes(drv)}
                      onChange={(e) => {
                        const next = e.target.checked
                          ? [...new Set([...editPlan.allowedDrivers, drv])]
                          : editPlan.allowedDrivers.filter((x) => x !== drv);
                        setEditPlan({ ...editPlan, allowedDrivers: next.length ? next : ['local'] });
                      }}
                    />
                    {drv}
                  </label>
                ))}
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs">
              <input type="checkbox" checked={editPlan.cdnEnabled} onChange={(e) => setEditPlan({ ...editPlan, cdnEnabled: e.target.checked })} />
              Enable Global CDN Delivery
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className="btn-secondary" onClick={() => setEditPlan(null)}>Cancel</button>
              <button type="submit" disabled={updatePlanMut.isPending} className="btn-primary">Save Plan Options</button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}

export function PlatformSettingsPage() {
  const qc = useQueryClient();
  const addToast = useAppStore((s) => s.addToast);
  const { formatDateTime, formatDate } = useI18n();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');

  const auditQuery = useQuery({ queryKey: ['platform', 'audit'], queryFn: () => api.get('/platform/audit-logs') });
  const annQuery = useQuery({ queryKey: ['platform', 'announcements'], queryFn: () => api.get('/platform/announcements') });

  const annMut = useMutation({
    mutationFn: (payload) => api.post('/platform/announcements', payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['platform', 'announcements'] });
      setTitle('');
      setBody('');
      addToast({ title: 'Announcement published', message: 'Visible across tenants.', type: 'success' });
    }
  });

  const clearAnnMut = useMutation({
    mutationFn: () => api.delete('/platform/announcements'),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['platform', 'announcements'] });
      qc.invalidateQueries({ queryKey: ['auth', 'me'] });
      addToast({ title: 'Announcements cleared', message: 'All platform announcements removed.', type: 'info' });
    }
  });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Platform Announcements & Audit Trail</h1>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          annMut.mutate({ title, body, severity: 'info' });
        }}
        className="card p-5 space-y-3"
      >
        <div className="flex items-center gap-2 text-sm font-semibold"><Megaphone className="w-4 h-4 text-brand" /> Publish Platform Announcement</div>
        <input className="input-field" required placeholder="Announcement title" value={title} onChange={(e) => setTitle(e.target.value)} />
        <textarea className="input-field" rows={2} required placeholder="Message for all tenants..." value={body} onChange={(e) => setBody(e.target.value)} />
        <button className="btn-primary">Publish Announcement</button>
      </form>

      {(annQuery.data?.data || []).length > 0 && (
        <div className="card p-5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">Recent Announcements</h3>
            <button
              type="button"
              onClick={() => clearAnnMut.mutate()}
              disabled={clearAnnMut.isPending}
              className="btn-secondary px-3 py-1 text-xs text-rose-600 dark:text-rose-400"
            >
              {clearAnnMut.isPending ? 'Clearing...' : 'Clear All'}
            </button>
          </div>
          <div className="space-y-2">
            {(annQuery.data?.data || []).map((a) => (
              <div key={a.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">{a.title}</p>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">{a.body}</p>
                </div>
                <span className="text-[11px] text-slate-400 shrink-0">
                  {a.published_at ? formatDate(a.published_at) : ''}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <DataTable
        data={auditQuery.data?.data || []}
        searchPlaceholder="Filter platform audit logs..."
        columns={[
          { key: 'created_at', label: 'Time', render: (r) => formatDateTime(r.created_at) },
          { key: 'organization_name', label: 'Tenant', render: (r) => r.organization_name || 'Platform' },
          { key: 'action', label: 'Action' },
          { key: 'resource_type', label: 'Resource' },
          { key: 'actor_email', label: 'Actor' }
        ]}
      />
    </div>
  );
}

const DEFAULT_PLATFORM_BRANDING = {
  platformName: 'ZenLearn SaaS',
  tagline: 'Platform Control',
  primaryColor: '#2563eb',
  secondaryColor: '#0f172a',
  defaultTheme: 'light'
};

export function PlatformBrandingPage() {
  const qc = useQueryClient();
  const { platformBranding } = useAuthContext();
  const theme = useAppStore((s) => s.theme);
  const setTheme = useAppStore((s) => s.setTheme);
  const addToast = useAppStore((s) => s.addToast);

  const settingsQuery = useQuery({
    queryKey: ['platform', 'settings'],
    queryFn: () => api.get('/platform/settings')
  });

  const [form, setForm] = useState(null);

  useEffect(() => {
    if (!form && !settingsQuery.isLoading) {
      const brandingRow = (settingsQuery.data?.data || []).find((s) => s.key === 'platform_branding');
      const stored = brandingRow?.value || platformBranding || {};
      setForm({
        platformName: stored.platformName || DEFAULT_PLATFORM_BRANDING.platformName,
        tagline: stored.tagline || DEFAULT_PLATFORM_BRANDING.tagline,
        primaryColor: stored.primaryColor || DEFAULT_PLATFORM_BRANDING.primaryColor,
        secondaryColor: stored.secondaryColor || DEFAULT_PLATFORM_BRANDING.secondaryColor,
        defaultTheme: stored.defaultTheme || theme || DEFAULT_PLATFORM_BRANDING.defaultTheme
      });
    }
  }, [settingsQuery.data, settingsQuery.isLoading, platformBranding, theme, form]);

  const saveMut = useMutation({
    mutationFn: (payload) =>
      api.put('/platform/settings/platform_branding', {
        value: payload,
        description: 'Global SaaS platform branding, colors, and theme configuration'
      }),
    onSuccess: (_res, variables) => {
      document.documentElement.style.setProperty('--brand-primary', variables.primaryColor);
      document.documentElement.style.setProperty('--brand-secondary', variables.secondaryColor);
      setTheme(variables.defaultTheme, { manual: false });
      qc.invalidateQueries({ queryKey: ['platform', 'settings'] });
      qc.invalidateQueries({ queryKey: ['auth', 'me'] });
      qc.invalidateQueries({ queryKey: ['auth', 'branding'] });
      addToast({
        title: 'Platform branding updated',
        message: 'Colors, identity, and theme preference saved across the platform.',
        type: 'success'
      });
    },
    onError: (err) => addToast({ title: 'Save failed', message: err.message, type: 'error' })
  });

  if (settingsQuery.isLoading || !form) return <LoadingSkeleton rows={5} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Platform Branding & Theme</h1>
          <p className="text-sm text-slate-500">
            Configure the Super Admin platform identity, primary & secondary brand colors, and appearance theme.
          </p>
        </div>
        <button
          type="button"
          className="btn-secondary text-xs"
          onClick={() => {
            setForm({ ...DEFAULT_PLATFORM_BRANDING });
            setTheme(DEFAULT_PLATFORM_BRANDING.defaultTheme, { manual: false });
          }}
        >
          <RotateCcw className="w-3.5 h-3.5" /> Reset Defaults
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveMut.mutate(form);
          }}
          className="card p-6 space-y-5 lg:col-span-2"
        >
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Palette className="w-4 h-4 text-brand" /> Platform Identity & Palette
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">Platform Name</label>
              <input
                className="input-field"
                required
                value={form.platformName}
                onChange={(e) => setForm({ ...form, platformName: e.target.value })}
                placeholder="ZenLearn SaaS"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Platform Tagline</label>
              <input
                className="input-field"
                value={form.tagline}
                onChange={(e) => setForm({ ...form, tagline: e.target.value })}
                placeholder="Platform Control"
              />
            </div>

            <BrandColorField
              label="Primary Brand Color"
              value={form.primaryColor}
              onChange={(primaryColor) => setForm({ ...form, primaryColor })}
            />
            <BrandColorField
              label="Secondary Brand Color"
              value={form.secondaryColor}
              onChange={(secondaryColor) => setForm({ ...form, secondaryColor })}
            />
          </div>

          <BrandPresetPicker
            onSelect={(preset) =>
              setForm({ ...form, primaryColor: preset.primaryColor, secondaryColor: preset.secondaryColor })
            }
          />

          <ThemeModeSelector
            label="Platform Theme Mode"
            value={form.defaultTheme}
            onChange={(defaultTheme) => {
              setForm({ ...form, defaultTheme });
              setTheme(defaultTheme, { manual: false });
            }}
          />

          <div className="pt-2 flex justify-end">
            <button type="submit" disabled={saveMut.isPending} className="btn-primary">
              {saveMut.isPending ? 'Saving...' : 'Save Platform Branding'}
            </button>
          </div>
        </form>

        <BrandLivePreview
          name={form.platformName || 'ZenLearn SaaS'}
          subtitle={form.tagline || 'Platform Control'}
          primaryColor={form.primaryColor}
          secondaryColor={form.secondaryColor}
          fallbackInitials="ZL"
          description="Changes apply across the login screen, Super Admin sidebar, navigation accents, profile badge, and active Light/Dark theme."
        />
      </div>
    </div>
  );
}
