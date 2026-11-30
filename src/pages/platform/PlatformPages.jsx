import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Shield, Building2, CreditCard, Megaphone, Copy, Mail, KeyRound, Palette, RotateCcw } from 'lucide-react';
import { api } from '../../api/client.js';
import { useAuthContext } from '../../hooks/useAuthContext.js';
import { useAppStore } from '../../stores/useAppStore.js';
import { DataTable } from '../../components/ui/DataTable.jsx';
import { Modal, StatusBadge, LoadingSkeleton, PasswordInput } from '../../components/ui/Primitives.jsx';
import { BrandColorField, BrandLivePreview, BrandPresetPicker, ThemeModeSelector } from '../../components/ui/BrandConfigurator.jsx';

export function PlatformTenantsPage() {
  const qc = useQueryClient();
  const addToast = useAppStore((s) => s.addToast);
  const [open, setOpen] = useState(false);
  const [inviteModal, setInviteModal] = useState(null);
  const [form, setForm] = useState({
    name: '', slug: '', industry: '', organizationType: 'corporate',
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
    mutationFn: ({ id, status }) => api.patch(`/platform/organizations/${id}/status`, { status }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['platform'] });
      addToast({ title: 'Tenant status updated', message: 'Organization state updated.', type: 'success' });
    }
  });

  if (orgsQuery.isLoading) return <LoadingSkeleton rows={6} />;

  const orgRows = orgsQuery.data?.data || [];
  const activeCount = orgRows.filter((o) => o.status === 'active').length;
  const suspendedCount = orgRows.filter((o) => o.status === 'suspended').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Tenant Organizations</h1>
          <p className="text-sm text-slate-500">
            Onboard, approve, activate, suspend, and monitor SaaS tenants ·{' '}
            <span className="font-medium text-slate-700 dark:text-slate-300">
              {orgRows.length} total ({activeCount} active · {suspendedCount} suspended)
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
          { key: 'name', label: 'Organization', render: (r) => <div><p className="font-semibold">{r.name}</p><p className="text-xs text-slate-500">{r.slug} · {r.organization_type}</p></div> },
          { key: 'plan_name', label: 'Plan', render: (r) => <span>{r.plan_name || '—'} <span className="text-xs text-slate-500">({r.subscription_status})</span></span> },
          { key: 'users_count', label: 'Users' },
          { key: 'courses_count', label: 'Courses' },
          { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
          {
            key: 'actions',
            label: 'Controls',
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
                {r.status !== 'active' && (
                  <button className="btn-secondary px-2.5 py-1 text-xs" onClick={() => statusMutation.mutate({ id: r.id, status: 'active' })}>Activate</button>
                )}
                {r.status === 'active' && (
                  <button className="btn-secondary px-2.5 py-1 text-xs text-rose-600" onClick={() => statusMutation.mutate({ id: r.id, status: 'suspended' })}>Suspend</button>
                )}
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
  const plansQuery = useQuery({ queryKey: ['platform', 'plans'], queryFn: () => api.get('/platform/plans') });
  if (plansQuery.isLoading) return <LoadingSkeleton rows={4} />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Subscription Plans & Entitlements</h1>
        <p className="text-sm text-slate-500">Configurable SaaS tiers governing quotas and module availability independently of RBAC.</p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {(plansQuery.data?.data || []).map((p) => (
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
                <p>Max Custom Roles: <strong>{p.max_custom_roles}</strong></p>
              </div>
              <div className="mt-3 flex flex-wrap gap-1">
                {(p.features || []).filter((f) => f.is_enabled).map((f) => (
                  <span key={f.id} className="px-2 py-0.5 text-[10px] rounded bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300">
                    {f.module_key}
                  </span>
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function PlatformSettingsPage() {
  const qc = useQueryClient();
  const addToast = useAppStore((s) => s.addToast);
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
                  {a.published_at ? new Date(a.published_at).toLocaleDateString() : ''}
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
          { key: 'created_at', label: 'Time', render: (r) => new Date(r.created_at).toLocaleString() },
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
