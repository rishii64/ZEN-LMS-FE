import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Plus, Shield, Users, Building, CreditCard, Upload, Palette, RotateCcw,
  Globe, MapPin, Layers, CheckCircle2, Copy, Trash2, Clock, UserPlus, HardDrive,
  Download, Loader2, Pencil
} from 'lucide-react';
import { api, apiRequest } from '../../api/client.js';
import { useAuthContext } from '../../hooks/useAuthContext.js';
import { useAppStore } from '../../stores/useAppStore.js';
import { DataTable } from '../../components/ui/DataTable.jsx';
import { ConfirmDialog, Modal, StatusBadge, LoadingSkeleton, PasswordInput } from '../../components/ui/Primitives.jsx';
import { BrandColorField, BrandLivePreview, BrandPresetPicker, ThemeModeSelector } from '../../components/ui/BrandConfigurator.jsx';
import {
  LANGUAGE_OPTIONS,
  getTimezoneOptionsWithOffsets,
  formatInTimezone,
  useI18n
} from '../../utils/i18nTimezone.js';

const DEFAULT_ORG_BRANDING = {
  primaryColor: '#2563eb',
  secondaryColor: '#0f172a',
  defaultTheme: 'light'
};

export function OrganizationSettingsPage() {
  const qc = useQueryClient();
  const addToast = useAppStore((s) => s.addToast);
  const theme = useAppStore((s) => s.theme);
  const setTheme = useAppStore((s) => s.setTheme);
  const { setLanguage, setTimezone, t } = useI18n();

  const q = useQuery({ queryKey: ['org', 'current'], queryFn: () => api.get('/organizations/current') });
  const domainsQuery = useQuery({ queryKey: ['org', 'domains'], queryFn: () => api.get('/organizations/domains') });

  const [form, setForm] = useState(null);
  const [newDomain, setNewDomain] = useState('');
  const [previewSampleUtc, setPreviewSampleUtc] = useState(() => new Date().toISOString().slice(0, 16));
  const [logoUploading, setLogoUploading] = useState(false);

  useEffect(() => {
    if (q.data?.organization && !form) {
      const o = q.data.organization;
      setForm({
        name: o.name || '',
        industry: o.industry || '',
        primaryColor: o.primary_color || DEFAULT_ORG_BRANDING.primaryColor,
        secondaryColor: o.secondary_color || DEFAULT_ORG_BRANDING.secondaryColor,
        defaultTheme: o.default_theme || o.dashboard_layout?.defaultTheme || theme || DEFAULT_ORG_BRANDING.defaultTheme,
        logoUrl: o.logo_url || '',
        timezone: o.timezone || 'UTC',
        defaultLanguage: o.default_language || 'en',
        completionPolicy: {
          require_all_required_lessons: o.completion_policy?.require_all_required_lessons !== false,
          require_assessment_pass: Boolean(o.completion_policy?.require_assessment_pass)
        },
        retentionPolicy: {
          audit_log_days: o.retention_policy?.audit_log_days ?? '',
          notification_days: o.retention_policy?.notification_days ?? '',
          learning_event_days: o.retention_policy?.learning_event_days ?? ''
        }
      });
    }
  }, [q.data, theme, form]);

  const tzOptions = useMemo(() => getTimezoneOptionsWithOffsets(form?.timezone), [form?.timezone]);

  const saveMut = useMutation({
    mutationFn: (payload) => api.patch('/organizations/current', payload),
    onSuccess: (_res, variables) => {
      document.documentElement.style.setProperty('--brand-primary', variables.primaryColor);
      document.documentElement.style.setProperty('--brand-secondary', variables.secondaryColor);
      setTheme(variables.defaultTheme, { manual: false });
      setLanguage(variables.defaultLanguage, { manual: false });
      setTimezone(variables.timezone, { manual: false });
      qc.invalidateQueries({ queryKey: ['org', 'current'] });
      qc.invalidateQueries({ queryKey: ['auth', 'me'] });
      addToast({ title: 'Organization branding saved', message: 'Logo, colors, timezone, language, and theme updated.', type: 'success' });
    },
    onError: (err) => addToast({ title: 'Update failed', message: err.message, type: 'error' })
  });

  const addDomainMut = useMutation({
    mutationFn: (domain) => api.post('/organizations/domains', { domain }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['org', 'domains'] });
      setNewDomain('');
      addToast({ title: 'Domain added', message: 'Verify ownership via DNS TXT token below.', type: 'success' });
    },
    onError: (err) => addToast({ title: 'Domain failed', message: err.message, type: 'error' })
  });

  const verifyDomainMut = useMutation({
    mutationFn: (id) => api.post(`/organizations/domains/${id}/verify`, {}),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['org', 'domains'] });
      addToast({ title: 'Domain verified', message: 'Custom domain is now active for host routing.', type: 'success' });
    },
    onError: (err) => addToast({ title: 'Verify failed', message: err.message, type: 'error' })
  });

  const deleteDomainMut = useMutation({
    mutationFn: (id) => api.delete(`/organizations/domains/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['org', 'domains'] });
      addToast({ title: 'Domain removed', message: 'Custom domain deleted.', type: 'info' });
    }
  });

  const copyToken = async (value) => {
    try {
      await navigator.clipboard.writeText(value);
      addToast({ title: 'Copied', message: 'Verification token copied.', type: 'success' });
    } catch {
      addToast({ title: 'Token', message: value, type: 'info' });
    }
  };

  if (q.isLoading || !form) return <LoadingSkeleton rows={6} />;

  const browserTz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const sampleDate = previewSampleUtc ? new Date(`${previewSampleUtc}:00Z`) : new Date();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{t('orgBrandingTitle', 'Organization Branding & Localization')}</h1>
          <p className="text-sm text-slate-500">
            {t('orgBrandingSubtitle', 'Configure logo, brand colors, custom domains, timezone conversion, and workspace language.')}
          </p>
        </div>
        <button
          type="button"
          className="btn-secondary text-xs"
          onClick={() => {
            setForm((prev) => ({
              ...prev,
              primaryColor: DEFAULT_ORG_BRANDING.primaryColor,
              secondaryColor: DEFAULT_ORG_BRANDING.secondaryColor,
              defaultTheme: DEFAULT_ORG_BRANDING.defaultTheme
            }));
            setTheme(DEFAULT_ORG_BRANDING.defaultTheme, { manual: false });
          }}
        >
          <RotateCcw className="w-3.5 h-3.5" /> {t('resetDefaults', 'Reset Defaults')}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveMut.mutate({
              ...form,
              logoUrl: form.logoUrl || null,
              retentionPolicy: {
                audit_log_days: form.retentionPolicy?.audit_log_days ? Number(form.retentionPolicy.audit_log_days) : null,
                notification_days: form.retentionPolicy?.notification_days ? Number(form.retentionPolicy.notification_days) : null,
                learning_event_days: form.retentionPolicy?.learning_event_days ? Number(form.retentionPolicy.learning_event_days) : null
              }
            });
          }}
          className="card p-6 space-y-5 lg:col-span-2"
        >
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Palette className="w-4 h-4 text-brand" /> Organization Identity, Palette & Localization
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">Organization Name</label>
              <input className="input-field" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Industry</label>
              <input className="input-field" value={form.industry} onChange={(e) => setForm({ ...form, industry: e.target.value })} />
            </div>

            {/* Tenant Logo Upload (Local/S3 Storage + Short URL) */}
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold mb-1">Organization Logo (Saved to Storage with Short Link)</label>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  className="input-field flex-1 min-w-[200px] font-mono text-xs"
                  placeholder="/api/v1/s/abc12345 or https://example.com/logo.png"
                  value={form.logoUrl}
                  onChange={(e) => setForm({ ...form, logoUrl: e.target.value })}
                />
                <label className="btn-secondary cursor-pointer shrink-0 text-xs py-2.5">
                  <Upload className="w-3.5 h-3.5" /> {logoUploading ? 'Uploading...' : 'Upload Logo'}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    disabled={logoUploading}
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      setLogoUploading(true);
                      try {
                        const fd = new FormData();
                        fd.append('file', file);
                        const res = await api.post('/organizations/current/logo', fd);
                        const shortUrl = res.logoUrl || res.data?.shortUrl || '';
                        setForm((prev) => ({ ...prev, logoUrl: shortUrl }));
                        qc.invalidateQueries({ queryKey: ['org', 'current'] });
                        qc.invalidateQueries({ queryKey: ['auth', 'me'] });
                        addToast({
                          title: 'Logo uploaded',
                          message: `Stored locally with short link ${shortUrl}`,
                          type: 'success'
                        });
                      } catch (err) {
                        addToast({ title: 'Logo upload failed', message: err.message, type: 'error' });
                      } finally {
                        setLogoUploading(false);
                        e.target.value = '';
                      }
                    }}
                  />
                </label>
                {form.logoUrl && (
                  <>
                    <button
                      type="button"
                      className="btn-secondary text-xs py-2.5"
                      onClick={() => copyToken(`${window.location.origin}${form.logoUrl.startsWith('/') ? form.logoUrl : ''}` || form.logoUrl)}
                      title="Copy short image link"
                    >
                      <Copy className="w-3.5 h-3.5" /> Copy
                    </button>
                    <button
                      type="button"
                      className="btn-secondary text-xs text-rose-600 py-2.5"
                      onClick={() => setForm({ ...form, logoUrl: '' })}
                    >
                      Clear
                    </button>
                  </>
                )}
              </div>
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

            <div>
              <label className="block text-xs font-semibold mb-1">{t('timezoneLabel', 'Timezone')}</label>
              <select
                className="input-field"
                value={form.timezone}
                onChange={(e) => setForm({ ...form, timezone: e.target.value })}
              >
                {tzOptions.map((tz) => (
                  <option key={tz.value} value={tz.value}>{tz.displayLabel}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Default {t('languageLabel', 'Language')}</label>
              <select
                className="input-field"
                value={form.defaultLanguage}
                onChange={(e) => {
                  const nextLang = e.target.value;
                  setForm({ ...form, defaultLanguage: nextLang });
                  setLanguage(nextLang, { manual: false });
                }}
              >
                {LANGUAGE_OPTIONS.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label} ({l.nativeLabel})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Live Timezone Conversion Preview */}
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                <Clock className="w-3.5 h-3.5 text-brand" /> {t('timezonePreviewTitle', 'Live Timezone Conversion Preview')}
              </div>
              <input
                type="datetime-local"
                className="input-field py-1 px-2 text-xs w-auto"
                value={previewSampleUtc}
                onChange={(e) => setPreviewSampleUtc(e.target.value)}
                title="Sample UTC Timestamp to Convert"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-700/60">
                <p className="text-[11px] text-slate-500">{t('localBrowserTime', 'Your Browser Local Time')} ({browserTz})</p>
                <p className="font-semibold mt-0.5 text-slate-900 dark:text-white">
                  {formatInTimezone(sampleDate, browserTz, form.defaultLanguage)}
                </p>
              </div>
              <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-700/60">
                <p className="text-[11px] text-slate-500">{t('workspaceTime', 'Selected Timezone Time')} ({form.timezone})</p>
                <p className="font-semibold mt-0.5 text-brand">
                  {formatInTimezone(sampleDate, form.timezone, form.defaultLanguage)}
                </p>
              </div>
            </div>
          </div>

          <BrandPresetPicker
            onSelect={(preset) =>
              setForm({ ...form, primaryColor: preset.primaryColor, secondaryColor: preset.secondaryColor })
            }
          />

          <ThemeModeSelector
            label="Workspace Theme Mode"
            value={form.defaultTheme}
            onChange={(defaultTheme) => {
              setForm({ ...form, defaultTheme });
              setTheme(defaultTheme, { manual: false });
            }}
          />

          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-2.5">
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">Default Course Completion Rules</p>
            <p className="text-[11px] text-slate-500">
              Applies to courses configured to inherit organization completion rules. Course-level progress and assessment results are tracked separately.
            </p>
            <div className="flex flex-wrap gap-4 pt-1">
              <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.completionPolicy?.require_all_required_lessons !== false}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      completionPolicy: {
                        ...(form.completionPolicy || {}),
                        require_all_required_lessons: e.target.checked
                      }
                    })
                  }
                />
                Require all required lessons to complete
              </label>
              <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(form.completionPolicy?.require_assessment_pass)}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      completionPolicy: {
                        ...(form.completionPolicy || {}),
                        require_assessment_pass: e.target.checked
                      }
                    })
                  }
                />
                Require passing assessment(s) to complete course
              </label>
            </div>
          </div>

          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">Compliance Data Retention Rules</p>
                <p className="text-[11px] text-slate-500">
                  Configure retention windows (days). Enforcement clears read notifications and archived learning events older than threshold.
                </p>
              </div>
              <button
                type="button"
                className="btn-secondary text-xs py-1 px-2.5"
                onClick={async () => {
                  try {
                    const res = await api.post('/compliance/retention/run', {});
                    addToast({
                      title: 'Retention enforced',
                      message: `Removed ${res.data?.notificationsDeleted ?? 0} old notification(s) & ${res.data?.learningEventsDeleted ?? 0} learning event(s).`,
                      type: 'success'
                    });
                  } catch (err) {
                    addToast({ title: 'Retention failed', message: err.message, type: 'error' });
                  }
                }}
              >
                Run Retention Cleanup
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              <div>
                <label className="block text-[11px] font-semibold mb-1">Audit Log Retention (Days)</label>
                <input
                  type="number"
                  min={30}
                  placeholder="e.g. 365"
                  className="input-field text-xs"
                  value={form.retentionPolicy?.audit_log_days ?? ''}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      retentionPolicy: { ...(form.retentionPolicy || {}), audit_log_days: e.target.value }
                    })
                  }
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Read Notifications (Days, min 7)</label>
                <input
                  type="number"
                  min={7}
                  placeholder="e.g. 90"
                  className="input-field text-xs"
                  value={form.retentionPolicy?.notification_days ?? ''}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      retentionPolicy: { ...(form.retentionPolicy || {}), notification_days: e.target.value }
                    })
                  }
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Learning Events (Days, min 30)</label>
                <input
                  type="number"
                  min={30}
                  placeholder="e.g. 365"
                  className="input-field text-xs"
                  value={form.retentionPolicy?.learning_event_days ?? ''}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      retentionPolicy: { ...(form.retentionPolicy || {}), learning_event_days: e.target.value }
                    })
                  }
                />
              </div>
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <button type="submit" className="btn-primary" disabled={saveMut.isPending}>
              {saveMut.isPending ? 'Saving...' : t('save', 'Save Organization Branding')}
            </button>
          </div>
        </form>

        <BrandLivePreview
          name={form.name || 'Organization'}
          subtitle="Tenant Admin"
          logoUrl={form.logoUrl}
          primaryColor={form.primaryColor}
          secondaryColor={form.secondaryColor}
          fallbackInitials="OR"
          description="Changes apply across your workspace logo, sidebar, navigation accents, KPI icons, role badges, profile badge, converted dates, translations, and active Light/Dark theme."
        />
      </div>

      {/* Custom Domains & Verification */}
      <div className="card p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold flex items-center gap-2">
            <Globe className="w-4 h-4 text-brand" /> {t('customDomainsTitle', 'Custom Domains & Host Routing')}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Attach custom domains (e.g. <code>learn.yourcompany.com</code>), verify ownership with the TXT token, and enable domain-based tenant resolution.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (newDomain.trim()) addDomainMut.mutate(newDomain.trim());
          }}
          className="flex flex-wrap gap-2"
        >
          <input
            className="input-field flex-1 min-w-[240px]"
            required
            placeholder="learn.acme-corp.com"
            value={newDomain}
            onChange={(e) => setNewDomain(e.target.value)}
          />
          <button type="submit" className="btn-primary" disabled={addDomainMut.isPending}>
            <Plus className="w-4 h-4" /> Add Custom Domain
          </button>
        </form>

        <div className="space-y-2">
          {(domainsQuery.data?.data || []).length === 0 ? (
            <p className="text-xs text-slate-500 py-2">No custom domains configured yet.</p>
          ) : (
            (domainsQuery.data?.data || []).map((dom) => (
              <div
                key={dom.id}
                className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm text-slate-900 dark:text-white">{dom.domain}</span>
                    <StatusBadge status={dom.is_verified ? 'active' : 'pending_approval'} />
                  </div>
                  <p className="text-slate-500 flex items-center gap-1.5">
                    DNS TXT Token: <code className="font-mono bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">{dom.verification_token}</code>
                    <button type="button" onClick={() => copyToken(dom.verification_token)} className="text-brand hover:underline inline-flex items-center gap-0.5">
                      <Copy className="w-3 h-3" /> Copy
                    </button>
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {!dom.is_verified && (
                    <button
                      type="button"
                      className="btn-secondary text-xs py-1.5 px-3 text-emerald-600"
                      onClick={() => verifyDomainMut.mutate(dom.id)}
                      disabled={verifyDomainMut.isPending}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Verify Domain
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn-secondary text-xs py-1.5 px-2.5 text-rose-600"
                    onClick={() => deleteDomainMut.mutate(dom.id)}
                    aria-label={`Delete domain ${dom.domain}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

export function OrgStructurePage() {
  const qc = useQueryClient();
  const addToast = useAppStore((s) => s.addToast);
  const { terminology } = useAuthContext();
  const { t, timezone } = useI18n();

  const q = useQuery({ queryKey: ['org', 'hierarchy'], queryFn: () => api.get('/departments/hierarchy') });
  const usersQuery = useQuery({ queryKey: ['org', 'users'], queryFn: () => api.get('/users') });

  const [activeTab, setActiveTab] = useState('units');
  const [unitForm, setUnitForm] = useState({ name: '', unitType: 'subsidiary', code: '', parentUnitId: '' });
  const [locForm, setLocForm] = useState({ name: '', code: '', orgUnitId: '', address: '', city: '', country: '', timezone: timezone || 'UTC' });
  const [deptForm, setDeptForm] = useState({ name: '', code: '', parentDepartmentId: '', orgUnitId: '', locationId: '', headMembershipId: '' });
  const [teamForm, setTeamForm] = useState({ name: '', departmentId: '', leadMembershipId: '', description: '' });
  const [groupForm, setGroupForm] = useState({ name: '', groupType: 'learning_group', departmentId: '', teamId: '', description: '' });
  const [groupModal, setGroupModal] = useState(null);
  const [memberToAdd, setMemberToAdd] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['org', 'hierarchy'] });
    qc.invalidateQueries({ queryKey: ['org', 'departments'] });
    qc.invalidateQueries({ queryKey: ['org', 'users'] });
  };

  const unitMut = useMutation({
    mutationFn: (p) => api.post('/departments/units', p),
    onSuccess: () => {
      invalidate();
      setUnitForm({ name: '', unitType: 'subsidiary', code: '', parentUnitId: '' });
      addToast({ title: 'Organizational Unit created', message: 'Hierarchy updated.', type: 'success' });
    },
    onError: (err) => addToast({ title: 'Error', message: err.message, type: 'error' })
  });

  const locMut = useMutation({
    mutationFn: (p) => api.post('/departments/locations', p),
    onSuccess: () => {
      invalidate();
      setLocForm({ name: '', code: '', orgUnitId: '', address: '', city: '', country: '', timezone: timezone || 'UTC' });
      addToast({ title: 'Location created', message: 'Site added to hierarchy.', type: 'success' });
    },
    onError: (err) => addToast({ title: 'Error', message: err.message, type: 'error' })
  });

  const deptMut = useMutation({
    mutationFn: (p) => api.post('/departments', p),
    onSuccess: () => {
      invalidate();
      setDeptForm({ name: '', code: '', parentDepartmentId: '', orgUnitId: '', locationId: '', headMembershipId: '' });
      addToast({ title: `${terminology.department} created`, message: 'Hierarchy updated.', type: 'success' });
    },
    onError: (err) => addToast({ title: 'Error', message: err.message, type: 'error' })
  });

  const teamMut = useMutation({
    mutationFn: (p) => api.post('/departments/teams', p),
    onSuccess: () => {
      invalidate();
      setTeamForm({ name: '', departmentId: '', leadMembershipId: '', description: '' });
      addToast({ title: 'Team created', message: 'Team added to department.', type: 'success' });
    },
    onError: (err) => addToast({ title: 'Error', message: err.message, type: 'error' })
  });

  const groupMut = useMutation({
    mutationFn: (p) => api.post('/departments/groups', p),
    onSuccess: () => {
      invalidate();
      setGroupForm({ name: '', groupType: 'learning_group', departmentId: '', teamId: '', description: '' });
      addToast({ title: 'Group created', message: 'Learning group added.', type: 'success' });
    },
    onError: (err) => addToast({ title: 'Error', message: err.message, type: 'error' })
  });

  const addMemberMut = useMutation({
    mutationFn: ({ groupId, membershipId }) => api.post(`/departments/groups/${groupId}/members`, { membershipId }),
    onSuccess: () => {
      invalidate();
      setMemberToAdd('');
      addToast({ title: 'Member added', message: 'Added to group.', type: 'success' });
    },
    onError: (err) => addToast({ title: 'Error', message: err.message, type: 'error' })
  });

  const removeMemberMut = useMutation({
    mutationFn: ({ groupId, membershipId }) => api.delete(`/departments/groups/${groupId}/members/${membershipId}`),
    onSuccess: () => {
      invalidate();
      addToast({ title: 'Member removed', message: 'Removed from group.', type: 'info' });
    }
  });

  const deleteCategoryMut = useMutation({
    mutationFn: ({ endpoint }) => api.delete(endpoint),
    onSuccess: (_res, variables) => {
      invalidate();
      if (groupModal && groupModal.id === variables.id) {
        setGroupModal(null);
      }
      setDeleteTarget(null);
      addToast({
        title: `${variables.categoryLabel} deleted`,
        message: `"${variables.name}" has been removed.`,
        type: 'info'
      });
    },
    onError: (err) => addToast({ title: 'Delete failed', message: err.message, type: 'error' })
  });

  const renderDeleteControl = (categoryLabel, endpoint, row) => (
    <button
      type="button"
      className="btn-secondary text-xs text-rose-600 py-1 px-2.5 inline-flex items-center gap-1"
      onClick={() => setDeleteTarget({ categoryLabel, endpoint, id: row.id, name: row.name })}
      title={`Delete ${categoryLabel}`}
    >
      <Trash2 className="w-3.5 h-3.5" /> Delete
    </button>
  );

  const tzOptions = useMemo(() => getTimezoneOptionsWithOffsets(timezone), [timezone]);

  if (q.isLoading) return <LoadingSkeleton rows={5} />;

  const orgUnits = q.data?.orgUnits || [];
  const locations = q.data?.locations || [];
  const departments = q.data?.departments || [];
  const teams = q.data?.teams || [];
  const groups = q.data?.groups || [];
  const groupMembers = q.data?.groupMembers || [];
  const users = usersQuery.data?.data || [];

  const unitMap = new Map(orgUnits.map((u) => [u.id, u]));
  const locMap = new Map(locations.map((l) => [l.id, l]));
  const deptMap = new Map(departments.map((d) => [d.id, d]));
  const userMap = new Map(users.map((u) => [u.membership_id, u]));

  const tabs = [
    { id: 'units', label: `Org Units (${orgUnits.length})`, icon: Layers },
    { id: 'locations', label: `Locations (${locations.length})`, icon: MapPin },
    { id: 'departments', label: `${terminology.departments} (${departments.length})`, icon: Building },
    { id: 'teams', label: `Teams (${teams.length})`, icon: Users },
    { id: 'groups', label: `Groups (${groups.length})`, icon: UserPlus }
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">{t('orgHierarchyTitle', 'Organizational Hierarchy & Groups')}</h1>
        <p className="text-sm text-slate-500">
          {t('orgHierarchySubtitle', 'Manage subsidiaries, campuses, branches, locations, departments, teams, and learning groups.')}
        </p>
      </div>

      {/* Hierarchy Section Tabs */}
      <div className="flex flex-wrap gap-2">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              style={active ? { backgroundColor: 'var(--brand-primary, #2563eb)' } : undefined}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition ${
                active
                  ? 'text-white shadow-sm'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {activeTab === 'units' && (
        <div className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              unitMut.mutate({ ...unitForm, parentUnitId: unitForm.parentUnitId || null });
            }}
            className="card p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
          >
            <div>
              <label className="block text-xs font-semibold mb-1">Unit Type</label>
              <select className="input-field" value={unitForm.unitType} onChange={(e) => setUnitForm({ ...unitForm, unitType: e.target.value })}>
                <option value="subsidiary">Subsidiary</option>
                <option value="campus">Campus</option>
                <option value="branch">Branch</option>
                <option value="division">Division</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Unit Name</label>
              <input className="input-field" required placeholder="North America Campus" value={unitForm.name} onChange={(e) => setUnitForm({ ...unitForm, name: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Code</label>
              <input className="input-field" placeholder="NA-01" value={unitForm.code} onChange={(e) => setUnitForm({ ...unitForm, code: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Parent Unit (Optional)</label>
              <select className="input-field" value={unitForm.parentUnitId} onChange={(e) => setUnitForm({ ...unitForm, parentUnitId: e.target.value })}>
                <option value="">Root Unit</option>
                {orgUnits.map((u) => <option key={u.id} value={u.id}>{u.name} ({u.unit_type})</option>)}
              </select>
            </div>
            <button type="submit" disabled={unitMut.isPending} className="btn-primary">
              {unitMut.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {unitMut.isPending ? 'Creating...' : 'Create Unit'}
            </button>
          </form>

          <DataTable
            data={orgUnits}
            searchPlaceholder="Search subsidiaries, campuses, branches..."
            columns={[
              { key: 'name', label: 'Unit Name' },
              { key: 'unit_type', label: 'Type', render: (r) => <span className="capitalize badge-brand-secondary px-2 py-0.5 rounded-full text-xs border">{r.unit_type}</span> },
              { key: 'code', label: 'Code', render: (r) => r.code || '—' },
              { key: 'parent_unit_id', label: 'Parent Unit', render: (r) => unitMap.get(r.parent_unit_id)?.name || 'Root' },
              { key: 'is_active', label: 'Status', render: (r) => <StatusBadge status={r.is_active ? 'active' : 'inactive'} /> },
              {
                key: 'actions',
                label: 'Controls',
                sortable: false,
                render: (r) => renderDeleteControl('Org Unit', `/departments/units/${r.id}`, r)
              }
            ]}
          />
        </div>
      )}

      {activeTab === 'locations' && (
        <div className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              locMut.mutate({ ...locForm, orgUnitId: locForm.orgUnitId || null });
            }}
            className="card p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end"
          >
            <div>
              <label className="block text-xs font-semibold mb-1">Location Name</label>
              <input className="input-field" required placeholder="HQ Building A" value={locForm.name} onChange={(e) => setLocForm({ ...locForm, name: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Code</label>
              <input className="input-field" placeholder="LOC-HQ" value={locForm.code} onChange={(e) => setLocForm({ ...locForm, code: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Org Unit (Optional)</label>
              <select className="input-field" value={locForm.orgUnitId} onChange={(e) => setLocForm({ ...locForm, orgUnitId: e.target.value })}>
                <option value="">None</option>
                {orgUnits.map((u) => <option key={u.id} value={u.id}>{u.name} ({u.unit_type})</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Location Timezone</label>
              <select className="input-field" value={locForm.timezone} onChange={(e) => setLocForm({ ...locForm, timezone: e.target.value })}>
                {tzOptions.map((tz) => <option key={tz.value} value={tz.value}>{tz.displayLabel}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">City</label>
              <input className="input-field" placeholder="Bengaluru" value={locForm.city} onChange={(e) => setLocForm({ ...locForm, city: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Country</label>
              <input className="input-field" placeholder="India" value={locForm.country} onChange={(e) => setLocForm({ ...locForm, country: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Address</label>
              <input className="input-field" placeholder="Street address" value={locForm.address} onChange={(e) => setLocForm({ ...locForm, address: e.target.value })} />
            </div>
            <button type="submit" disabled={locMut.isPending} className="btn-primary">
              {locMut.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {locMut.isPending ? 'Creating...' : 'Create Location'}
            </button>
          </form>

          <DataTable
            data={locations}
            searchPlaceholder="Search locations..."
            columns={[
              { key: 'name', label: 'Location' },
              { key: 'code', label: 'Code', render: (r) => r.code || '—' },
              { key: 'org_unit_id', label: 'Org Unit', render: (r) => unitMap.get(r.org_unit_id)?.name || '—' },
              { key: 'city', label: 'City / Country', render: (r) => [r.city, r.country].filter(Boolean).join(', ') || '—' },
              { key: 'timezone', label: 'Timezone' },
              { key: 'is_active', label: 'Status', render: (r) => <StatusBadge status={r.is_active ? 'active' : 'inactive'} /> },
              {
                key: 'actions',
                label: 'Controls',
                sortable: false,
                render: (r) => renderDeleteControl('Location', `/departments/locations/${r.id}`, r)
              }
            ]}
          />
        </div>
      )}

      {activeTab === 'departments' && (
        <div className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              deptMut.mutate({
                name: deptForm.name,
                code: deptForm.code || undefined,
                parentDepartmentId: deptForm.parentDepartmentId || null,
                orgUnitId: deptForm.orgUnitId || null,
                locationId: deptForm.locationId || null,
                headMembershipId: deptForm.headMembershipId || null
              });
            }}
            className="card p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end"
          >
            <div>
              <label className="block text-xs font-semibold mb-1">{terminology.department} Name</label>
              <input className="input-field" required placeholder="Engineering" value={deptForm.name} onChange={(e) => setDeptForm({ ...deptForm, name: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Code</label>
              <input className="input-field" placeholder="ENG" value={deptForm.code} onChange={(e) => setDeptForm({ ...deptForm, code: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Parent {terminology.department}</label>
              <select className="input-field" value={deptForm.parentDepartmentId} onChange={(e) => setDeptForm({ ...deptForm, parentDepartmentId: e.target.value })}>
                <option value="">Top-Level</option>
                {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Org Unit</label>
              <select className="input-field" value={deptForm.orgUnitId} onChange={(e) => setDeptForm({ ...deptForm, orgUnitId: e.target.value })}>
                <option value="">None</option>
                {orgUnits.map((u) => <option key={u.id} value={u.id}>{u.name} ({u.unit_type})</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Location</label>
              <select className="input-field" value={deptForm.locationId} onChange={(e) => setDeptForm({ ...deptForm, locationId: e.target.value })}>
                <option value="">None</option>
                {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Department Head</label>
              <select className="input-field" value={deptForm.headMembershipId} onChange={(e) => setDeptForm({ ...deptForm, headMembershipId: e.target.value })}>
                <option value="">Unassigned</option>
                {users.map((u) => <option key={u.membership_id} value={u.membership_id}>{u.full_name}</option>)}
              </select>
            </div>
            <button type="submit" disabled={deptMut.isPending} className="btn-primary lg:col-span-2">
              {deptMut.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {deptMut.isPending ? 'Creating...' : `Create ${terminology.department}`}
            </button>
          </form>

          <DataTable
            data={departments}
            searchPlaceholder={`Search ${terminology.departments.toLowerCase()}...`}
            columns={[
              { key: 'name', label: terminology.department },
              { key: 'code', label: 'Code', render: (r) => r.code || '—' },
              { key: 'parent_department_id', label: 'Parent', render: (r) => deptMap.get(r.parent_department_id)?.name || 'Top-Level' },
              { key: 'org_unit_id', label: 'Org Unit', render: (r) => unitMap.get(r.org_unit_id)?.name || '—' },
              { key: 'location_id', label: 'Location', render: (r) => locMap.get(r.location_id)?.name || '—' },
              { key: 'is_active', label: 'Status', render: (r) => <StatusBadge status={r.is_active ? 'active' : 'inactive'} /> },
              {
                key: 'actions',
                label: 'Controls',
                sortable: false,
                render: (r) => renderDeleteControl(terminology.department, `/departments/${r.id}`, r)
              }
            ]}
          />
        </div>
      )}

      {activeTab === 'teams' && (
        <div className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              teamMut.mutate({
                name: teamForm.name,
                departmentId: teamForm.departmentId || null,
                leadMembershipId: teamForm.leadMembershipId || null,
                description: teamForm.description || null
              });
            }}
            className="card p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
          >
            <div>
              <label className="block text-xs font-semibold mb-1">Team Name</label>
              <input className="input-field" required placeholder="Platform Security Team" value={teamForm.name} onChange={(e) => setTeamForm({ ...teamForm, name: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">{terminology.department}</label>
              <select className="input-field" value={teamForm.departmentId} onChange={(e) => setTeamForm({ ...teamForm, departmentId: e.target.value })}>
                <option value="">None</option>
                {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Team Lead</label>
              <select className="input-field" value={teamForm.leadMembershipId} onChange={(e) => setTeamForm({ ...teamForm, leadMembershipId: e.target.value })}>
                <option value="">Unassigned</option>
                {users.map((u) => <option key={u.membership_id} value={u.membership_id}>{u.full_name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Description</label>
              <input className="input-field" placeholder="Team focus..." value={teamForm.description} onChange={(e) => setTeamForm({ ...teamForm, description: e.target.value })} />
            </div>
            <button type="submit" disabled={teamMut.isPending} className="btn-primary">
              {teamMut.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {teamMut.isPending ? 'Creating...' : 'Create Team'}
            </button>
          </form>

          <DataTable
            data={teams}
            searchPlaceholder="Search teams..."
            columns={[
              { key: 'name', label: 'Team' },
              { key: 'department_id', label: terminology.department, render: (r) => deptMap.get(r.department_id)?.name || '—' },
              { key: 'lead_membership_id', label: 'Team Lead', render: (r) => userMap.get(r.lead_membership_id)?.full_name || '—' },
              { key: 'description', label: 'Description', render: (r) => r.description || '—' },
              { key: 'is_active', label: 'Status', render: (r) => <StatusBadge status={r.is_active ? 'active' : 'inactive'} /> },
              {
                key: 'actions',
                label: 'Controls',
                sortable: false,
                render: (r) => renderDeleteControl('Team', `/departments/teams/${r.id}`, r)
              }
            ]}
          />
        </div>
      )}

      {activeTab === 'groups' && (
        <div className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              groupMut.mutate({
                name: groupForm.name,
                groupType: groupForm.groupType,
                departmentId: groupForm.departmentId || null,
                teamId: groupForm.teamId || null,
                description: groupForm.description || null
              });
            }}
            className="card p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
          >
            <div>
              <label className="block text-xs font-semibold mb-1">Group Name</label>
              <input className="input-field" required placeholder="Q4 Onboarding Cohort" value={groupForm.name} onChange={(e) => setGroupForm({ ...groupForm, name: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Group Type</label>
              <select className="input-field" value={groupForm.groupType} onChange={(e) => setGroupForm({ ...groupForm, groupType: e.target.value })}>
                <option value="learning_group">Learning Group</option>
                <option value="cohort">Cohort</option>
                <option value="compliance_group">Compliance Group</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">{terminology.department}</label>
              <select className="input-field" value={groupForm.departmentId} onChange={(e) => setGroupForm({ ...groupForm, departmentId: e.target.value })}>
                <option value="">All</option>
                {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Team</label>
              <select className="input-field" value={groupForm.teamId} onChange={(e) => setGroupForm({ ...groupForm, teamId: e.target.value })}>
                <option value="">None</option>
                {teams.map((tm) => <option key={tm.id} value={tm.id}>{tm.name}</option>)}
              </select>
            </div>
            <button type="submit" disabled={groupMut.isPending} className="btn-primary">
              {groupMut.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {groupMut.isPending ? 'Creating...' : 'Create Group'}
            </button>
          </form>

          <DataTable
            data={groups}
            searchPlaceholder="Search groups & cohorts..."
            columns={[
              { key: 'name', label: 'Group Name' },
              { key: 'group_type', label: 'Type', render: (r) => <span className="capitalize">{String(r.group_type).replace(/_/g, ' ')}</span> },
              {
                key: 'members',
                label: 'Members',
                sortable: false,
                render: (r) => groupMembers.filter((gm) => gm.group_id === r.id).length
              },
              {
                key: 'actions',
                label: 'Controls',
                sortable: false,
                render: (r) => (
                  <div className="flex flex-wrap items-center gap-2">
                    <button type="button" className="btn-secondary text-xs py-1 px-2.5" onClick={() => setGroupModal(r)}>
                      Manage Members
                    </button>
                    {renderDeleteControl('Group', `/departments/groups/${r.id}`, r)}
                  </div>
                )
              }
            ]}
          />
        </div>
      )}

      <Modal open={Boolean(groupModal)} onClose={() => setGroupModal(null)} title={`Group Members — ${groupModal?.name || ''}`}>
        {groupModal && (() => {
          const currentMembers = groupMembers.filter((gm) => gm.group_id === groupModal.id);
          const currentIds = new Set(currentMembers.map((gm) => gm.membership_id));
          return (
            <div className="space-y-4">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (memberToAdd) addMemberMut.mutate({ groupId: groupModal.id, membershipId: memberToAdd });
                }}
                className="flex gap-2"
              >
                <select className="input-field flex-1" value={memberToAdd} onChange={(e) => setMemberToAdd(e.target.value)}>
                  <option value="">Select member to add...</option>
                  {users.filter((u) => !currentIds.has(u.membership_id)).map((u) => (
                    <option key={u.membership_id} value={u.membership_id}>{u.full_name} ({u.email})</option>
                  ))}
                </select>
                <button type="submit" disabled={!memberToAdd || addMemberMut.isPending} className="btn-primary text-xs">
                  {addMemberMut.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {addMemberMut.isPending ? 'Adding...' : 'Add'}
                </button>
              </form>

              <div className="space-y-2 max-h-64 overflow-y-auto">
                {currentMembers.length === 0 ? (
                  <p className="text-xs text-slate-500 text-center py-4">No members in this group yet.</p>
                ) : (
                  currentMembers.map((gm) => {
                    const u = userMap.get(gm.membership_id);
                    return (
                      <div key={gm.id} className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 text-xs">
                        <div>
                          <p className="font-semibold text-slate-900 dark:text-white">{u?.full_name || gm.membership_id}</p>
                          <p className="text-slate-500">{u?.email || gm.role_in_group}</p>
                        </div>
                        <button
                          type="button"
                          disabled={removeMemberMut.isPending}
                          className="btn-secondary text-xs text-rose-600 py-1 px-2"
                          onClick={() => removeMemberMut.mutate({ groupId: groupModal.id, membershipId: gm.membership_id })}
                        >
                          Remove
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          );
        })()}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && deleteCategoryMut.mutate(deleteTarget)}
        loading={deleteCategoryMut.isPending}
        title={`Delete ${deleteTarget?.categoryLabel || 'Item'}`}
        message={`Permanently delete "${deleteTarget?.name || ''}"? Assigned members or child records will be unlinked automatically.`}
        confirmLabel="Delete"
      />
    </div>
  );
}

export function UsersDirectoryPage() {
  const qc = useQueryClient();
  const addToast = useAppStore((s) => s.addToast);
  const { terminology, activeMembership, hasPermission } = useAuthContext();
  const [openCreate, setOpenCreate] = useState(false);
  const [openBulk, setOpenBulk] = useState(false);
  const [excelFile, setExcelFile] = useState(null);
  const [exportingExcel, setExportingExcel] = useState(false);
  const [removeTarget, setRemoveTarget] = useState(null);
  const [roleModalUser, setRoleModalUser] = useState(null);
  const [editUserTarget, setEditUserTarget] = useState(null);
  const [selectedRoleToAssign, setSelectedRoleToAssign] = useState('');
  const [form, setForm] = useState({ email: '', fullName: '', password: '', jobTitle: '', departmentId: '', managerMembershipId: '', roleId: '', isOrgAdmin: false });

  const usersQuery = useQuery({ queryKey: ['org', 'users'], queryFn: () => api.get('/users') });
  const deptsQuery = useQuery({ queryKey: ['org', 'depts'], queryFn: () => api.get('/departments') });
  const rolesQuery = useQuery({
    queryKey: ['org', 'roles'],
    queryFn: () => api.get('/roles'),
    enabled: hasPermission('roles', 'view')
  });

  const rolesList = rolesQuery.data?.data || [];
  const defaultLearnerRole = rolesList.find((r) => r.slug === 'learner');

  const handleExportExcel = async () => {
    setExportingExcel(true);
    try {
      const res = await apiRequest('/users/export-excel', { method: 'GET', rawResponse: true });
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', 'users_export.xlsx');
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      addToast({ title: 'Excel exported', message: 'Downloaded users_export.xlsx', type: 'success' });
    } catch (err) {
      addToast({ title: 'Export failed', message: err.message, type: 'error' });
    } finally {
      setExportingExcel(false);
    }
  };

  const createMut = useMutation({
    mutationFn: (p) =>
      api.post('/users/create', {
        email: p.email,
        fullName: p.fullName,
        password: p.password,
        jobTitle: p.jobTitle || undefined,
        departmentId: p.departmentId || null,
        managerMembershipId: p.managerMembershipId || null,
        roleIds: p.roleId ? [p.roleId] : defaultLearnerRole && !p.isOrgAdmin ? [defaultLearnerRole.id] : [],
        isOrgAdmin: Boolean(p.isOrgAdmin)
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['org', 'users'] });
      qc.invalidateQueries({ queryKey: ['org', 'roles'] });
      setOpenCreate(false);
      setForm({ email: '', fullName: '', password: '', jobTitle: '', departmentId: '', managerMembershipId: '', roleId: '', isOrgAdmin: false });
      addToast({ title: 'User created', message: 'Added to organization directory with assigned role.', type: 'success' });
    },
    onError: (err) => addToast({ title: 'Failed', message: err.message, type: 'error' })
  });

  const updateUserMut = useMutation({
    mutationFn: ({ id, ...payload }) => api.patch(`/users/${id}`, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['org', 'users'] });
      setEditUserTarget(null);
      addToast({ title: 'User updated', message: 'Profile and reporting manager saved.', type: 'success' });
    },
    onError: (err) => addToast({ title: 'Update failed', message: err.message, type: 'error' })
  });

  const bulkMut = useMutation({
    mutationFn: (file) => {
      const fd = new FormData();
      fd.append('file', file);
      return api.post('/users/bulk-import', fd);
    },
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['org', 'users'] });
      qc.invalidateQueries({ queryKey: ['org', 'roles'] });
      setOpenBulk(false);
      setExcelFile(null);
      addToast({ title: 'Excel import complete', message: `Imported ${res.importedCount ?? 0} user(s).`, type: 'success' });
    },
    onError: (err) => addToast({ title: 'Excel import failed', message: err.message, type: 'error' })
  });

  const removeUserMut = useMutation({
    mutationFn: (membershipId) => api.delete(`/users/${membershipId}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['org', 'users'] });
      qc.invalidateQueries({ queryKey: ['org', 'roles'] });
      setRemoveTarget(null);
      addToast({ title: 'User removed', message: 'User removed from organization.', type: 'info' });
    },
    onError: (err) => addToast({ title: 'Remove failed', message: err.message, type: 'error' })
  });

  const quickAssignRoleMut = useMutation({
    mutationFn: ({ membershipId, roleId }) => api.post('/roles/assign', { membershipId, roleId }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['org', 'users'] });
      qc.invalidateQueries({ queryKey: ['org', 'roles'] });
      setRoleModalUser(null);
      setSelectedRoleToAssign('');
      addToast({ title: 'Role assigned', message: 'User permissions updated.', type: 'success' });
    },
    onError: (err) => addToast({ title: 'Assign failed', message: err.message, type: 'error' })
  });

  const revokeRoleMut = useMutation({
    mutationFn: ({ membershipId, assignmentId }) => api.delete(`/users/${membershipId}/roles/${assignmentId}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['org', 'users'] });
      qc.invalidateQueries({ queryKey: ['org', 'roles'] });
      setRoleModalUser(null);
      addToast({ title: 'Role removed', type: 'info' });
    },
    onError: (err) => addToast({ title: 'Revoke failed', message: err.message, type: 'error' })
  });

  if (usersQuery.isLoading) return <LoadingSkeleton rows={6} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Users & Workforce Directory</h1>
          <p className="text-sm text-slate-500">Create, bulk import, assign roles, and manage organizational members.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={exportingExcel}
            className="btn-secondary"
            onClick={handleExportExcel}
          >
            {exportingExcel ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            {exportingExcel ? 'Exporting...' : 'Export Excel'}
          </button>
          <button type="button" className="btn-secondary" onClick={() => setOpenBulk(true)}>
            <Upload className="w-4 h-4" /> Import Excel
          </button>
          <button
            type="button"
            className="btn-primary"
            onClick={() => {
              setForm({
                email: '',
                fullName: '',
                password: '',
                jobTitle: '',
                departmentId: '',
                managerMembershipId: '',
                roleId: defaultLearnerRole?.id || '',
                isOrgAdmin: false
              });
              setOpenCreate(true);
            }}
          >
            <Plus className="w-4 h-4" /> Add User
          </button>
        </div>
      </div>

      <DataTable
        data={usersQuery.data?.data || []}
        searchPlaceholder="Search by name, email, or code..."
        columns={[
          { key: 'full_name', label: 'Name', render: (r) => <div><p className="font-semibold">{r.full_name}</p><p className="text-xs text-slate-500">{r.email}</p></div> },
          { key: 'department_name', label: terminology.department, render: (r) => r.department_name || '—' },
          { key: 'manager_name', label: 'Reporting Manager', render: (r) => r.manager_name || '—' },
          { key: 'job_title', label: 'Title', render: (r) => r.job_title || '—' },
          {
            key: 'roles',
            label: 'Assigned Roles',
            sortable: false,
            render: (r) => (
              <div className="flex flex-wrap gap-1">
                {r.is_org_admin && <span className="px-2 py-0.5 text-[11px] rounded bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">Tenant Admin</span>}
                {(r.roles || []).map((role) => (
                  <span key={role.assignmentId} className="px-2 py-0.5 text-[11px] rounded bg-slate-100 dark:bg-slate-800">{role.roleName}</span>
                ))}
                {!r.is_org_admin && (!r.roles || r.roles.length === 0) && (
                  <span className="text-xs text-slate-400">No role assigned</span>
                )}
              </div>
            )
          },
          { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
          {
            key: 'actions',
            label: 'Actions',
            sortable: false,
            render: (r) => (
              <div className="flex flex-wrap items-center gap-1.5">
                {hasPermission('users', 'edit') && (
                  <button
                    type="button"
                    className="btn-secondary px-2 py-1 text-xs"
                    onClick={() =>
                      setEditUserTarget({
                        id: r.membership_id,
                        fullName: r.full_name,
                        jobTitle: r.job_title || '',
                        departmentId: r.primary_department_id || '',
                        managerMembershipId: r.manager_membership_id || '',
                        status: r.status || 'active'
                      })
                    }
                    title="Edit user details & reporting manager"
                  >
                    <Pencil className="w-3.5 h-3.5" /> Edit
                  </button>
                )}
                {hasPermission('roles', 'manage') && (
                  <button
                    type="button"
                    className="btn-secondary px-2 py-1 text-xs"
                    onClick={() => {
                      setRoleModalUser(r);
                      setSelectedRoleToAssign(defaultLearnerRole?.id || '');
                    }}
                    title="Manage user roles"
                  >
                    <Shield className="w-3.5 h-3.5" /> Roles
                  </button>
                )}
                {hasPermission('users', 'delete') && r.membership_id !== activeMembership?.id && (
                  <button
                    type="button"
                    className="btn-secondary px-2 py-1 text-xs text-rose-600"
                    onClick={() => setRemoveTarget(r)}
                    title={`Remove ${r.full_name}`}
                    aria-label={`Remove ${r.full_name}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Remove
                  </button>
                )}
              </div>
            )
          }
        ]}
      />

      <Modal open={openCreate} onClose={() => setOpenCreate(false)} title="Add User">
        <form onSubmit={(e) => { e.preventDefault(); createMut.mutate(form); }} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold mb-1">Full Name <span className="text-rose-500">*</span></label>
            <input className="input-field" required placeholder="e.g. Jordan Lee" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Email Address <span className="text-rose-500">*</span></label>
            <input type="email" className="input-field" required placeholder="name@organization.com" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Initial Password (min 8 chars) <span className="text-rose-500">*</span></label>
            <PasswordInput required minLength={8} placeholder="Enter temporary or initial password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Job Title (Optional)</label>
              <input className="input-field" placeholder="e.g. Security Analyst" value={form.jobTitle} onChange={(e) => setForm({ ...form, jobTitle: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">{terminology.department} (Optional)</label>
              <select className="input-field" value={form.departmentId} onChange={(e) => setForm({ ...form, departmentId: e.target.value })}>
                <option value="">No {terminology.department}</option>
                {(deptsQuery.data?.data || []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Reporting Manager (Optional)</label>
              <select className="input-field" value={form.managerMembershipId} onChange={(e) => setForm({ ...form, managerMembershipId: e.target.value })}>
                <option value="">No reporting manager</option>
                {(usersQuery.data?.data || []).map((u) => (
                  <option key={u.membership_id} value={u.membership_id}>{u.full_name}</option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Role <span className="text-rose-500">*</span></label>
            <select
              className="input-field"
              value={form.roleId}
              onChange={(e) => setForm({ ...form, roleId: e.target.value })}
              required={!form.isOrgAdmin && rolesList.length > 0}
            >
              <option value="">{defaultLearnerRole ? `Default (${defaultLearnerRole.name})` : 'Select role...'}</option>
              {rolesList.map((role) => (
                <option key={role.id} value={role.id}>{role.name}</option>
              ))}
            </select>
          </div>
          <label className="flex items-center gap-2 text-xs font-medium cursor-pointer pt-0.5">
            <input type="checkbox" checked={form.isOrgAdmin} onChange={(e) => setForm({ ...form, isOrgAdmin: e.target.checked })} />
            Grant Tenant Administrator privileges
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn-secondary" onClick={() => setOpenCreate(false)}>Cancel</button>
            <button type="submit" disabled={createMut.isPending} className="btn-primary">
              {createMut.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {createMut.isPending ? 'Creating User...' : 'Create User'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(editUserTarget)} onClose={() => setEditUserTarget(null)} title={`Edit Member — ${editUserTarget?.fullName || ''}`}>
        {editUserTarget && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateUserMut.mutate({
                id: editUserTarget.id,
                jobTitle: editUserTarget.jobTitle || null,
                departmentId: editUserTarget.departmentId || null,
                managerMembershipId: editUserTarget.managerMembershipId || null,
                status: editUserTarget.status
              });
            }}
            className="space-y-3.5"
          >
            <div>
              <label className="block text-xs font-semibold mb-1">Job Title</label>
              <input className="input-field" value={editUserTarget.jobTitle} onChange={(e) => setEditUserTarget({ ...editUserTarget, jobTitle: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">{terminology.department}</label>
              <select className="input-field" value={editUserTarget.departmentId} onChange={(e) => setEditUserTarget({ ...editUserTarget, departmentId: e.target.value })}>
                <option value="">No {terminology.department}</option>
                {(deptsQuery.data?.data || []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Reporting Manager (For Escalations)</label>
              <select className="input-field" value={editUserTarget.managerMembershipId} onChange={(e) => setEditUserTarget({ ...editUserTarget, managerMembershipId: e.target.value })}>
                <option value="">No reporting manager</option>
                {(usersQuery.data?.data || [])
                  .filter((u) => u.membership_id !== editUserTarget.id)
                  .map((u) => <option key={u.membership_id} value={u.membership_id}>{u.full_name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Membership Status</label>
              <select className="input-field" value={editUserTarget.status} onChange={(e) => setEditUserTarget({ ...editUserTarget, status: e.target.value })}>
                <option value="active">Active</option>
                <option value="suspended">Suspended</option>
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className="btn-secondary" onClick={() => setEditUserTarget(null)}>Cancel</button>
              <button type="submit" disabled={updateUserMut.isPending} className="btn-primary">
                {updateUserMut.isPending ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      <Modal open={openBulk} onClose={() => { setOpenBulk(false); setExcelFile(null); }} title="Import Users from Excel" maxWidth="max-w-2xl">
        <div className="space-y-4">
          <p className="text-xs text-slate-500">
            Upload an Excel file (<code>.xlsx</code> or <code>.xls</code>) formatted with headers in the first row. Required: <code>email</code>, <code>fullName</code>. Omitted roles default to <code>Learner</code>.
          </p>

          <div className="rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden bg-slate-50/60 dark:bg-slate-900/50">
            <div className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              <span>Demo Upload Format (.xlsx / .xls)</span>
              <span className="text-slate-400 font-normal">First worksheet</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[11px] border-collapse">
                <thead>
                  <tr className="bg-emerald-50/80 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200 border-b border-slate-200 dark:border-slate-700">
                    <th className="px-2.5 py-1.5 font-semibold border-r border-slate-200 dark:border-slate-700">email *</th>
                    <th className="px-2.5 py-1.5 font-semibold border-r border-slate-200 dark:border-slate-700">fullName *</th>
                    <th className="px-2.5 py-1.5 font-semibold border-r border-slate-200 dark:border-slate-700">jobTitle</th>
                    <th className="px-2.5 py-1.5 font-semibold border-r border-slate-200 dark:border-slate-700">role</th>
                    <th className="px-2.5 py-1.5 font-semibold">department</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 font-mono text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-950">
                  <tr>
                    <td className="px-2.5 py-1.5 border-r border-slate-200 dark:border-slate-800">alex.rivera@company.com</td>
                    <td className="px-2.5 py-1.5 border-r border-slate-200 dark:border-slate-800">Alex Rivera</td>
                    <td className="px-2.5 py-1.5 border-r border-slate-200 dark:border-slate-800">Security Analyst</td>
                    <td className="px-2.5 py-1.5 border-r border-slate-200 dark:border-slate-800">Learner</td>
                    <td className="px-2.5 py-1.5">Engineering</td>
                  </tr>
                  <tr>
                    <td className="px-2.5 py-1.5 border-r border-slate-200 dark:border-slate-800">jamie.chen@company.com</td>
                    <td className="px-2.5 py-1.5 border-r border-slate-200 dark:border-slate-800">Jamie Chen</td>
                    <td className="px-2.5 py-1.5 border-r border-slate-200 dark:border-slate-800">Lead Trainer</td>
                    <td className="px-2.5 py-1.5 border-r border-slate-200 dark:border-slate-800">Instructor / Trainer</td>
                    <td className="px-2.5 py-1.5">Security &amp; Compliance</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div className="px-3 py-1.5 border-t border-slate-200 dark:border-slate-700 text-[11px] text-slate-500 flex flex-wrap gap-x-4 gap-y-1">
              <span>* Column headers can use spaces or camelCase (e.g. <code>Full Name</code> or <code>fullName</code>)</span>
              <span>Multiple roles: comma-separated</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="btn-secondary text-xs cursor-pointer inline-flex">
              <Upload className="w-3.5 h-3.5" /> Select Excel File (.xlsx / .xls)
              <input
                type="file"
                accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) setExcelFile(file);
                  e.target.value = '';
                }}
              />
            </label>
            {excelFile && (
              <span className="text-xs font-medium text-brand truncate max-w-[240px]">
                {excelFile.name} ({(excelFile.size / 1024).toFixed(1)} KB)
              </span>
            )}
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn-secondary" onClick={() => { setOpenBulk(false); setExcelFile(null); }}>Cancel</button>
            <button
              type="button"
              disabled={!excelFile || bulkMut.isPending}
              className="btn-primary"
              onClick={() => excelFile && bulkMut.mutate(excelFile)}
            >
              {bulkMut.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {bulkMut.isPending ? 'Importing...' : 'Import Users'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Manage User Roles Modal */}
      <Modal open={Boolean(roleModalUser)} onClose={() => setRoleModalUser(null)} title={`Manage Roles — ${roleModalUser?.full_name || ''}`}>
        {roleModalUser && (
          <div className="space-y-4">
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">Current Assigned Roles</p>
              <div className="flex flex-wrap gap-2">
                {roleModalUser.is_org_admin && (
                  <span className="px-2.5 py-1 rounded-lg text-xs bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 font-medium">
                    Tenant Admin
                  </span>
                )}
                {(roleModalUser.roles || []).map((role) => (
                  <span key={role.assignmentId} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs bg-slate-100 dark:bg-slate-800">
                    {role.roleName}
                    <button
                      type="button"
                      disabled={revokeRoleMut.isPending}
                      onClick={() => revokeRoleMut.mutate({ membershipId: roleModalUser.membership_id, assignmentId: role.assignmentId })}
                      className="text-slate-400 hover:text-rose-600"
                      title="Remove role"
                    >
                      ×
                    </button>
                  </span>
                ))}
                {!roleModalUser.is_org_admin && (!roleModalUser.roles || roleModalUser.roles.length === 0) && (
                  <span className="text-xs text-slate-400">No roles assigned yet.</span>
                )}
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!selectedRoleToAssign) return;
                quickAssignRoleMut.mutate({ membershipId: roleModalUser.membership_id, roleId: selectedRoleToAssign });
              }}
              className="flex gap-2 items-end pt-2 border-t border-slate-200 dark:border-slate-700"
            >
              <div className="flex-1">
                <label className="block text-xs font-semibold mb-1">Assign Role</label>
                <select
                  className="input-field"
                  required
                  value={selectedRoleToAssign}
                  onChange={(e) => setSelectedRoleToAssign(e.target.value)}
                >
                  <option value="">Select role...</option>
                  {rolesList.map((role) => (
                    <option key={role.id} value={role.id}>{role.name}</option>
                  ))}
                </select>
              </div>
              <button type="submit" disabled={quickAssignRoleMut.isPending} className="btn-primary text-xs">
                {quickAssignRoleMut.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {quickAssignRoleMut.isPending ? 'Assigning...' : 'Assign'}
              </button>
            </form>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(removeTarget)}
        onClose={() => setRemoveTarget(null)}
        onConfirm={() => removeTarget && removeUserMut.mutate(removeTarget.membership_id)}
        loading={removeUserMut.isPending}
        title="Remove User"
        message={`Permanently remove "${removeTarget?.full_name || ''}" (${removeTarget?.email || ''}) from this organization?`}
        confirmLabel="Remove User"
      />
    </div>
  );
}

export function RolesPermissionsPage() {
  const qc = useQueryClient();
  const addToast = useAppStore((s) => s.addToast);
  const [openRole, setOpenRole] = useState(false);
  const [roleName, setRoleName] = useState('');
  const [roleDesc, setRoleDesc] = useState('');
  const [selectedPerms, setSelectedPerms] = useState({});
  const [assignForm, setAssignForm] = useState({ membershipId: '', roleId: '', scopeEntityType: '', scopeEntityId: '' });

  const rolesQuery = useQuery({ queryKey: ['org', 'roles'], queryFn: () => api.get('/roles') });
  const permsQuery = useQuery({ queryKey: ['permissions'], queryFn: () => api.get('/permissions') });
  const usersQuery = useQuery({ queryKey: ['org', 'users'], queryFn: () => api.get('/users') });

  const createRoleMut = useMutation({
    mutationFn: (payload) => api.post('/roles', payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['org', 'roles'] });
      setOpenRole(false);
      setRoleName('');
      setRoleDesc('');
      setSelectedPerms({});
      addToast({ title: 'Custom role created', message: 'Dynamic RBAC role ready to assign.', type: 'success' });
    },
    onError: (err) => addToast({ title: 'Error', message: err.message, type: 'error' })
  });

  const assignMut = useMutation({
    mutationFn: (p) => api.post('/roles/assign', {
      membershipId: p.membershipId,
      roleId: p.roleId,
      scopeEntityType: p.scopeEntityType || null,
      scopeEntityId: p.scopeEntityId || null
    }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['org', 'users'] });
      qc.invalidateQueries({ queryKey: ['org', 'roles'] });
      addToast({ title: 'Role assigned', message: 'User permissions updated.', type: 'success' });
    },
    onError: (err) => addToast({ title: 'Assign failed', message: err.message, type: 'error' })
  });

  if (rolesQuery.isLoading) return <LoadingSkeleton rows={5} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Dynamic Roles & Scoped Permissions</h1>
          <p className="text-sm text-slate-500">Create unlimited custom roles with module-level actions and organizational scopes.</p>
        </div>
        <button className="btn-primary" onClick={() => setOpenRole(true)}><Plus className="w-4 h-4" /> Create Custom Role</button>
      </div>

      {/* Assign Role Bar */}
      <form
        onSubmit={(e) => { e.preventDefault(); assignMut.mutate(assignForm); }}
        className="card p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
      >
        <div>
          <label className="block text-xs font-semibold mb-1">Member</label>
          <select className="input-field" required value={assignForm.membershipId} onChange={(e) => setAssignForm({ ...assignForm, membershipId: e.target.value })}>
            <option value="">Select user...</option>
            {(usersQuery.data?.data || []).map((u) => <option key={u.membership_id} value={u.membership_id}>{u.full_name}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1">Role</label>
          <select className="input-field" required value={assignForm.roleId} onChange={(e) => setAssignForm({ ...assignForm, roleId: e.target.value })}>
            <option value="">Select role...</option>
            {(rolesQuery.data?.data || []).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1">Optional Scope Entity</label>
          <select className="input-field" value={assignForm.scopeEntityType} onChange={(e) => setAssignForm({ ...assignForm, scopeEntityType: e.target.value })}>
            <option value="">Organization-wide / Inherited</option>
            <option value="department">Department-scoped</option>
            <option value="branch">Branch-scoped</option>
            <option value="course">Course-scoped</option>
            <option value="group">Group-scoped</option>
          </select>
        </div>
        <button type="submit" disabled={assignMut.isPending} className="btn-primary">
          {assignMut.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          {assignMut.isPending ? 'Assigning...' : 'Assign Role'}
        </button>
      </form>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {(rolesQuery.data?.data || []).map((r) => (
          <div key={r.id} className="card p-5 space-y-3">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-bold flex items-center gap-2"><Shield className="w-4 h-4 text-blue-600" /> {r.name}</h3>
                <p className="text-xs text-slate-500 mt-0.5">{r.description || r.slug}</p>
              </div>
              <span className="text-xs px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800">{r.assigned_users_count} assigned</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(r.permissions || []).slice(0, 12).map((p, i) => (
                <span key={i} className="px-2 py-0.5 rounded text-[11px] bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300">
                  {p.module}:{p.action} ({p.scope})
                </span>
              ))}
              {(r.permissions || []).length > 12 && (
                <span className="text-xs text-slate-400">+{r.permissions.length - 12} more</span>
              )}
            </div>
          </div>
        ))}
      </div>

      <Modal open={openRole} onClose={() => setOpenRole(false)} title="Create Custom Role" maxWidth="max-w-3xl">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const permissions = Object.entries(selectedPerms)
              .filter(([, val]) => val.enabled)
              .map(([permissionId, val]) => ({ permissionId, scope: val.scope || 'organization', allow: true }));
            createRoleMut.mutate({ name: roleName, description: roleDesc, permissions });
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input className="input-field" required placeholder="Role Name (e.g. Compliance Auditor)" value={roleName} onChange={(e) => setRoleName(e.target.value)} />
            <input className="input-field" placeholder="Description" value={roleDesc} onChange={(e) => setRoleDesc(e.target.value)} />
          </div>
          <div className="max-h-72 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-lg divide-y divide-slate-100 dark:divide-slate-800">
            {(permsQuery.data?.data || []).map((p) => {
              const cur = selectedPerms[p.id] || { enabled: false, scope: 'organization' };
              return (
                <div key={p.id} className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={cur.enabled}
                      onChange={(e) => setSelectedPerms({ ...selectedPerms, [p.id]: { ...cur, enabled: e.target.checked } })}
                    />
                    <span className="font-medium">{p.module}:{p.action}</span>
                  </label>
                  <select
                    className="input-field py-1 text-xs w-36"
                    value={cur.scope}
                    onChange={(e) => setSelectedPerms({ ...selectedPerms, [p.id]: { ...cur, enabled: true, scope: e.target.value } })}
                  >
                    <option value="organization">Organization</option>
                    <option value="department">Department</option>
                    <option value="branch">Branch</option>
                    <option value="course">Course</option>
                    <option value="group">Group</option>
                    <option value="self">Self-only</option>
                  </select>
                </div>
              );
            })}
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setOpenRole(false)}>Cancel</button>
            <button type="submit" className="btn-primary">Save Role</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function SubscriptionBillingPage() {
  const qc = useQueryClient();
  const addToast = useAppStore((s) => s.addToast);
  const { formatDate } = useI18n();
  const subQuery = useQuery({ queryKey: ['billing', 'sub'], queryFn: () => api.get('/subscriptions/current') });
  const plansQuery = useQuery({ queryKey: ['billing', 'plans'], queryFn: () => api.get('/subscriptions/plans') });
  const invQuery = useQuery({ queryKey: ['billing', 'invoices'], queryFn: () => api.get('/billing/invoices') });

  const changePlanMut = useMutation({
    mutationFn: (p) => api.post('/subscriptions/change-plan', p),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['billing'] });
      qc.invalidateQueries({ queryKey: ['org'] });
      qc.invalidateQueries({ queryKey: ['auth', 'me'] });
      addToast({ title: 'Plan updated', message: 'Subscription entitlements and storage quotas updated.', type: 'success' });
    },
    onError: (err) => addToast({ title: 'Error', message: err.message, type: 'error' })
  });

  const storageMut = useMutation({
    mutationFn: (storageDriver) => api.patch('/organizations/current', { storageDriver }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['billing'] });
      qc.invalidateQueries({ queryKey: ['org'] });
      addToast({ title: 'Storage option updated', message: 'Organization storage backend preference saved.', type: 'success' });
    },
    onError: (err) => addToast({ title: 'Storage update failed', message: err.message, type: 'error' })
  });

  if (subQuery.isLoading) return <LoadingSkeleton rows={5} />;
  const s = subQuery.data?.subscription;
  const u = subQuery.data?.usage || {};
  const lim = subQuery.data?.entitlements?.limits || {};
  const storageOpt = lim.storageOptions || { storageTier: 'Standard Local Vault', allowedDrivers: ['local'], defaultDriver: 'local', maxFileSizeMb: 25, cdnEnabled: false, encryption: 'AES-256 Standard' };
  const activeDriver = lim.storageDriver || storageOpt.defaultDriver || 'local';
  const maxBytes = Number(lim.maxStorageBytes) || 1;
  const usedBytes = Number(u.storageBytes) || 0;
  const storagePct = Math.min(100, Math.round((usedBytes / maxBytes) * 100));

  const driverLabels = {
    local: 'Local Encrypted Disk Storage',
    s3: 'Managed Cloud Object Storage (S3 / CDN)',
    private_onprem: 'Dedicated Private / On-Premise Storage Vault'
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Subscription, Storage Options & Billing</h1>
        <p className="text-sm text-slate-500">Manage SaaS subscription plan, plan-specific storage options, usage limits, renewals, and invoices.</p>
      </div>

      <div className="card p-6 grid grid-cols-1 md:grid-cols-3 gap-6">
        <div>
          <p className="text-xs text-slate-500 uppercase font-semibold">Active Plan</p>
          <p className="text-2xl font-bold mt-1">{s?.plan_name}</p>
          <div className="mt-2 flex items-center gap-2">
            <StatusBadge status={s?.status} />
            <span className="text-xs text-slate-500 capitalize">{s?.billing_cycle} billing</span>
          </div>
          {subQuery.data?.renewalAlert && (
            <p className="mt-2 text-xs text-amber-600 font-medium">
              Renewal due in {subQuery.data.renewalAlert.daysRemaining} days
            </p>
          )}
        </div>
        <div className="space-y-2 text-sm">
          <p className="text-xs text-slate-500 uppercase font-semibold">Usage vs Plan Limits</p>
          <p>Users: <strong>{u.usersCount}</strong> / {lim.maxUsers}</p>
          <p>Courses: <strong>{u.coursesCount}</strong> / {lim.maxCourses}</p>
          <div>
            <div className="flex justify-between text-xs mb-1">
              <span>Storage ({(usedBytes / (1024 * 1024)).toFixed(2)} MB)</span>
              <strong>{(maxBytes / (1024 * 1024 * 1024)).toFixed(0)} GB Max</strong>
            </div>
            <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div className="h-full rounded-full transition-all" style={{ width: `${storagePct}%`, backgroundColor: 'var(--brand-primary, #2563eb)' }} />
            </div>
          </div>
        </div>
        <div>
          <p className="text-xs text-slate-500 uppercase font-semibold mb-2">Change Subscription Plan</p>
          <div className="space-y-2">
            {(plansQuery.data?.data || []).map((p) => (
              <button
                key={p.id}
                disabled={p.id === s?.plan_id || changePlanMut.isPending}
                onClick={() => changePlanMut.mutate({ planId: p.id, billingCycle: s?.billing_cycle || 'monthly' })}
                className="btn-secondary w-full justify-between text-xs py-2"
              >
                <span className="text-left">
                  <span className="block font-semibold">{p.name}</span>
                  <span className="text-[10px] text-slate-500">
                    {(Number(p.max_storage_bytes) / (1024 * 1024 * 1024)).toFixed(0)} GB · {p.storageOptions?.storageTier || 'Standard'}
                  </span>
                </span>
                <span>{p.id === s?.plan_id ? 'Current' : `$${(p.monthly_price_cents / 100).toFixed(0)}/mo`}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Plan-Based Storage Options Card */}
      <div className="card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold flex items-center gap-2">
              <HardDrive className="w-4 h-4 text-brand" /> Plan Storage Options & Limits
            </h2>
            <p className="text-xs text-slate-500">
              Tier: <strong>{storageOpt.storageTier}</strong> · Max Upload: <strong>{storageOpt.maxFileSizeMb} MB/file</strong> · Encryption: <strong>{storageOpt.encryption}</strong> · CDN: <strong>{storageOpt.cdnEnabled ? 'Included' : 'Not Included'}</strong>
            </p>
          </div>
          <span className="badge-brand px-2.5 py-1 rounded-full text-xs font-medium border">
            Active: {driverLabels[activeDriver] || activeDriver}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {['local', 's3', 'private_onprem'].map((driverKey) => {
            const allowed = (storageOpt.allowedDrivers || ['local']).includes(driverKey);
            const selected = activeDriver === driverKey;
            return (
              <button
                key={driverKey}
                type="button"
                disabled={!allowed || storageMut.isPending}
                onClick={() => storageMut.mutate(driverKey)}
                style={selected ? { borderColor: 'var(--brand-primary, #2563eb)', backgroundColor: 'color-mix(in srgb, var(--brand-primary, #2563eb) 8%, transparent)' } : undefined}
                className={`p-4 rounded-xl border text-left transition ${
                  selected
                    ? 'shadow-sm'
                    : allowed
                      ? 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                      : 'border-slate-200/70 dark:border-slate-800/70 opacity-50 cursor-not-allowed'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">{driverKey}</span>
                  <StatusBadge status={selected ? 'active' : allowed ? 'available' : 'locked'} />
                </div>
                <p className="text-sm font-semibold mt-1 text-slate-900 dark:text-white">{driverLabels[driverKey]}</p>
                <p className="text-[11px] text-slate-500 mt-1">
                  {allowed ? 'Included in your current subscription tier.' : 'Upgrade subscription plan to unlock this storage backend.'}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      <DataTable
        data={invQuery.data?.invoices || []}
        searchPlaceholder="Search invoices..."
        columns={[
          { key: 'invoice_number', label: 'Invoice #' },
          { key: 'total_cents', label: 'Amount', render: (r) => `$${(r.total_cents / 100).toFixed(2)} ${r.currency}` },
          { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
          { key: 'due_date', label: 'Due Date', render: (r) => formatDate(r.due_date) }
        ]}
      />
    </div>
  );
}
