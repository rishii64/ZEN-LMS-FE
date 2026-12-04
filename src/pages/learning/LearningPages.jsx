import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  BookOpen,
  CheckCircle2,
  Play,
  Plus,
  Send,
  Calendar,
  Trash2,
  Upload,
  Copy,
  Image as ImageIcon,
  ExternalLink,
  History,
  CopyPlus,
  Tags,
  Languages,
  FileText,
  Pencil,
  ShieldCheck,
  Captions,
  FolderOpen,
  Users,
  UserCheck,
  Clock,
  MapPin,
  Layers,
  Video,
  Loader2,
  Ban,
  Bell,
  ChevronLeft,
  ChevronRight,
  Download
} from 'lucide-react';
import { api } from '../../api/client.js';
import { useAuthContext } from '../../hooks/useAuthContext.js';
import { useAppStore } from '../../stores/useAppStore.js';
import { DataTable } from '../../components/ui/DataTable.jsx';
import { ConfirmDialog, Modal, StatusBadge, LoadingSkeleton } from '../../components/ui/Primitives.jsx';
import { LANGUAGE_OPTIONS, useI18n } from '../../utils/i18nTimezone.js';

function toDatetimeLocal(d) {
  if (!d) return '';
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return '';
  return new Date(dt.getTime() - dt.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

const LICENSE_OPTIONS = [
  { value: 'proprietary', label: 'Proprietary / Internal' },
  { value: 'cc_by', label: 'CC BY (Attribution)' },
  { value: 'cc_by_sa', label: 'CC BY-SA (ShareAlike)' },
  { value: 'cc0_public', label: 'CC0 / Public Domain' },
  { value: 'restricted', label: 'Restricted (Single Course Only)' }
];

function formatLicenseLabel(val) {
  return LICENSE_OPTIONS.find((o) => o.value === val)?.label || val || 'Proprietary / Internal';
}

function formatFileSize(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

export function CoursesCatalogPage() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const addToast = useAppStore((s) => s.addToast);
  const { terminology, hasPermission } = useAuthContext();
  const [open, setOpen] = useState(false);
  const [catOpen, setCatOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [thumbUploading, setThumbUploading] = useState(false);
  const [templateTab, setTemplateTab] = useState('all'); // all | courses | templates
  const [categoryFilter, setCategoryFilter] = useState('');
  const [catForm, setCatForm] = useState({ name: '', description: '' });

  const initialCourseForm = {
    title: '',
    code: '',
    categoryId: '',
    summary: '',
    deliveryMode: 'self_paced',
    language: 'en',
    estimatedMinutes: '60',
    isMandatory: false,
    isTemplate: false,
    prerequisiteCourseIds: [],
    licenseType: 'proprietary',
    licenseAttribution: '',
    altText: '',
    thumbnailAssetId: '',
    thumbnailShortUrl: '',
    completionPolicyMode: 'inherit',
    requireAllRequiredLessons: true,
    requireAssessmentPass: false
  };
  const [form, setForm] = useState(initialCourseForm);

  const categoriesQ = useQuery({
    queryKey: ['course-categories'],
    queryFn: () => api.get('/courses/categories')
  });

  const q = useQuery({
    queryKey: ['courses', categoryFilter, templateTab],
    queryFn: () => {
      const qs = new URLSearchParams();
      if (categoryFilter) qs.set('categoryId', categoryFilter);
      if (templateTab === 'templates') qs.set('isTemplate', 'true');
      else if (templateTab === 'courses') qs.set('isTemplate', 'false');
      const suffix = qs.toString() ? `?${qs.toString()}` : '';
      return api.get(`/courses${suffix}`);
    }
  });

  const allCoursesRefQ = useQuery({
    queryKey: ['courses', 'all-ref'],
    queryFn: () => api.get('/courses?limit=100')
  });

  const myEnrollQ = useQuery({
    queryKey: ['enrollments', 'mine'],
    queryFn: () => api.get('/enrollments?mine=true'),
    enabled: hasPermission('enrollments', 'view')
  });
  const expiredCourseIds = new Set(
    (myEnrollQ.data?.data || [])
      .filter((e) => e.is_expired || e.status === 'expired')
      .map((e) => e.course_id)
  );
  const enrolledCourseIds = new Set(
    (myEnrollQ.data?.data || [])
      .filter((e) => !e.is_expired && !['cancelled', 'dropped', 'rejected', 'expired'].includes(e.status))
      .map((e) => e.course_id)
  );

  const copyShortLink = async (path) => {
    const full = `${window.location.origin}${path}`;
    try {
      await navigator.clipboard.writeText(full);
      addToast({ title: 'Short link copied', message: full, type: 'success' });
    } catch {
      addToast({ title: 'Short link', message: full, type: 'info' });
    }
  };

  const createMut = useMutation({
    mutationFn: (p) =>
      api.post('/courses', {
        title: p.title,
        code: p.code || undefined,
        categoryId: p.categoryId || null,
        summary: p.summary || undefined,
        deliveryMode: p.deliveryMode,
        language: p.language || 'en',
        estimatedMinutes: p.estimatedMinutes || 60,
        isMandatory: p.isMandatory,
        isTemplate: p.isTemplate,
        prerequisiteCourseIds: p.prerequisiteCourseIds || [],
        licenseType: p.licenseType || 'proprietary',
        licenseAttribution: p.licenseAttribution || undefined,
        altText: p.altText || undefined,
        thumbnailAssetId: p.thumbnailAssetId || null,
        completionPolicy: {
          mode: p.completionPolicyMode || 'inherit',
          require_all_required_lessons: p.requireAllRequiredLessons !== false,
          require_assessment_pass: Boolean(p.requireAssessmentPass)
        }
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['courses'] });
      setOpen(false);
      setForm(initialCourseForm);
      addToast({ title: `${terminology.course} created`, message: 'Saved as draft with short URL.', type: 'success' });
    },
    onError: (err) => addToast({ title: 'Error', message: err.message, type: 'error' })
  });

  const cloneMut = useMutation({
    mutationFn: (courseId) => api.post(`/courses/${courseId}/clone`, {}),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['courses'] });
      addToast({ title: 'Course cloned', message: `Created "${res.data?.title || 'Copy'}" as draft.`, type: 'success' });
      if (res.data?.id) navigate(`/courses/${res.data.id}`);
    },
    onError: (err) => addToast({ title: 'Clone failed', message: err.message, type: 'error' })
  });

  const deleteMut = useMutation({
    mutationFn: (courseId) => api.delete(`/courses/${courseId}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['courses'] });
      setDeleteTarget(null);
      addToast({ title: `${terminology.course} deleted`, message: 'Course and its modules were removed.', type: 'info' });
    },
    onError: (err) => addToast({ title: 'Delete failed', message: err.message, type: 'error' })
  });

  const transitionMut = useMutation({
    mutationFn: ({ id, action }) => api.post(`/courses/${id}/transition`, { action }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['courses'] });
      addToast({ title: 'Workflow updated', message: 'Course status transitioned.', type: 'success' });
    },
    onError: (err) => addToast({ title: 'Error', message: err.message, type: 'error' })
  });

  const enrollSelfMut = useMutation({
    mutationFn: (courseId) => api.post('/enrollments', { courseId }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['enrollments'] });
      qc.invalidateQueries({ queryKey: ['enrollments', 'mine'] });
      qc.invalidateQueries({ queryKey: ['courses'] });
      qc.invalidateQueries({ queryKey: ['notifications'] });
      addToast({ title: 'Enrolled', message: 'You are now enrolled in this course.', type: 'success' });
    },
    onError: (err) => addToast({ title: 'Enrollment failed', message: err.message, type: 'error' })
  });

  const createCatMut = useMutation({
    mutationFn: (p) => api.post('/courses/categories', p),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['course-categories'] });
      setCatForm({ name: '', description: '' });
      addToast({ title: 'Category created', message: 'Available for course classification.', type: 'success' });
    },
    onError: (err) => addToast({ title: 'Error', message: err.message, type: 'error' })
  });

  const deleteCatMut = useMutation({
    mutationFn: (catId) => api.delete(`/courses/categories/${catId}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['course-categories'] });
      qc.invalidateQueries({ queryKey: ['courses'] });
      addToast({ title: 'Category deleted', type: 'info' });
    },
    onError: (err) => addToast({ title: 'Error', message: err.message, type: 'error' })
  });

  if (q.isLoading) return <LoadingSkeleton rows={6} />;

  const categories = categoriesQ.data?.data || [];
  const allCourseRefs = allCoursesRefQ.data?.data || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{terminology.courses} Catalog</h1>
          <p className="text-sm text-slate-500">Author, review, publish, version, archive, and clone reusable templates.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {hasPermission('courses', 'create') && (
            <button type="button" className="btn-secondary" onClick={() => setCatOpen(true)}>
              <Tags className="w-4 h-4" /> Categories
            </button>
          )}
          {hasPermission('courses', 'create') && (
            <button type="button" className="btn-primary" onClick={() => setOpen(true)}>
              <Plus className="w-4 h-4" /> New {terminology.course}
            </button>
          )}
        </div>
      </div>

      {/* Filters & Template Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 p-1 bg-white dark:bg-slate-900">
          {[
            { id: 'all', label: 'All Items' },
            { id: 'courses', label: terminology.courses },
            { id: 'templates', label: 'Reusable Templates' }
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setTemplateTab(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                templateTab === tab.id ? 'bg-brand text-white' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <label className="text-xs font-semibold text-slate-500">Category:</label>
          <select
            className="input-field py-1.5 text-xs w-48"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
          >
            <option value="">All Categories</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>{cat.name}</option>
            ))}
          </select>
        </div>
      </div>

      <DataTable
        data={q.data?.data || []}
        searchPlaceholder={`Search ${terminology.courses.toLowerCase()}...`}
        columns={[
          {
            key: 'title',
            label: terminology.course,
            render: (r) => (
              <div className="flex items-center gap-3">
                {r.thumbnail_url ? (
                  <img src={r.thumbnail_url} alt={r.alt_text || r.title} className="w-10 h-10 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0" />
                ) : (
                  <div className="w-10 h-10 rounded-lg bg-brand-soft text-brand flex items-center justify-center shrink-0">
                    <BookOpen className="w-4 h-4" />
                  </div>
                )}
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Link to={r.short_code ? `/c/${r.short_code}` : `/courses/${r.id}`} className="font-semibold text-brand hover:underline truncate">{r.title}</Link>
                    {r.is_template && (
                      <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 text-[10px] font-semibold">
                        Template
                      </span>
                    )}
                    {r.category_name && (
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 text-[10px] font-medium">
                        {r.category_name}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-0.5">
                    <span>{r.code || '—'} · {r.lessons_count} lessons · {r.estimated_minutes} min · {(r.language || 'en').toUpperCase()}</span>
                    {r.prerequisite_course_ids?.length > 0 && (
                      <span className="text-[11px] text-amber-600 dark:text-amber-400">
                        {r.prerequisite_course_ids.length} prereq(s)
                      </span>
                    )}
                    {r.licensing?.licenseType && r.licensing.licenseType !== 'proprietary' && (
                      <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                        {formatLicenseLabel(r.licensing.licenseType)}
                      </span>
                    )}
                    {r.short_code && (
                      <button
                        type="button"
                        onClick={() => copyShortLink(`/c/${r.short_code}`)}
                        className="inline-flex items-center gap-1 text-[11px] font-mono text-brand hover:underline"
                        title="Copy short course link"
                      >
                        <Copy className="w-3 h-3" /> /c/{r.short_code}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )
          },
          { key: 'delivery_mode', label: 'Delivery', render: (r) => <span className="capitalize text-xs">{r.delivery_mode.replace('_', ' ')}</span> },
          { key: 'enrolled_count', label: 'Enrolled' },
          { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
          {
            key: 'actions',
            label: 'Actions',
            sortable: false,
            render: (r) => (
              <div className="flex flex-wrap gap-1.5">
                <Link to={r.short_code ? `/c/${r.short_code}` : `/courses/${r.id}`} className="btn-secondary px-2.5 py-1 text-xs">Open</Link>
                {r.status === 'published' && (
                  expiredCourseIds.has(r.id) ? (
                    <button
                      type="button"
                      disabled
                      className="btn-secondary px-2.5 py-1 text-xs opacity-70 cursor-not-allowed text-rose-600"
                      title="Enrollment past due date or expired"
                    >
                      <Ban className="w-3.5 h-3.5" /> Expired
                    </button>
                  ) : enrolledCourseIds.has(r.id) ? (
                    <button
                      type="button"
                      disabled
                      className="btn-secondary px-2.5 py-1 text-xs opacity-75 cursor-not-allowed"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> Enrolled
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={enrollSelfMut.isPending && enrollSelfMut.variables === r.id}
                      className="btn-primary px-2.5 py-1 text-xs"
                      onClick={() => enrollSelfMut.mutate(r.id)}
                    >
                      {enrollSelfMut.isPending && enrollSelfMut.variables === r.id && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      {enrollSelfMut.isPending && enrollSelfMut.variables === r.id ? 'Enrolling...' : 'Enroll'}
                    </button>
                  )
                )}
                {r.status === 'draft' && hasPermission('courses', 'edit') && (
                  <button
                    className="btn-secondary px-2.5 py-1 text-xs"
                    disabled={transitionMut.isPending && transitionMut.variables?.id === r.id}
                    onClick={() => transitionMut.mutate({ id: r.id, action: 'submit_review' })}
                  >
                    {transitionMut.isPending && transitionMut.variables?.id === r.id && transitionMut.variables?.action === 'submit_review' && <Loader2 className="w-3 h-3 animate-spin" />}
                    Submit Review
                  </button>
                )}
                {r.status === 'in_review' && hasPermission('courses', 'approve') && (
                  <button
                    className="btn-secondary px-2.5 py-1 text-xs"
                    disabled={transitionMut.isPending && transitionMut.variables?.id === r.id}
                    onClick={() => transitionMut.mutate({ id: r.id, action: 'approve' })}
                  >
                    Approve
                  </button>
                )}
                {['draft', 'in_review', 'approved'].includes(r.status) && hasPermission('courses', 'publish') && (
                  <button
                    className="btn-primary px-2.5 py-1 text-xs"
                    disabled={transitionMut.isPending && transitionMut.variables?.id === r.id}
                    onClick={() => transitionMut.mutate({ id: r.id, action: 'publish' })}
                  >
                    {transitionMut.isPending && transitionMut.variables?.id === r.id && transitionMut.variables?.action === 'publish' && <Loader2 className="w-3 h-3 animate-spin" />}
                    Publish
                  </button>
                )}
                {r.status === 'published' && hasPermission('courses', 'edit') && (
                  <button
                    className="btn-secondary px-2.5 py-1 text-xs"
                    disabled={transitionMut.isPending && transitionMut.variables?.id === r.id}
                    onClick={() => transitionMut.mutate({ id: r.id, action: 'archive' })}
                  >
                    Archive
                  </button>
                )}
                {['in_review', 'approved', 'published', 'archived'].includes(r.status) && hasPermission('courses', 'edit') && (
                  <button
                    className="btn-secondary px-2.5 py-1 text-xs"
                    disabled={transitionMut.isPending && transitionMut.variables?.id === r.id}
                    onClick={() => transitionMut.mutate({ id: r.id, action: 'revert_draft' })}
                  >
                    Revert Draft
                  </button>
                )}
                {hasPermission('courses', 'create') && (
                  <button
                    type="button"
                    disabled={cloneMut.isPending && cloneMut.variables === r.id}
                    className="btn-secondary px-2.5 py-1 text-xs"
                    onClick={() => cloneMut.mutate(r.id)}
                    title={r.is_template ? 'Create course from this template' : 'Clone course'}
                  >
                    {cloneMut.isPending && cloneMut.variables === r.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CopyPlus className="w-3.5 h-3.5" />}
                    {cloneMut.isPending && cloneMut.variables === r.id ? 'Cloning...' : (r.is_template ? 'Use Template' : 'Clone')}
                  </button>
                )}
                {hasPermission('courses', 'delete') && (
                  <button
                    type="button"
                    className="btn-secondary px-2 py-1 text-xs text-rose-600"
                    onClick={() => setDeleteTarget(r)}
                    title={`Delete ${terminology.course}`}
                    aria-label={`Delete ${r.title}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )
          }
        ]}
      />

      <Modal open={open} onClose={() => setOpen(false)} title={`Create ${terminology.course}`}>
        <form onSubmit={(e) => { e.preventDefault(); createMut.mutate(form); }} className="space-y-3.5 max-h-[75vh] overflow-y-auto pr-1">
          <div>
            <label className="block text-xs font-semibold mb-1">{terminology.course} Title <span className="text-rose-500">*</span></label>
            <input
              className="input-field"
              required
              placeholder="e.g. Cybersecurity Awareness Essentials"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">{terminology.course} Code (Optional)</label>
              <input
                className="input-field"
                placeholder="e.g. SEC-102"
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Category</label>
              <select
                className="input-field"
                value={form.categoryId}
                onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
              >
                <option value="">Uncategorized</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>{cat.name}</option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Summary</label>
            <textarea
              className="input-field"
              rows={2}
              placeholder="Brief overview displayed in the catalog..."
              value={form.summary}
              onChange={(e) => setForm({ ...form, summary: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Delivery Mode</label>
              <select className="input-field" value={form.deliveryMode} onChange={(e) => setForm({ ...form, deliveryMode: e.target.value })}>
                <option value="self_paced">Self-paced</option>
                <option value="instructor_led">Instructor-led</option>
                <option value="virtual_live">Virtual Live</option>
                <option value="blended">Blended</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Primary Language</label>
              <select className="input-field" value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value })}>
                {LANGUAGE_OPTIONS.map((l) => (
                  <option key={l.code} value={l.code}>{l.label} ({l.code})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Estimated Duration (Minutes)</label>
              <input
                type="number"
                className="input-field"
                placeholder="e.g. 60"
                min={5}
                value={form.estimatedMinutes}
                onChange={(e) => setForm({ ...form, estimatedMinutes: e.target.value })}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Content License</label>
              <select className="input-field" value={form.licenseType} onChange={(e) => setForm({ ...form, licenseType: e.target.value })}>
                {LICENSE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">License Attribution (Optional)</label>
              <input
                className="input-field"
                placeholder="e.g. © Acme Learning Team"
                value={form.licenseAttribution}
                onChange={(e) => setForm({ ...form, licenseAttribution: e.target.value })}
              />
            </div>
          </div>

          {allCourseRefs.length > 0 && (
            <div>
              <label className="block text-xs font-semibold mb-1">Prerequisite Courses (Must be completed first)</label>
              <div className="max-h-28 overflow-y-auto border border-slate-200 dark:border-slate-700 rounded-xl p-2 space-y-1">
                {allCourseRefs.map((c) => (
                  <label key={c.id} className="flex items-center gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.prerequisiteCourseIds.includes(c.id)}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setForm({ ...form, prerequisiteCourseIds: [...form.prerequisiteCourseIds, c.id] });
                        } else {
                          setForm({ ...form, prerequisiteCourseIds: form.prerequisiteCourseIds.filter((x) => x !== c.id) });
                        }
                      }}
                    />
                    <span className="truncate">{c.title}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Cover Image (Optional)</label>
              <div className="flex flex-wrap items-center gap-2">
                <label className="btn-secondary text-xs cursor-pointer">
                  <ImageIcon className="w-3.5 h-3.5" /> {thumbUploading ? 'Uploading Cover...' : 'Upload Cover Image'}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    disabled={thumbUploading}
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      setThumbUploading(true);
                      try {
                        const fd = new FormData();
                        fd.append('file', file);
                        fd.append('licenseType', form.licenseType || 'proprietary');
                        fd.append('altText', form.altText || '');
                        const res = await api.post('/storage/upload', fd);
                        const asset = res.data;
                        setForm((prev) => ({ ...prev, thumbnailAssetId: asset.id, thumbnailShortUrl: asset.shortUrl || '' }));
                        addToast({ title: 'Image uploaded', message: `Short link ${asset.shortUrl}`, type: 'success' });
                      } catch (err) {
                        addToast({ title: 'Upload failed', message: err.message, type: 'error' });
                      } finally {
                        setThumbUploading(false);
                        e.target.value = '';
                      }
                    }}
                  />
                </label>
                {form.thumbnailShortUrl && (
                  <span className="text-xs font-mono text-brand truncate max-w-[180px]">{form.thumbnailShortUrl}</span>
                )}
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Cover Alt Text (Accessibility)</label>
              <input
                className="input-field"
                placeholder="Describe cover image for screen readers"
                value={form.altText}
                onChange={(e) => setForm({ ...form, altText: e.target.value })}
              />
            </div>
          </div>

          <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold">Completion Rules</span>
              <select
                className="input-field py-1 text-xs w-52"
                value={form.completionPolicyMode}
                onChange={(e) => setForm({ ...form, completionPolicyMode: e.target.value })}
              >
                <option value="inherit">Inherit Organization Default</option>
                <option value="custom">Custom Course Rules</option>
              </select>
            </div>
            {form.completionPolicyMode === 'custom' && (
              <div className="flex flex-wrap gap-4 pt-1">
                <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.requireAllRequiredLessons}
                    onChange={(e) => setForm({ ...form, requireAllRequiredLessons: e.target.checked })}
                  />
                  Require all required lessons
                </label>
                <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.requireAssessmentPass}
                    onChange={(e) => setForm({ ...form, requireAssessmentPass: e.target.checked })}
                  />
                  Require passing assessment(s)
                </label>
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-4 pt-1">
            <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input type="checkbox" checked={form.isMandatory} onChange={(e) => setForm({ ...form, isMandatory: e.target.checked })} />
              Mandatory compliance training
            </label>
            <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input type="checkbox" checked={form.isTemplate} onChange={(e) => setForm({ ...form, isTemplate: e.target.checked })} />
              Save as reusable template
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn-secondary" onClick={() => setOpen(false)}>Cancel</button>
            <button type="submit" disabled={createMut.isPending} className="btn-primary">
              {createMut.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {createMut.isPending ? 'Creating...' : `Create ${terminology.course}`}
            </button>
          </div>
        </form>
      </Modal>

      {/* Categories Management Modal */}
      <Modal open={catOpen} onClose={() => setCatOpen(false)} title="Course Categories">
        <div className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createCatMut.mutate(catForm);
            }}
            className="space-y-3"
          >
            <div>
              <label className="block text-xs font-semibold mb-1">Category Name <span className="text-rose-500">*</span></label>
              <input
                className="input-field"
                required
                placeholder="e.g. Information Security"
                value={catForm.name}
                onChange={(e) => setCatForm({ ...catForm, name: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Description (Optional)</label>
              <input
                className="input-field"
                placeholder="Courses covering data & security compliance"
                value={catForm.description}
                onChange={(e) => setCatForm({ ...catForm, description: e.target.value })}
              />
            </div>
            <button type="submit" disabled={createCatMut.isPending} className="btn-primary text-xs">
              <Plus className="w-3.5 h-3.5" /> Add Category
            </button>
          </form>

          <div className="border-t border-slate-200 dark:border-slate-700 pt-3 space-y-2 max-h-60 overflow-y-auto">
            {categories.length === 0 ? (
              <p className="text-xs text-slate-500">No categories yet.</p>
            ) : (
              categories.map((cat) => (
                <div key={cat.id} className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800/60">
                  <div>
                    <p className="text-xs font-semibold">{cat.name}</p>
                    {cat.description && <p className="text-[11px] text-slate-500">{cat.description}</p>}
                  </div>
                  {hasPermission('courses', 'delete') && (
                    <button
                      type="button"
                      className="p-1 text-slate-400 hover:text-rose-600"
                      onClick={() => deleteCatMut.mutate(cat.id)}
                      title="Delete category"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && deleteMut.mutate(deleteTarget.id)}
        loading={deleteMut.isPending}
        title={`Delete ${terminology.course}`}
        message={`Permanently delete "${deleteTarget?.title || ''}" and all its modules and lessons?`}
        confirmLabel="Delete Course"
      />
    </div>
  );
}

export function CourseDetailPage() {
  const { id, code } = useParams();
  const [searchParams] = useSearchParams();
  const courseLookup = id || code;
  const navigate = useNavigate();
  const qc = useQueryClient();
  const addToast = useAppStore((s) => s.addToast);
  const { hasPermission } = useAuthContext();
  const { formatDateTime } = useI18n();

  const [modTitle, setModTitle] = useState('');
  const [modDescription, setModDescription] = useState('');
  const emptyLessonForm = {
    moduleId: '',
    title: '',
    contentType: 'text',
    bodyMarkdown: '',
    externalUrl: '',
    assetId: '',
    captionAssetId: '',
    captionShortUrl: '',
    transcript: '',
    altText: '',
    language: 'en',
    translations: {},
    durationMinutes: 15,
    isRequired: true
  };
  const [lessonForm, setLessonForm] = useState(emptyLessonForm);
  const [transLang, setTransLang] = useState('es');
  const [transDraft, setTransDraft] = useState({ title: '', bodyMarkdown: '', transcript: '' });
  const [activeLesson, setActiveLesson] = useState(null);
  const [viewerLang, setViewerLang] = useState('');
  const [deleteCourseOpen, setDeleteCourseOpen] = useState(false);
  const [deleteModTarget, setDeleteModTarget] = useState(null);
  const [editModTarget, setEditModTarget] = useState(null);
  const [editLessonTarget, setEditLessonTarget] = useState(null);
  const [editTransLang, setEditTransLang] = useState('es');
  const [editTransDraft, setEditTransDraft] = useState({ title: '', bodyMarkdown: '', transcript: '' });
  const [assetUploading, setAssetUploading] = useState(false);
  const [captionUploading, setCaptionUploading] = useState(false);

  const [versionsOpen, setVersionsOpen] = useState(false);
  const [versionForm, setVersionForm] = useState({ title: '', changelog: '' });
  const [editCourseOpen, setEditCourseOpen] = useState(false);
  const [courseEditForm, setCourseEditForm] = useState(null);
  const [selectedOfferingId, setSelectedOfferingId] = useState('');

  const courseQ = useQuery({ queryKey: ['course', courseLookup], queryFn: () => api.get(`/courses/${courseLookup}`) });
  const course = courseQ.data?.data;
  const courseId = course?.id;

  const versionsQ = useQuery({
    queryKey: ['course-versions', courseId],
    queryFn: () => api.get(`/courses/${courseId}/versions`),
    enabled: Boolean(courseId && versionsOpen)
  });

  const categoriesQ = useQuery({
    queryKey: ['course-categories'],
    queryFn: () => api.get('/courses/categories'),
    enabled: editCourseOpen
  });

  const allCoursesRefQ = useQuery({
    queryKey: ['courses', 'all-ref'],
    queryFn: () => api.get('/courses?limit=100'),
    enabled: editCourseOpen
  });

  const assetsQ = useQuery({
    queryKey: ['storage', 'assets'],
    queryFn: () => api.get('/storage/assets'),
    enabled: hasPermission('courses', 'edit')
  });

  const offeringsQ = useQuery({
    queryKey: ['course-offerings', courseId],
    queryFn: () => api.get(`/enrollments/offerings?courseId=${courseId}`),
    enabled: Boolean(courseId && hasPermission('enrollments', 'view'))
  });

  const myEnrollQ = useQuery({
    queryKey: ['enrollments', 'mine'],
    queryFn: () => api.get('/enrollments?mine=true'),
    enabled: hasPermission('enrollments', 'view')
  });
  const myEnrollment = (myEnrollQ.data?.data || []).find(
    (e) => e.course_id === courseId && !['cancelled', 'dropped', 'rejected'].includes(e.status)
  );

  const progressQ = useQuery({
    queryKey: ['progress', myEnrollment?.id],
    queryFn: () => api.get(`/progress/enrollment/${myEnrollment.id}`),
    enabled: Boolean(myEnrollment?.id)
  });

  const flatCourseLessons = (course?.modules || []).flatMap((m) => m.lessons || []);
  const requestedLessonId = searchParams.get('lessonId');

  useEffect(() => {
    if (!course || activeLesson || flatCourseLessons.length === 0) return;
    if (requestedLessonId) {
      const requested = flatCourseLessons.find((l) => l.id === requestedLessonId);
      if (requested) {
        setActiveLesson(requested);
        return;
      }
    }
    if (myEnrollment && progressQ.data?.data?.lessons) {
      const pLessons = progressQ.data.data.lessons;
      const inProgress = pLessons.find((p) => !p.is_completed && Number(p.last_position_seconds) > 0);
      const nextUncompleted = pLessons.find((p) => !p.is_completed);
      const targetId = inProgress?.lesson_id || inProgress?.id || nextUncompleted?.lesson_id || nextUncompleted?.id;
      const matched = targetId ? flatCourseLessons.find((l) => l.id === targetId) : null;
      if (matched) {
        setActiveLesson(matched);
      }
    }
  }, [course?.id, myEnrollment?.id, progressQ.data, requestedLessonId]);

  useEffect(() => {
    if (!activeLesson?.id || flatCourseLessons.length === 0) return;
    const refreshed = flatCourseLessons.find((l) => l.id === activeLesson.id);
    if (refreshed && refreshed !== activeLesson) {
      setActiveLesson(refreshed);
    }
  }, [course]);

  const addModMut = useMutation({
    mutationFn: (payload) => api.post(`/courses/${courseId}/modules`, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['course', courseLookup] });
      qc.invalidateQueries({ queryKey: ['progress'] });
      qc.invalidateQueries({ queryKey: ['enrollments'] });
      setModTitle('');
      setModDescription('');
      addToast({ title: 'Module added', message: 'Course structure updated.', type: 'success' });
    },
    onError: (err) => addToast({ title: 'Module error', message: err.message, type: 'error' })
  });

  const updateModMut = useMutation({
    mutationFn: ({ moduleId, title, description, sortOrder }) =>
      api.patch(`/courses/${courseId}/modules/${moduleId}`, {
        title,
        description: description || null,
        ...(sortOrder !== '' && sortOrder !== null && sortOrder !== undefined ? { sortOrder: Number(sortOrder) } : {})
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['course', courseLookup] });
      qc.invalidateQueries({ queryKey: ['courses'] });
      setEditModTarget(null);
      addToast({ title: 'Module updated', message: 'Module details saved.', type: 'success' });
    },
    onError: (err) => addToast({ title: 'Update failed', message: err.message, type: 'error' })
  });

  const deleteModMut = useMutation({
    mutationFn: (moduleId) => api.delete(`/courses/${courseId}/modules/${moduleId}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['course', courseLookup] });
      qc.invalidateQueries({ queryKey: ['progress'] });
      qc.invalidateQueries({ queryKey: ['enrollments', 'mine'] });
      qc.invalidateQueries({ queryKey: ['enrollments'] });
      qc.invalidateQueries({ queryKey: ['courses'] });
      setDeleteModTarget(null);
      setActiveLesson(null);
      addToast({ title: 'Module deleted', message: 'Module, lessons, and completion progress updated.', type: 'info' });
    },
    onError: (err) => addToast({ title: 'Delete failed', message: err.message, type: 'error' })
  });

  const buildLessonPayload = (p) => ({
    title: p.title,
    contentType: p.contentType,
    bodyMarkdown: p.bodyMarkdown || null,
    externalUrl: p.externalUrl || null,
    assetId: p.assetId || null,
    captionAssetId: p.captionAssetId || null,
    transcript: p.transcript || null,
    language: p.language || 'en',
    translations: p.translations || {},
    durationMinutes: Number(p.durationMinutes) || 15,
    isRequired: p.isRequired !== false
  });

  const addLessonMut = useMutation({
    mutationFn: (p) =>
      api.post(`/courses/${courseId}/modules/${p.moduleId}/lessons`, {
        ...buildLessonPayload(p),
        altText: p.altText || undefined
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['course', courseLookup] });
      qc.invalidateQueries({ queryKey: ['progress'] });
      qc.invalidateQueries({ queryKey: ['enrollments', 'mine'] });
      qc.invalidateQueries({ queryKey: ['enrollments'] });
      qc.invalidateQueries({ queryKey: ['courses'] });
      setLessonForm(emptyLessonForm);
      setTransDraft({ title: '', bodyMarkdown: '', transcript: '' });
      addToast({ title: 'Lesson added', message: 'Lesson saved to module.', type: 'success' });
    },
    onError: (err) => addToast({ title: 'Error', message: err.message, type: 'error' })
  });

  const updateLessonMut = useMutation({
    mutationFn: (p) =>
      api.patch(`/courses/${courseId}/lessons/${p.id}`, {
        ...buildLessonPayload(p),
        moduleId: p.moduleId || undefined,
        altText: p.altText,
        ...(p.sortOrder !== '' && p.sortOrder !== null && p.sortOrder !== undefined ? { sortOrder: Number(p.sortOrder) } : {})
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['course', courseLookup] });
      qc.invalidateQueries({ queryKey: ['progress'] });
      qc.invalidateQueries({ queryKey: ['enrollments', 'mine'] });
      qc.invalidateQueries({ queryKey: ['enrollments'] });
      qc.invalidateQueries({ queryKey: ['courses'] });
      setEditLessonTarget(null);
      addToast({ title: 'Lesson updated', message: 'Lesson details saved.', type: 'success' });
    },
    onError: (err) => addToast({ title: 'Update failed', message: err.message, type: 'error' })
  });

  const openEditLesson = (lesson, modId) => {
    const cleanTranslations = Object.fromEntries(
      Object.entries(lesson.translations || {}).filter(([k]) => k !== '_accessibility')
    );
    const baseLang = lesson.language || 'en';
    const nextTransLang = LANGUAGE_OPTIONS.find((l) => l.code !== baseLang)?.code || 'es';
    setEditTransLang(nextTransLang);
    setEditTransDraft({ title: '', bodyMarkdown: '', transcript: '' });
    setEditLessonTarget({
      id: lesson.id,
      moduleId: lesson.module_id || modId || '',
      title: lesson.title || '',
      contentType: lesson.content_type || 'text',
      bodyMarkdown: lesson.body_markdown || '',
      externalUrl: lesson.external_url || '',
      assetId: lesson.asset_id || '',
      captionAssetId: lesson.caption_asset_id || '',
      captionShortUrl: lesson.caption_url || '',
      transcript: lesson.transcript || '',
      altText: lesson.alt_text || '',
      language: baseLang,
      translations: cleanTranslations,
      durationMinutes: lesson.duration_minutes ?? 15,
      sortOrder: lesson.sort_order ?? '',
      isRequired: lesson.is_required !== false
    });
  };

  /** Uploads a media or caption file to storage and patches the target lesson state. */
  const handleLessonFileUpload = async (file, setTarget, kind) => {
    if (!file) return;
    const isCaption = kind === 'caption';
    const setBusy = isCaption ? setCaptionUploading : setAssetUploading;
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await api.post('/storage/upload', fd);
      const asset = res.data;
      setTarget((prev) => {
        if (!prev) return prev;
        if (isCaption) {
          return { ...prev, captionAssetId: asset.id, captionShortUrl: asset.shortUrl || '' };
        }
        return {
          ...prev,
          assetId: asset.id,
          externalUrl: asset.shortUrl || '',
          contentType: asset.asset_kind || prev.contentType
        };
      });
      if (!isCaption) qc.invalidateQueries({ queryKey: ['storage', 'assets'] });
      addToast({
        title: isCaption ? 'Captions uploaded' : 'Uploaded to storage',
        message: asset.shortUrl ? `Short link ${asset.shortUrl}` : asset.file_name,
        type: 'success'
      });
    } catch (err) {
      addToast({ title: isCaption ? 'Caption upload failed' : 'Upload failed', message: err.message, type: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const deleteLessonMut = useMutation({
    mutationFn: (lessonId) => api.delete(`/courses/${courseId}/lessons/${lessonId}`),
    onSuccess: (_res, deletedId) => {
      qc.invalidateQueries({ queryKey: ['course', courseLookup] });
      qc.invalidateQueries({ queryKey: ['progress'] });
      qc.invalidateQueries({ queryKey: ['enrollments', 'mine'] });
      qc.invalidateQueries({ queryKey: ['enrollments'] });
      qc.invalidateQueries({ queryKey: ['courses'] });
      if (activeLesson?.id === deletedId) setActiveLesson(null);
      addToast({ title: 'Lesson deleted', message: 'Lesson removed and progress recalculated.', type: 'info' });
    }
  });

  const deleteCourseMut = useMutation({
    mutationFn: () => api.delete(`/courses/${courseId}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['courses'] });
      addToast({ title: 'Course deleted', message: 'Returned to courses catalog.', type: 'info' });
      navigate('/courses');
    },
    onError: (err) => addToast({ title: 'Delete failed', message: err.message, type: 'error' })
  });

  const updateCourseMut = useMutation({
    mutationFn: (p) => api.patch(`/courses/${courseId}`, p),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['course', courseLookup] });
      qc.invalidateQueries({ queryKey: ['courses'] });
      qc.invalidateQueries({ queryKey: ['progress'] });
      qc.invalidateQueries({ queryKey: ['enrollments'] });
      setEditCourseOpen(false);
      addToast({ title: 'Course updated', message: 'Settings saved.', type: 'success' });
    },
    onError: (err) => addToast({ title: 'Update failed', message: err.message, type: 'error' })
  });

  const createVersionMut = useMutation({
    mutationFn: (p) => api.post(`/courses/${courseId}/versions`, p),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['course-versions', courseId] });
      qc.invalidateQueries({ queryKey: ['course', courseLookup] });
      setVersionForm({ title: '', changelog: '' });
      addToast({ title: `Version v${res.data?.version_number || ''} created`, message: 'Active course snapshot switched to the new version.', type: 'success' });
    },
    onError: (err) => addToast({ title: 'Version error', message: err.message, type: 'error' })
  });

  const restoreVersionMut = useMutation({
    mutationFn: (versionId) => api.post(`/courses/${courseId}/versions/${versionId}/restore`, {}),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['course-versions', courseId] });
      qc.invalidateQueries({ queryKey: ['course', courseLookup] });
      qc.invalidateQueries({ queryKey: ['progress'] });
      qc.invalidateQueries({ queryKey: ['enrollments', 'mine'] });
      qc.invalidateQueries({ queryKey: ['enrollments'] });
      qc.invalidateQueries({ queryKey: ['courses'] });
      setActiveLesson(null);
      addToast({ title: `Restored v${res.data?.version_number || ''}`, message: 'Course structure switched to restored version.', type: 'success' });
    },
    onError: (err) => addToast({ title: 'Restore failed', message: err.message, type: 'error' })
  });

  const enrollSelfMut = useMutation({
    mutationFn: (offeringId) => api.post('/enrollments', { courseId, offeringId: offeringId || null }),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['enrollments', 'mine'] });
      qc.invalidateQueries({ queryKey: ['enrollments'] });
      qc.invalidateQueries({ queryKey: ['courses'] });
      qc.invalidateQueries({ queryKey: ['course-offerings', courseId] });
      qc.invalidateQueries({ queryKey: ['notifications'] });
      const created = res.data?.[0];
      const msg =
        created?.status === 'pending_approval'
          ? 'Enrollment request submitted for approval.'
          : created?.status === 'waitlisted'
          ? `Added to waitlist at position #${created.waitlist_position}.`
          : 'You are now enrolled in this course.';
      addToast({ title: 'Enrollment updated', message: msg, type: 'success' });
    },
    onError: (err) => addToast({ title: 'Enrollment failed', message: err.message, type: 'error' })
  });

  const savePositionMut = useMutation({
    mutationFn: ({ lessonId, positionSeconds, isCompleted }) =>
      api.post('/progress/lesson', {
        enrollmentId: myEnrollment.id,
        lessonId,
        positionSeconds,
        durationSeconds: 0,
        isCompleted: Boolean(isCompleted)
      })
  });

  const completeLessonMut = useMutation({
    mutationFn: (lessonId) =>
      api.post('/progress/lesson', {
        enrollmentId: myEnrollment.id,
        lessonId,
        isCompleted: true,
        timeSpentSeconds: 300
      }),
    onSuccess: (res, lessonId) => {
      qc.setQueryData(['progress', myEnrollment.id], (old) => {
        if (!old?.data) return old;
        return {
          ...old,
          data: {
            ...old.data,
            completion: res.data?.completion || old.data.completion,
            lessons: (old.data.lessons || []).map((l) =>
              (l.lesson_id || l.id) === lessonId ? { ...l, is_completed: true } : l
            )
          }
        };
      });
      qc.invalidateQueries({ queryKey: ['progress', myEnrollment.id] });
      qc.invalidateQueries({ queryKey: ['enrollments', 'mine'] });
      qc.invalidateQueries({ queryKey: ['enrollments'] });
      qc.invalidateQueries({ queryKey: ['notifications'] });
      addToast({
        title: 'Progress recorded',
        message: `Course completion: ${res.data.completion.completion_percent}%`,
        type: 'success'
      });
    },
    onError: (err) => addToast({ title: 'Progress update failed', message: err.message, type: 'error' })
  });

  const copyText = async (urlPath) => {
    const full = `${window.location.origin}${urlPath}`;
    try {
      await navigator.clipboard.writeText(full);
      addToast({ title: 'Copied short URL', message: full, type: 'success' });
    } catch {
      addToast({ title: 'Short URL', message: full, type: 'info' });
    }
  };

  if (courseQ.isLoading || !course) return <LoadingSkeleton rows={6} />;

  const completedSet = new Set(
    (progressQ.data?.data?.lessons || [])
      .filter((l) => l.is_completed)
      .map((l) => l.lesson_id || l.id)
  );
  const completionPct = progressQ.data?.data?.completion?.completion_percent ?? myEnrollment?.completion_percent ?? 0;

  const openEditCourse = () => {
    const cp = course.completion_policy || {};
    const cpMode =
      cp.mode === 'custom' ||
      (cp.mode !== 'inherit' && (cp.require_assessment_pass === true || cp.require_all_required_lessons === false))
        ? 'custom'
        : 'inherit';
    setCourseEditForm({
      title: course.title || '',
      code: course.code || '',
      categoryId: course.category_id || '',
      summary: course.summary || '',
      language: course.language || 'en',
      deliveryMode: course.delivery_mode || 'self_paced',
      estimatedMinutes: course.estimated_minutes || 60,
      isTemplate: Boolean(course.is_template),
      isMandatory: Boolean(course.is_mandatory),
      prerequisiteCourseIds: Array.isArray(course.prerequisite_course_ids) ? course.prerequisite_course_ids : [],
      licenseType: course.licensing?.licenseType || 'proprietary',
      licenseAttribution: course.licensing?.attribution || '',
      altText: course.alt_text || '',
      completionPolicyMode: cpMode,
      requireAllRequiredLessons: cp.require_all_required_lessons !== false,
      requireAssessmentPass: Boolean(cp.require_assessment_pass)
    });
    setEditCourseOpen(true);
  };

  const reusableAssets = (assetsQ.data?.data || []).filter((a) => a.is_reusable !== false && a.metadata?.licensing?.licenseType !== 'restricted');

  // Resolve translated view of activeLesson
  const activeLessonTranslationLangs = activeLesson
    ? Object.keys(activeLesson.translations || {}).filter((k) => k !== '_accessibility')
    : [];
  const effectiveLang =
    viewerLang && activeLesson?.translations?.[viewerLang]
      ? viewerLang
      : activeLesson?.language || 'en';
  const translatedEntry =
    viewerLang && activeLesson?.translations?.[viewerLang] ? activeLesson.translations[viewerLang] : null;
  const activeTitle = translatedEntry?.title || activeLesson?.title;
  const activeBody = translatedEntry?.bodyMarkdown || activeLesson?.body_markdown;
  const activeTranscript = translatedEntry?.transcript || activeLesson?.transcript;
  const activeMediaSrc = activeLesson?.media_url || activeLesson?.external_url || '';

  return (
    <div className="space-y-6">
      <div className="card p-6 flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-4">
          {course.thumbnail_url ? (
            <img src={course.thumbnail_url} alt={course.alt_text || course.title} className="w-16 h-16 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0" />
          ) : (
            <div className="w-16 h-16 rounded-xl bg-brand-soft text-brand flex items-center justify-center shrink-0">
              <BookOpen className="w-6 h-6" />
            </div>
          )}
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold">{course.title}</h1>
              <StatusBadge status={course.status} />
              {course.is_template && (
                <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800">
                  Template
                </span>
              )}
              {course.category?.name && (
                <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  {course.category.name}
                </span>
              )}
              <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 uppercase">
                v{course.currentVersion?.version_number || 1} ({course.versionsCount || 1} ver)
              </span>
              {course.short_code && (
                <button
                  type="button"
                  onClick={() => copyText(`/c/${course.short_code}`)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-mono border badge-brand"
                  title="Copy short course URL"
                >
                  <Copy className="w-3 h-3" /> /c/{course.short_code}
                </button>
              )}
            </div>
            <p className="text-sm text-slate-500 mt-1">{course.summary || course.description}</p>
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 mt-2">
              <span className="inline-flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                License: <strong className="text-slate-700 dark:text-slate-300">{formatLicenseLabel(course.licensing?.licenseType)}</strong>
                {course.licensing?.attribution ? ` (${course.licensing.attribution})` : ''}
              </span>
              <span>Language: <strong>{(course.language || 'en').toUpperCase()}</strong></span>
              {(course.prerequisites || []).length > 0 && (
                <span className="text-amber-600 dark:text-amber-400">
                  Prerequisites: {course.prerequisites.map((p) => p.title).join(', ')}
                </span>
              )}
            </div>
            {hasPermission('courses', 'edit') && (
              <div className="flex flex-wrap items-center gap-2 mt-3">
                <button type="button" className="btn-secondary text-xs py-1 px-2.5" onClick={openEditCourse}>
                  <Pencil className="w-3.5 h-3.5" /> Edit Course Settings
                </button>
                <button type="button" className="btn-secondary text-xs py-1 px-2.5" onClick={() => setVersionsOpen(true)}>
                  <History className="w-3.5 h-3.5" /> Version History ({course.versionsCount || 1})
                </button>
                <label className="btn-secondary text-xs py-1 px-2.5 cursor-pointer">
                  <ImageIcon className="w-3.5 h-3.5" /> Change Cover Image
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      try {
                        const fd = new FormData();
                        fd.append('file', file);
                        const res = await api.post('/storage/upload', fd);
                        await updateCourseMut.mutateAsync({ thumbnailAssetId: res.data.id });
                      } catch (err) {
                        addToast({ title: 'Upload failed', message: err.message, type: 'error' });
                      }
                      e.target.value = '';
                    }}
                  />
                </label>
                {hasPermission('courses', 'delete') && (
                  <button
                    type="button"
                    className="btn-secondary text-xs py-1 px-2.5 text-rose-600"
                    onClick={() => setDeleteCourseOpen(true)}
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Delete Course
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
        {myEnrollment ? (
          <div className="min-w-[220px] space-y-2">
            <div className="flex flex-wrap items-center justify-end gap-1.5">
              {myEnrollment.cohort_name && (
                <span className="px-2 py-0.5 rounded-full text-[11px] bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                  {myEnrollment.cohort_name}
                </span>
              )}
              {myEnrollment.status === 'waitlisted' && (
                <StatusBadge status={`waitlisted (#${myEnrollment.waitlist_position || 1})`} />
              )}
              {myEnrollment.status === 'pending_approval' && <StatusBadge status="pending_approval" />}
              {myEnrollment.is_expired || myEnrollment.status === 'expired' ? (
                <button
                  type="button"
                  disabled
                  className="btn-secondary px-2.5 py-1 text-xs opacity-70 cursor-not-allowed text-rose-600"
                  title="This enrollment has expired or passed its due date and cannot be re-enrolled."
                >
                  <Ban className="w-3.5 h-3.5" /> Expired
                </button>
              ) : (
                <button
                  type="button"
                  disabled
                  className="btn-secondary px-2.5 py-1 text-xs opacity-75 cursor-not-allowed"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> {myEnrollment.status === 'active' || myEnrollment.status === 'completed' ? 'Enrolled' : myEnrollment.status.replace('_', ' ')}
                </button>
              )}
            </div>
            {myEnrollment.due_date && (
              <p className={`text-[11px] text-right ${myEnrollment.is_expired ? 'text-rose-600 font-semibold' : 'text-slate-500'}`}>
                Due: {formatDateTime(myEnrollment.due_date)}{myEnrollment.is_expired && myEnrollment.status !== 'completed' ? ' (Overdue)' : ''}
              </p>
            )}
            <div className="flex justify-between text-xs font-semibold mb-1">
              <span>Lesson Progress</span>
              <span>{completionPct}%</span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div className="h-full bg-emerald-500 transition-all" style={{ width: `${completionPct}%` }} />
            </div>
            {(() => {
              const comp = progressQ.data?.data?.completion;
              const assessState = comp?.assessment_passed ?? myEnrollment.assessment_passed;
              return (
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 pt-0.5">
                  <span>
                    Assessment:{' '}
                    <strong className={assessState === true ? 'text-emerald-600 dark:text-emerald-400' : assessState === false ? 'text-rose-600 dark:text-rose-400' : 'text-slate-500'}>
                      {assessState === true ? 'Passed' : assessState === false ? 'Not Passed' : 'Pending'}
                    </strong>
                  </span>
                  {myEnrollment.last_activity_at && (
                    <span>Last active: {formatDateTime(myEnrollment.last_activity_at)}</span>
                  )}
                </div>
              );
            })()}
          </div>
        ) : course.status === 'published' && hasPermission('enrollments', 'create') ? (
          <div className="flex flex-wrap items-center gap-2">
            {(offeringsQ.data?.data || []).filter((o) => o.is_active).length > 0 && (
              <select
                aria-label="Select cohort"
                className="input-field py-1.5 text-xs w-56"
                value={selectedOfferingId}
                onChange={(e) => setSelectedOfferingId(e.target.value)}
              >
                <option value="">Open / Self-paced enrollment</option>
                {(offeringsQ.data?.data || [])
                  .filter((o) => o.is_active)
                  .map((o) => (
                    <option key={o.id} value={o.id} disabled={o.is_expired}>
                      {o.cohort_name} ({o.delivery_mode.replace('_', ' ')}{o.capacity ? ` · ${o.active_count}/${o.capacity}` : ''}){o.is_expired ? ' [Expired]' : ''}
                    </option>
                  ))}
              </select>
            )}
            {(() => {
              const chosenOffering = (offeringsQ.data?.data || []).find((o) => o.id === selectedOfferingId);
              const blocked = Boolean(chosenOffering?.is_expired);
              return (
                <button
                  type="button"
                  disabled={enrollSelfMut.isPending || blocked}
                  onClick={() => enrollSelfMut.mutate(selectedOfferingId || null)}
                  className={blocked ? 'btn-secondary text-xs opacity-70 cursor-not-allowed' : 'btn-primary text-xs'}
                >
                  {enrollSelfMut.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {blocked ? 'Cohort Expired' : enrollSelfMut.isPending ? 'Enrolling...' : 'Enroll in Course'}
                </button>
              );
            })()}
          </div>
        ) : null}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Curriculum Tree */}
        <div className="space-y-4">
          {(course.modules || []).map((mod) => (
            <div key={mod.id} className="card p-4 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="text-sm font-bold truncate">{mod.title}</h3>
                  {mod.description && <p className="text-[11px] text-slate-500 mt-0.5">{mod.description}</p>}
                </div>
                {hasPermission('courses', 'edit') && (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      className="p-1 rounded-lg text-slate-400 hover:text-brand hover:bg-brand-soft"
                      onClick={() => {
                        setEditLessonTarget(null);
                        setEditModTarget({
                          id: mod.id,
                          title: mod.title || '',
                          description: mod.description || '',
                          sortOrder: mod.sort_order ?? ''
                        });
                      }}
                      title="Edit module & lessons"
                      aria-label={`Edit module ${mod.title}`}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                      onClick={() => setDeleteModTarget(mod)}
                      title="Delete module"
                      aria-label={`Delete module ${mod.title}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
              <div className="space-y-1">
                {(mod.lessons || []).map((lesson) => {
                  const done = completedSet.has(lesson.id);
                  const langCount = Object.keys(lesson.translations || {}).filter((k) => k !== '_accessibility').length;
                  return (
                    <div key={lesson.id} className="flex items-center gap-1">
                      <button
                        onClick={() => {
                          setActiveLesson(lesson);
                          setViewerLang('');
                        }}
                        className={`flex-1 min-w-0 text-left px-3 py-2 rounded-lg text-xs flex items-center justify-between gap-2 transition ${
                          activeLesson?.id === lesson.id ? 'bg-brand-soft text-brand font-semibold' : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <span className="flex items-center gap-2 truncate">
                          {done ? <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" /> : <Play className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
                          <span className="truncate">{lesson.title}</span>
                        </span>
                        <span className="text-[10px] text-slate-400 shrink-0">
                          {langCount > 0 ? `${langCount + 1}L · ` : ''}{lesson.duration_minutes}m
                        </span>
                      </button>
                      {hasPermission('courses', 'edit') && (
                        <button
                          type="button"
                          onClick={() => deleteLessonMut.mutate(lesson.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 shrink-0"
                          title="Delete lesson"
                          aria-label={`Delete lesson ${lesson.title}`}
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}

          {hasPermission('courses', 'edit') && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                addModMut.mutate({ title: modTitle, description: modDescription || undefined });
              }}
              className="card p-4 space-y-2.5"
            >
              <p className="text-sm font-semibold">Add Module</p>
              <div>
                <label className="block text-xs font-semibold mb-1">Module Title <span className="text-rose-500">*</span></label>
                <input className="input-field" required placeholder="e.g. Module 2: Threat Modeling" value={modTitle} onChange={(e) => setModTitle(e.target.value)} />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Description (Optional)</label>
                <input className="input-field" placeholder="Brief summary of this module" value={modDescription} onChange={(e) => setModDescription(e.target.value)} />
              </div>
              <button type="submit" disabled={addModMut.isPending} className="btn-secondary w-full text-xs">
                <Plus className="w-3.5 h-3.5" /> {addModMut.isPending ? 'Adding...' : 'Add Module'}
              </button>
            </form>
          )}
        </div>

        {/* Lesson Player & Authoring */}
        <div className="lg:col-span-2 space-y-4">
          {activeLesson ? (
            <div className="card p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs mb-1">
                    <span className="uppercase font-semibold text-brand">{activeLesson.content_type}</span>
                    <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono uppercase">{effectiveLang}</span>
                    {activeLesson.media_license?.licenseType && (
                      <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                        {formatLicenseLabel(activeLesson.media_license.licenseType)}
                      </span>
                    )}
                    {activeLesson.caption_url && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                        <Captions className="w-3 h-3" /> CC
                      </span>
                    )}
                  </div>
                  <h2 className="text-xl font-bold">{activeTitle}</h2>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {activeLessonTranslationLangs.length > 0 && (
                    <div className="flex items-center gap-1.5">
                      <Languages className="w-4 h-4 text-slate-400" />
                      <select
                        aria-label="Lesson language"
                        className="input-field py-1 text-xs w-32"
                        value={viewerLang}
                        onChange={(e) => setViewerLang(e.target.value)}
                      >
                        <option value="">Default ({(activeLesson.language || 'en').toUpperCase()})</option>
                        {activeLessonTranslationLangs.map((lc) => (
                          <option key={lc} value={lc}>{LANGUAGE_OPTIONS.find((l) => l.code === lc)?.label || lc.toUpperCase()}</option>
                        ))}
                      </select>
                    </div>
                  )}
                  {myEnrollment && (() => {
                    const isLessonDone = completedSet.has(activeLesson.id);
                    return (
                      <button
                        type="button"
                        onClick={() => completeLessonMut.mutate(activeLesson.id)}
                        disabled={isLessonDone || completeLessonMut.isPending}
                        className={isLessonDone ? 'btn-secondary opacity-75 cursor-not-allowed' : 'btn-primary'}
                      >
                        <CheckCircle2 className={`w-4 h-4 ${isLessonDone ? 'text-emerald-500' : ''}`} />
                        {completeLessonMut.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        {isLessonDone ? 'Complete' : completeLessonMut.isPending ? 'Marking...' : 'Mark Complete'}
                      </button>
                    );
                  })()}
                </div>
              </div>

              {/* Media Players */}
              {activeLesson.content_type === 'image' && activeMediaSrc && (
                <figure className="space-y-1">
                  <img
                    src={activeMediaSrc}
                    alt={activeLesson.alt_text || activeTitle}
                    className="max-h-80 rounded-xl border border-slate-200 dark:border-slate-700 object-contain bg-slate-50 dark:bg-slate-900"
                  />
                  {activeLesson.alt_text && (
                    <figcaption className="text-xs text-slate-500">Alt text: {activeLesson.alt_text}</figcaption>
                  )}
                </figure>
              )}

              {activeLesson.content_type === 'video' && activeMediaSrc && (
                <video
                  controls
                  className="w-full max-h-96 rounded-xl bg-black border border-slate-200 dark:border-slate-700"
                  src={activeMediaSrc}
                  onLoadedMetadata={(e) => {
                    const pRec = (progressQ.data?.data?.lessons || []).find((l) => (l.lesson_id || l.id) === activeLesson.id);
                    const pos = Number(pRec?.last_position_seconds || 0);
                    if (pos > 0 && pos < (e.currentTarget.duration || Infinity)) {
                      e.currentTarget.currentTime = pos;
                    }
                  }}
                  onPause={(e) => {
                    if (myEnrollment) {
                      savePositionMut.mutate({
                        lessonId: activeLesson.id,
                        positionSeconds: Math.floor(e.currentTarget.currentTime),
                        isCompleted: completedSet.has(activeLesson.id)
                      });
                    }
                  }}
                >
                  {activeLesson.caption_url && (
                    <track
                      kind="captions"
                      src={activeLesson.caption_url}
                      srcLang={activeLesson.language || 'en'}
                      label="Captions"
                      default
                    />
                  )}
                </video>
              )}

              {activeLesson.content_type === 'audio' && activeMediaSrc && (
                <audio
                  controls
                  className="w-full"
                  src={activeMediaSrc}
                  onLoadedMetadata={(e) => {
                    const pRec = (progressQ.data?.data?.lessons || []).find((l) => (l.lesson_id || l.id) === activeLesson.id);
                    const pos = Number(pRec?.last_position_seconds || 0);
                    if (pos > 0 && pos < (e.currentTarget.duration || Infinity)) {
                      e.currentTarget.currentTime = pos;
                    }
                  }}
                  onPause={(e) => {
                    if (myEnrollment) {
                      savePositionMut.mutate({
                        lessonId: activeLesson.id,
                        positionSeconds: Math.floor(e.currentTarget.currentTime),
                        isCompleted: completedSet.has(activeLesson.id)
                      });
                    }
                  }}
                >
                  Your browser does not support audio playback.
                </audio>
              )}

              {activeLesson.content_type === 'pdf' && activeMediaSrc && (
                <iframe
                  src={activeMediaSrc}
                  title={activeTitle}
                  className="w-full h-[460px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white"
                />
              )}

              {(activeLesson.content_type === 'presentation' || activeLesson.content_type === 'document') && activeMediaSrc && (
                <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <FileText className="w-6 h-6 text-brand shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">{activeLesson.media_file_name || activeTitle}</p>
                      <p className="text-xs text-slate-500 capitalize">{activeLesson.content_type} attachment ready for viewing</p>
                    </div>
                  </div>
                  <a href={activeMediaSrc} target="_blank" rel="noreferrer" className="btn-primary text-xs shrink-0">
                    <ExternalLink className="w-3.5 h-3.5" /> Open Document
                  </a>
                </div>
              )}

              <div className="prose dark:prose-invert max-w-none text-sm whitespace-pre-wrap bg-slate-50 dark:bg-slate-800/40 p-4 rounded-xl">
                {activeBody || activeMediaSrc || 'Content unit ready.'}
              </div>

              {activeMediaSrc && (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <a
                    href={activeMediaSrc}
                    target="_blank"
                    rel="noreferrer"
                    className="btn-secondary text-xs py-1.5 px-3"
                  >
                    <ExternalLink className="w-3.5 h-3.5" /> Open Attachment ({activeMediaSrc})
                  </a>
                  {activeLesson.caption_url && (
                    <a
                      href={activeLesson.caption_url}
                      target="_blank"
                      rel="noreferrer"
                      className="btn-secondary text-xs py-1.5 px-3"
                    >
                      <Captions className="w-3.5 h-3.5" /> Captions (.vtt)
                    </a>
                  )}
                </div>
              )}

              {activeTranscript && (
                <details className="text-xs text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-xl p-3" open>
                  <summary className="cursor-pointer font-semibold">Accessible Transcript</summary>
                  <p className="mt-2 whitespace-pre-wrap">{activeTranscript}</p>
                </details>
              )}
            </div>
          ) : (
            <div className="card p-10 text-center text-sm text-slate-500">
              Select a lesson on the left to start learning.
            </div>
          )}

          {hasPermission('courses', 'edit') && (course.modules || []).length > 0 && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const moduleId = lessonForm.moduleId || course.modules[0].id;
                addLessonMut.mutate({ ...lessonForm, moduleId });
              }}
              className="card p-5 space-y-3.5"
            >
              <h3 className="text-sm font-semibold">Add Lesson Unit</h3>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Module <span className="text-rose-500">*</span></label>
                  <select className="input-field" value={lessonForm.moduleId || course.modules[0].id} onChange={(e) => setLessonForm({ ...lessonForm, moduleId: e.target.value })}>
                    {course.modules.map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Lesson Title <span className="text-rose-500">*</span></label>
                  <input className="input-field" required placeholder="e.g. Phishing Indicators" value={lessonForm.title} onChange={(e) => setLessonForm({ ...lessonForm, title: e.target.value })} />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Content Type</label>
                  <select className="input-field" value={lessonForm.contentType} onChange={(e) => setLessonForm({ ...lessonForm, contentType: e.target.value })}>
                    <option value="text">Text / Article</option>
                    <option value="pdf">PDF Document</option>
                    <option value="presentation">Slides / Presentation</option>
                    <option value="document">Word / Spreadsheet Document</option>
                    <option value="image">Image</option>
                    <option value="audio">Audio</option>
                    <option value="video">Video</option>
                    <option value="external_link">External Link</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Language & Duration (m)</label>
                  <div className="flex gap-1.5">
                    <select className="input-field text-xs" value={lessonForm.language} onChange={(e) => setLessonForm({ ...lessonForm, language: e.target.value })}>
                      {LANGUAGE_OPTIONS.map((l) => (
                        <option key={l.code} value={l.code}>{l.code.toUpperCase()}</option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={1}
                      className="input-field w-20 text-xs"
                      value={lessonForm.durationMinutes}
                      onChange={(e) => setLessonForm({ ...lessonForm, durationMinutes: e.target.value })}
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Attachment / Media Short URL (or Pick Reusable Resource)</label>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    className="input-field flex-1 min-w-[180px] font-mono text-xs"
                    placeholder="/api/v1/s/... or https://..."
                    value={lessonForm.externalUrl}
                    onChange={(e) => setLessonForm({ ...lessonForm, externalUrl: e.target.value })}
                  />
                  {reusableAssets.length > 0 && (
                    <select
                      className="input-field w-48 text-xs"
                      value={lessonForm.assetId}
                      onChange={(e) => {
                        const found = reusableAssets.find((a) => a.id === e.target.value);
                        if (!found) {
                          setLessonForm((prev) => ({ ...prev, assetId: '' }));
                          return;
                        }
                        setLessonForm((prev) => ({
                          ...prev,
                          assetId: found.id,
                          externalUrl: found.metadata?.shortUrl || prev.externalUrl,
                          contentType: found.asset_kind === 'caption' ? prev.contentType : (found.asset_kind || prev.contentType),
                          altText: found.metadata?.altText || prev.altText
                        }));
                      }}
                    >
                      <option value="">Pick from library...</option>
                      {reusableAssets.map((a) => (
                        <option key={a.id} value={a.id}>{a.file_name} ({a.asset_kind})</option>
                      ))}
                    </select>
                  )}
                  <label className="btn-secondary text-xs cursor-pointer py-2.5">
                    <Upload className="w-3.5 h-3.5" /> {assetUploading ? 'Uploading...' : 'Upload Media File'}
                    <input
                      type="file"
                      className="hidden"
                      disabled={assetUploading}
                      onChange={async (e) => {
                        await handleLessonFileUpload(e.target.files?.[0], setLessonForm, 'media');
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Captions File (.vtt for Video/Audio)</label>
                  <div className="flex items-center gap-2">
                    <label className="btn-secondary text-xs cursor-pointer py-2">
                      <Captions className="w-3.5 h-3.5" /> {captionUploading ? 'Uploading...' : 'Upload .vtt Captions'}
                      <input
                        type="file"
                        accept=".vtt,text/vtt"
                        className="hidden"
                        disabled={captionUploading}
                        onChange={async (e) => {
                          await handleLessonFileUpload(e.target.files?.[0], setLessonForm, 'caption');
                          e.target.value = '';
                        }}
                      />
                    </label>
                    {lessonForm.captionShortUrl && (
                      <span className="text-[11px] font-mono text-brand truncate">{lessonForm.captionShortUrl}</span>
                    )}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Accessibility Alt Text (Images / Media)</label>
                  <input
                    className="input-field"
                    placeholder="Screen-reader description of media"
                    value={lessonForm.altText}
                    onChange={(e) => setLessonForm({ ...lessonForm, altText: e.target.value })}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Lesson Content / Notes</label>
                <textarea className="input-field" rows={3} placeholder="Lesson content / markdown..." value={lessonForm.bodyMarkdown} onChange={(e) => setLessonForm({ ...lessonForm, bodyMarkdown: e.target.value })} />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Transcript / Audio Script (Optional)</label>
                <textarea className="input-field" rows={2} placeholder="Full spoken transcript for accessibility..." value={lessonForm.transcript} onChange={(e) => setLessonForm({ ...lessonForm, transcript: e.target.value })} />
              </div>

              {/* Multilingual Translations Builder */}
              <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/30 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold flex items-center gap-1.5">
                    <Languages className="w-3.5 h-3.5 text-brand" /> Multilingual Lesson Translations (Optional)
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {Object.keys(lessonForm.translations).map((lc) => (
                      <span key={lc} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] bg-brand-soft text-brand font-semibold">
                        {lc.toUpperCase()}
                        <button
                          type="button"
                          onClick={() => {
                            const next = { ...lessonForm.translations };
                            delete next[lc];
                            setLessonForm({ ...lessonForm, translations: next });
                          }}
                          className="hover:text-rose-600"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <select className="input-field text-xs" value={transLang} onChange={(e) => setTransLang(e.target.value)}>
                    {LANGUAGE_OPTIONS.filter((l) => l.code !== lessonForm.language).map((l) => (
                      <option key={l.code} value={l.code}>{l.label} ({l.code})</option>
                    ))}
                  </select>
                  <input
                    className="input-field text-xs sm:col-span-2"
                    placeholder="Translated lesson title..."
                    value={transDraft.title}
                    onChange={(e) => setTransDraft({ ...transDraft, title: e.target.value })}
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    className="input-field text-xs"
                    placeholder="Translated content summary..."
                    value={transDraft.bodyMarkdown}
                    onChange={(e) => setTransDraft({ ...transDraft, bodyMarkdown: e.target.value })}
                  />
                  <div className="flex gap-2">
                    <input
                      className="input-field text-xs flex-1"
                      placeholder="Translated transcript (optional)..."
                      value={transDraft.transcript}
                      onChange={(e) => setTransDraft({ ...transDraft, transcript: e.target.value })}
                    />
                    <button
                      type="button"
                      className="btn-secondary text-xs shrink-0"
                      onClick={() => {
                        if (!transDraft.title && !transDraft.bodyMarkdown) return;
                        setLessonForm((prev) => ({
                          ...prev,
                          translations: {
                            ...prev.translations,
                            [transLang]: { ...transDraft }
                          }
                        }));
                        setTransDraft({ title: '', bodyMarkdown: '', transcript: '' });
                      }}
                    >
                      Add Translation
                    </button>
                  </div>
                </div>
              </div>

              <button type="submit" disabled={addLessonMut.isPending} className="btn-primary text-xs">
                {addLessonMut.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {addLessonMut.isPending ? 'Saving Lesson...' : 'Save Lesson'}
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Version History Modal */}
      <Modal open={versionsOpen} onClose={() => setVersionsOpen(false)} title="Course Version History">
        <div className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createVersionMut.mutate({
                title: versionForm.title || course.title,
                changelog: versionForm.changelog || 'Manual snapshot'
              });
            }}
            className="space-y-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50"
          >
            <p className="text-xs font-semibold">Create New Version Snapshot (Clones current modules & lessons)</p>
            <div>
              <label className="block text-xs font-semibold mb-1">Version Title</label>
              <input
                className="input-field text-xs"
                placeholder={course.title}
                value={versionForm.title}
                onChange={(e) => setVersionForm({ ...versionForm, title: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Changelog / Release Notes</label>
              <input
                className="input-field text-xs"
                placeholder="e.g. Updated Q4 compliance guidelines"
                value={versionForm.changelog}
                onChange={(e) => setVersionForm({ ...versionForm, changelog: e.target.value })}
              />
            </div>
            <button type="submit" disabled={createVersionMut.isPending} className="btn-primary text-xs">
              {createVersionMut.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
              {createVersionMut.isPending ? 'Creating Version...' : 'Create New Version'}
            </button>
          </form>

          <div className="space-y-2 max-h-64 overflow-y-auto">
            {(versionsQ.data?.data || []).map((v) => (
              <div key={v.id} className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-700">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-xs">v{v.version_number}</span>
                    <span className="text-xs font-medium truncate">{v.title}</span>
                    <StatusBadge status={v.status} />
                    {v.is_current && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                        Current
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">{v.changelog || 'No changelog'} · {v.modules_count ?? 0} module(s)</p>
                </div>
                {!v.is_current && (
                  <button
                    type="button"
                    disabled={restoreVersionMut.isPending}
                    className="btn-secondary text-xs px-2.5 py-1 shrink-0"
                    onClick={() => restoreVersionMut.mutate(v.id)}
                  >
                    Restore
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </Modal>

      {/* Edit Course Settings Modal */}
      <Modal open={editCourseOpen} onClose={() => setEditCourseOpen(false)} title="Edit Course Settings">
        {courseEditForm && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateCourseMut.mutate({
                ...courseEditForm,
                categoryId: courseEditForm.categoryId || null,
                completionPolicy: {
                  mode: courseEditForm.completionPolicyMode || 'inherit',
                  require_all_required_lessons: courseEditForm.requireAllRequiredLessons !== false,
                  require_assessment_pass: Boolean(courseEditForm.requireAssessmentPass)
                }
              });
            }}
            className="space-y-3 max-h-[75vh] overflow-y-auto pr-1"
          >
            <div>
              <label className="block text-xs font-semibold mb-1">Course Title <span className="text-rose-500">*</span></label>
              <input className="input-field" required value={courseEditForm.title} onChange={(e) => setCourseEditForm({ ...courseEditForm, title: e.target.value })} />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Category</label>
                <select className="input-field" value={courseEditForm.categoryId} onChange={(e) => setCourseEditForm({ ...courseEditForm, categoryId: e.target.value })}>
                  <option value="">Uncategorized</option>
                  {(categoriesQ.data?.data || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Primary Language</label>
                <select className="input-field" value={courseEditForm.language} onChange={(e) => setCourseEditForm({ ...courseEditForm, language: e.target.value })}>
                  {LANGUAGE_OPTIONS.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Content License</label>
                <select className="input-field" value={courseEditForm.licenseType} onChange={(e) => setCourseEditForm({ ...courseEditForm, licenseType: e.target.value })}>
                  {LICENSE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">License Attribution</label>
                <input className="input-field" value={courseEditForm.licenseAttribution} onChange={(e) => setCourseEditForm({ ...courseEditForm, licenseAttribution: e.target.value })} />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Prerequisite Courses</label>
              <div className="max-h-28 overflow-y-auto border border-slate-200 dark:border-slate-700 rounded-xl p-2 space-y-1">
                {(allCoursesRefQ.data?.data || [])
                  .filter((c) => c.id !== courseId)
                  .map((c) => (
                    <label key={c.id} className="flex items-center gap-2 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        checked={courseEditForm.prerequisiteCourseIds.includes(c.id)}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setCourseEditForm({ ...courseEditForm, prerequisiteCourseIds: [...courseEditForm.prerequisiteCourseIds, c.id] });
                          } else {
                            setCourseEditForm({ ...courseEditForm, prerequisiteCourseIds: courseEditForm.prerequisiteCourseIds.filter((x) => x !== c.id) });
                          }
                        }}
                      />
                      <span className="truncate">{c.title}</span>
                    </label>
                  ))}
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Cover Alt Text</label>
              <input className="input-field" value={courseEditForm.altText} onChange={(e) => setCourseEditForm({ ...courseEditForm, altText: e.target.value })} />
            </div>
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold">Completion Rules</span>
                <select
                  className="input-field py-1 text-xs w-52"
                  value={courseEditForm.completionPolicyMode}
                  onChange={(e) => setCourseEditForm({ ...courseEditForm, completionPolicyMode: e.target.value })}
                >
                  <option value="inherit">Inherit Organization Default</option>
                  <option value="custom">Custom Course Rules</option>
                </select>
              </div>
              {courseEditForm.completionPolicyMode === 'custom' && (
                <div className="flex flex-wrap gap-4 pt-1">
                  <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={courseEditForm.requireAllRequiredLessons}
                      onChange={(e) => setCourseEditForm({ ...courseEditForm, requireAllRequiredLessons: e.target.checked })}
                    />
                    Require all required lessons
                  </label>
                  <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={courseEditForm.requireAssessmentPass}
                      onChange={(e) => setCourseEditForm({ ...courseEditForm, requireAssessmentPass: e.target.checked })}
                    />
                    Require passing assessment(s)
                  </label>
                </div>
              )}
            </div>
            <div className="flex flex-wrap gap-4">
              <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                <input type="checkbox" checked={courseEditForm.isTemplate} onChange={(e) => setCourseEditForm({ ...courseEditForm, isTemplate: e.target.checked })} />
                Reusable Template
              </label>
              <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                <input type="checkbox" checked={courseEditForm.isMandatory} onChange={(e) => setCourseEditForm({ ...courseEditForm, isMandatory: e.target.checked })} />
                Mandatory Compliance
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className="btn-secondary" onClick={() => setEditCourseOpen(false)}>Cancel</button>
              <button type="submit" disabled={updateCourseMut.isPending} className="btn-primary">
                {updateCourseMut.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {updateCourseMut.isPending ? 'Saving...' : 'Save Settings'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Unified Edit Module & Lessons Modal */}
      <Modal
        open={Boolean(editModTarget)}
        onClose={() => {
          setEditModTarget(null);
          setEditLessonTarget(null);
        }}
        title={editLessonTarget ? `Edit Lesson — ${editModTarget?.title || ''}` : 'Edit Module & Lessons'}
        maxWidth="max-w-3xl"
      >
        {editModTarget && !editLessonTarget && (() => {
          const currentMod = (course.modules || []).find((m) => m.id === editModTarget.id);
          const modLessons = currentMod?.lessons || [];
          return (
            <div className="space-y-5 max-h-[75vh] overflow-y-auto pr-1">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  updateModMut.mutate({
                    moduleId: editModTarget.id,
                    title: editModTarget.title.trim(),
                    description: editModTarget.description,
                    sortOrder: editModTarget.sortOrder
                  });
                }}
                className="space-y-3"
              >
                <div>
                  <label className="block text-xs font-semibold mb-1">Module Title <span className="text-rose-500">*</span></label>
                  <input
                    className="input-field"
                    required
                    value={editModTarget.title}
                    onChange={(e) => setEditModTarget({ ...editModTarget, title: e.target.value })}
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-start">
                  <div className="sm:col-span-3">
                    <label className="block text-xs font-semibold mb-1">Description (Optional)</label>
                    <textarea
                      className="input-field"
                      rows={2}
                      placeholder="Brief summary of this module"
                      value={editModTarget.description}
                      onChange={(e) => setEditModTarget({ ...editModTarget, description: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Order</label>
                    <input
                      type="number"
                      min={1}
                      className="input-field"
                      value={editModTarget.sortOrder}
                      onChange={(e) => setEditModTarget({ ...editModTarget, sortOrder: e.target.value })}
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => {
                      setEditModTarget(null);
                      setEditLessonTarget(null);
                    }}
                  >
                    Close
                  </button>
                  <button type="submit" disabled={updateModMut.isPending} className="btn-primary">
                    {updateModMut.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    {updateModMut.isPending ? 'Saving...' : 'Save Module'}
                  </button>
                </div>
              </form>

              <div className="pt-4 border-t border-slate-200 dark:border-slate-700 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Lessons in this Module ({modLessons.length})
                  </h4>
                </div>
                {modLessons.length === 0 ? (
                  <p className="text-xs text-slate-500 py-3 px-3 rounded-xl bg-slate-50 dark:bg-slate-800/40">
                    No lessons inside this module yet. Add lessons using the Add Lesson Unit form.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {modLessons.map((lesson) => (
                      <div
                        key={lesson.id}
                        className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold truncate">{lesson.title}</p>
                          <p className="text-[11px] text-slate-500 uppercase">
                            {lesson.content_type} · {lesson.duration_minutes}m · {(lesson.language || 'en').toUpperCase()}
                          </p>
                        </div>
                        <button
                          type="button"
                          className="btn-secondary text-xs py-1 px-2.5 shrink-0"
                          onClick={() => openEditLesson(lesson, editModTarget.id)}
                        >
                          <Pencil className="w-3 h-3" /> Edit Lesson
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })()}

        {editModTarget && editLessonTarget && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateLessonMut.mutate({ ...editLessonTarget, title: editLessonTarget.title.trim() });
            }}
            className="space-y-3.5 max-h-[75vh] overflow-y-auto pr-1"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-700">
              <button
                type="button"
                className="text-xs font-semibold text-brand hover:underline"
                onClick={() => setEditLessonTarget(null)}
              >
                ← Back to Module &amp; Lessons List
              </button>
              <span className="text-[11px] text-slate-400">Editing lesson settings</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Module <span className="text-rose-500">*</span></label>
                <select
                  className="input-field"
                  value={editLessonTarget.moduleId}
                  onChange={(e) => setEditLessonTarget({ ...editLessonTarget, moduleId: e.target.value })}
                >
                  {(course.modules || []).map((m) => (
                    <option key={m.id} value={m.id}>{m.title}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Lesson Title <span className="text-rose-500">*</span></label>
                <input
                  className="input-field"
                  required
                  value={editLessonTarget.title}
                  onChange={(e) => setEditLessonTarget({ ...editLessonTarget, title: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Content Type</label>
                <select
                  className="input-field"
                  value={editLessonTarget.contentType}
                  onChange={(e) => setEditLessonTarget({ ...editLessonTarget, contentType: e.target.value })}
                >
                  <option value="text">Text / Article</option>
                  <option value="pdf">PDF Document</option>
                  <option value="presentation">Slides / Presentation</option>
                  <option value="document">Word / Spreadsheet Document</option>
                  <option value="image">Image</option>
                  <option value="audio">Audio</option>
                  <option value="video">Video</option>
                  <option value="external_link">External Link</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Language &amp; Duration (m)</label>
                <div className="flex gap-1.5">
                  <select
                    className="input-field text-xs"
                    value={editLessonTarget.language}
                    onChange={(e) => setEditLessonTarget({ ...editLessonTarget, language: e.target.value })}
                  >
                    {LANGUAGE_OPTIONS.map((l) => (
                      <option key={l.code} value={l.code}>{l.code.toUpperCase()}</option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={1}
                    className="input-field w-20 text-xs"
                    value={editLessonTarget.durationMinutes}
                    onChange={(e) => setEditLessonTarget({ ...editLessonTarget, durationMinutes: e.target.value })}
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Attachment / Media Short URL (or Pick Reusable Resource)</label>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  className="input-field flex-1 min-w-[180px] font-mono text-xs"
                  placeholder="/api/v1/s/... or https://..."
                  value={editLessonTarget.externalUrl}
                  onChange={(e) => setEditLessonTarget({ ...editLessonTarget, externalUrl: e.target.value })}
                />
                {reusableAssets.length > 0 && (
                  <select
                    className="input-field w-48 text-xs"
                    value={editLessonTarget.assetId}
                    onChange={(e) => {
                      const found = reusableAssets.find((a) => a.id === e.target.value);
                      if (!found) {
                        setEditLessonTarget((prev) => ({ ...prev, assetId: '' }));
                        return;
                      }
                      setEditLessonTarget((prev) => ({
                        ...prev,
                        assetId: found.id,
                        externalUrl: found.metadata?.shortUrl || prev.externalUrl,
                        contentType: found.asset_kind === 'caption' ? prev.contentType : (found.asset_kind || prev.contentType),
                        altText: found.metadata?.altText || prev.altText
                      }));
                    }}
                  >
                    <option value="">Pick from library...</option>
                    {reusableAssets.map((a) => (
                      <option key={a.id} value={a.id}>{a.file_name} ({a.asset_kind})</option>
                    ))}
                  </select>
                )}
                <label className="btn-secondary text-xs cursor-pointer py-2.5">
                  <Upload className="w-3.5 h-3.5" /> {assetUploading ? 'Uploading...' : 'Upload Media File'}
                  <input
                    type="file"
                    className="hidden"
                    disabled={assetUploading}
                    onChange={async (e) => {
                      await handleLessonFileUpload(e.target.files?.[0], setEditLessonTarget, 'media');
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Captions File (.vtt for Video/Audio)</label>
                <div className="flex items-center gap-2">
                  <label className="btn-secondary text-xs cursor-pointer py-2">
                    <Captions className="w-3.5 h-3.5" /> {captionUploading ? 'Uploading...' : 'Upload .vtt Captions'}
                    <input
                      type="file"
                      accept=".vtt,text/vtt"
                      className="hidden"
                      disabled={captionUploading}
                      onChange={async (e) => {
                        await handleLessonFileUpload(e.target.files?.[0], setEditLessonTarget, 'caption');
                        e.target.value = '';
                      }}
                    />
                  </label>
                  {editLessonTarget.captionShortUrl && (
                    <span className="text-[11px] font-mono text-brand truncate">{editLessonTarget.captionShortUrl}</span>
                  )}
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Accessibility Alt Text (Images / Media)</label>
                <input
                  className="input-field"
                  placeholder="Screen-reader description of media"
                  value={editLessonTarget.altText}
                  onChange={(e) => setEditLessonTarget({ ...editLessonTarget, altText: e.target.value })}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Lesson Content / Notes</label>
              <textarea
                className="input-field"
                rows={3}
                placeholder="Lesson content / markdown..."
                value={editLessonTarget.bodyMarkdown}
                onChange={(e) => setEditLessonTarget({ ...editLessonTarget, bodyMarkdown: e.target.value })}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Transcript / Audio Script (Optional)</label>
              <textarea
                className="input-field"
                rows={2}
                placeholder="Full spoken transcript for accessibility..."
                value={editLessonTarget.transcript}
                onChange={(e) => setEditLessonTarget({ ...editLessonTarget, transcript: e.target.value })}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
              <div>
                <label className="block text-xs font-semibold mb-1">Order</label>
                <input
                  type="number"
                  min={1}
                  className="input-field w-28"
                  value={editLessonTarget.sortOrder}
                  onChange={(e) => setEditLessonTarget({ ...editLessonTarget, sortOrder: e.target.value })}
                />
              </div>
              <label className="flex items-center gap-2 text-xs font-medium cursor-pointer pt-4">
                <input
                  type="checkbox"
                  checked={editLessonTarget.isRequired}
                  onChange={(e) => setEditLessonTarget({ ...editLessonTarget, isRequired: e.target.checked })}
                />
                Required for course completion
              </label>
            </div>

            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/30 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold flex items-center gap-1.5">
                  <Languages className="w-3.5 h-3.5 text-brand" /> Multilingual Lesson Translations (Optional)
                </span>
                <div className="flex flex-wrap gap-1">
                  {Object.keys(editLessonTarget.translations || {}).map((lc) => (
                    <span key={lc} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] bg-brand-soft text-brand font-semibold">
                      {lc.toUpperCase()}
                      <button
                        type="button"
                        onClick={() => {
                          const next = { ...editLessonTarget.translations };
                          delete next[lc];
                          setEditLessonTarget({ ...editLessonTarget, translations: next });
                        }}
                        className="hover:text-rose-600"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <select className="input-field text-xs" value={editTransLang} onChange={(e) => setEditTransLang(e.target.value)}>
                  {LANGUAGE_OPTIONS.filter((l) => l.code !== editLessonTarget.language).map((l) => (
                    <option key={l.code} value={l.code}>{l.label} ({l.code})</option>
                  ))}
                </select>
                <input
                  className="input-field text-xs sm:col-span-2"
                  placeholder="Translated lesson title..."
                  value={editTransDraft.title}
                  onChange={(e) => setEditTransDraft({ ...editTransDraft, title: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  className="input-field text-xs"
                  placeholder="Translated content summary..."
                  value={editTransDraft.bodyMarkdown}
                  onChange={(e) => setEditTransDraft({ ...editTransDraft, bodyMarkdown: e.target.value })}
                />
                <div className="flex gap-2">
                  <input
                    className="input-field text-xs flex-1"
                    placeholder="Translated transcript (optional)..."
                    value={editTransDraft.transcript}
                    onChange={(e) => setEditTransDraft({ ...editTransDraft, transcript: e.target.value })}
                  />
                  <button
                    type="button"
                    className="btn-secondary text-xs shrink-0"
                    onClick={() => {
                      if (!editTransDraft.title && !editTransDraft.bodyMarkdown) return;
                      setEditLessonTarget((prev) => ({
                        ...prev,
                        translations: {
                          ...prev.translations,
                          [editTransLang]: { ...editTransDraft }
                        }
                      }));
                      setEditTransDraft({ title: '', bodyMarkdown: '', transcript: '' });
                    }}
                  >
                    + Add Translation
                  </button>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className="btn-secondary" onClick={() => setEditLessonTarget(null)}>Back</button>
              <button type="submit" disabled={updateLessonMut.isPending} className="btn-primary">
                {updateLessonMut.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {updateLessonMut.isPending ? 'Saving...' : 'Save Lesson'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteModTarget)}
        onClose={() => setDeleteModTarget(null)}
        onConfirm={() => deleteModTarget && deleteModMut.mutate(deleteModTarget.id)}
        loading={deleteModMut.isPending}
        title="Delete Module"
        message={`Delete module "${deleteModTarget?.title || ''}" and all lessons inside it?`}
        confirmLabel="Delete Module"
      />

      <ConfirmDialog
        open={deleteCourseOpen}
        onClose={() => setDeleteCourseOpen(false)}
        onConfirm={() => deleteCourseMut.mutate()}
        loading={deleteCourseMut.isPending}
        title="Delete Course"
        message={`Permanently delete "${course.title}"? This action cannot be undone.`}
        confirmLabel="Delete Course"
      />
    </div>
  );
}

export function LearningPathsPage() {
  const qc = useQueryClient();
  const addToast = useAppStore((s) => s.addToast);
  const { hasPermission } = useAuthContext();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [estimatedHours, setEstimatedHours] = useState('4');
  const [selectedCourses, setSelectedCourses] = useState([]);
  const [editPath, setEditPath] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const lpQ = useQuery({ queryKey: ['learning-paths'], queryFn: () => api.get('/learning-paths') });
  const coursesQ = useQuery({ queryKey: ['courses'], queryFn: () => api.get('/courses?limit=100') });

  const createMut = useMutation({
    mutationFn: (p) => api.post('/learning-paths', p),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['learning-paths'] });
      setTitle('');
      setDescription('');
      setEstimatedHours('4');
      setSelectedCourses([]);
      addToast({ title: 'Learning path created', message: 'Program saved.', type: 'success' });
    },
    onError: (err) => addToast({ title: 'Error', message: err.message, type: 'error' })
  });

  const updateMut = useMutation({
    mutationFn: ({ id, ...payload }) => api.patch(`/learning-paths/${id}`, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['learning-paths'] });
      setEditPath(null);
      addToast({ title: 'Learning path updated', type: 'success' });
    },
    onError: (err) => addToast({ title: 'Update failed', message: err.message, type: 'error' })
  });

  const deleteMut = useMutation({
    mutationFn: (id) => api.delete(`/learning-paths/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['learning-paths'] });
      setDeleteTarget(null);
      addToast({ title: 'Learning path deleted', type: 'info' });
    },
    onError: (err) => addToast({ title: 'Delete failed', message: err.message, type: 'error' })
  });

  const enrollMut = useMutation({
    mutationFn: (id) => api.post(`/learning-paths/${id}/enroll`, {}),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['enrollments'] });
      qc.invalidateQueries({ queryKey: ['learning-paths'] });
      addToast({ title: 'Enrolled in program', message: `Enrolled in ${res.enrolledCount} course(s).`, type: 'success' });
    },
    onError: (err) => addToast({ title: 'Enroll failed', message: err.message, type: 'error' })
  });

  if (lpQ.isLoading) return <LoadingSkeleton rows={5} />;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Learning Paths & Programs</h1>

      {hasPermission('learning_paths', 'create') && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createMut.mutate({
              title,
              description: description || undefined,
              estimatedHours: Number(estimatedHours) || 0,
              courseIds: selectedCourses
            });
          }}
          className="card p-5 space-y-3"
        >
          <h3 className="text-sm font-semibold">Create Learning Path</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1">Program Title <span className="text-rose-500">*</span></label>
              <input className="input-field" required placeholder="e.g. New Hire Onboarding Track" value={title} onChange={(e) => setTitle(e.target.value)} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Estimated Hours</label>
              <input type="number" min={0} className="input-field" value={estimatedHours} onChange={(e) => setEstimatedHours(e.target.value)} />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Description (Optional)</label>
            <input className="input-field" placeholder="Curated multi-course certification track..." value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1.5">Included Courses</label>
            <div className="flex flex-wrap gap-2">
              {(coursesQ.data?.data || []).map((c) => (
                <label key={c.id} className="text-xs flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedCourses.includes(c.id)}
                    onChange={(e) => {
                      if (e.target.checked) setSelectedCourses([...selectedCourses, c.id]);
                      else setSelectedCourses(selectedCourses.filter((x) => x !== c.id));
                    }}
                  />
                  {c.title}
                </label>
              ))}
            </div>
          </div>
          <button type="submit" disabled={createMut.isPending} className="btn-primary">
            {createMut.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {createMut.isPending ? 'Creating...' : 'Create Program'}
          </button>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {(lpQ.data?.data || []).map((lp) => (
          <div key={lp.id} className="card p-5 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-bold">{lp.title}</h3>
                  <StatusBadge status={lp.status || 'published'} />
                </div>
                {lp.description && <p className="text-xs text-slate-500 mt-0.5">{lp.description}</p>}
                <p className="text-xs text-slate-500 mt-0.5">{(lp.items || []).length} courses · {lp.estimated_hours || 0}h</p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={enrollMut.isPending && enrollMut.variables === lp.id}
                  className="btn-primary text-xs px-3 py-1.5"
                  onClick={() => enrollMut.mutate(lp.id)}
                >
                  {enrollMut.isPending && enrollMut.variables === lp.id && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {enrollMut.isPending && enrollMut.variables === lp.id ? 'Enrolling...' : 'Enroll in Path'}
                </button>
                {hasPermission('learning_paths', 'edit') && (
                  <button
                    type="button"
                    className="btn-secondary p-1.5 text-xs"
                    onClick={() =>
                      setEditPath({
                        id: lp.id,
                        title: lp.title || '',
                        description: lp.description || '',
                        estimatedHours: lp.estimated_hours || 0,
                        status: lp.status || 'published',
                        courseIds: (lp.items || []).map((i) => i.course_id)
                      })
                    }
                    title="Edit learning path"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                )}
                {hasPermission('learning_paths', 'delete') && (
                  <button
                    type="button"
                    className="btn-secondary p-1.5 text-xs text-rose-600"
                    onClick={() => setDeleteTarget(lp)}
                    title="Delete learning path"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
            {lp.my_progress && lp.my_progress.total_courses > 0 && (
              <div className="space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold">
                  <span className="text-slate-600 dark:text-slate-300">
                    Path Progress: {lp.my_progress.completed_courses}/{lp.my_progress.total_courses} courses ({lp.my_progress.completion_percent}%)
                  </span>
                  <div className="flex items-center gap-1.5">
                    {lp.my_progress.is_completed && (
                      <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">Path Completed</span>
                    )}
                    {lp.my_progress.overdue_courses > 0 && (
                      <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                        {lp.my_progress.overdue_courses} Overdue
                      </span>
                    )}
                  </div>
                </div>
                <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div className="h-full bg-emerald-500 transition-all" style={{ width: `${lp.my_progress.completion_percent || 0}%` }} />
                </div>
              </div>
            )}
            <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
              {(lp.items || []).map((item, idx) => (
                <li key={item.id} className="flex items-center justify-between gap-2">
                  <Link to={`/courses/${item.course_id}`} className="hover:text-brand hover:underline truncate">
                    {idx + 1}. {item.course_title}
                  </Link>
                  <div className="flex items-center gap-1.5 shrink-0 text-[11px]">
                    {item.my_assessment_passed === true && (
                      <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">Passed</span>
                    )}
                    {item.my_assessment_passed === false && (
                      <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">Failed</span>
                    )}
                    {item.is_overdue && (
                      <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 font-semibold">Overdue</span>
                    )}
                    {item.my_enrollment_status ? (
                      <span className="font-semibold text-slate-500">{item.my_completion_percent || 0}%</span>
                    ) : (
                      <span className="text-slate-400">Not enrolled</span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <Modal open={Boolean(editPath)} onClose={() => setEditPath(null)} title="Edit Learning Path">
        {editPath && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateMut.mutate(editPath);
            }}
            className="space-y-3"
          >
            <div>
              <label className="block text-xs font-semibold mb-1">Program Title <span className="text-rose-500">*</span></label>
              <input className="input-field" required value={editPath.title} onChange={(e) => setEditPath({ ...editPath, title: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Description</label>
              <input className="input-field" value={editPath.description} onChange={(e) => setEditPath({ ...editPath, description: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Estimated Hours</label>
                <input type="number" min={0} className="input-field" value={editPath.estimatedHours} onChange={(e) => setEditPath({ ...editPath, estimatedHours: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Status</label>
                <select className="input-field" value={editPath.status} onChange={(e) => setEditPath({ ...editPath, status: e.target.value })}>
                  <option value="draft">Draft</option>
                  <option value="published">Published</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Courses</label>
              <div className="flex flex-wrap gap-2 max-h-36 overflow-y-auto">
                {(coursesQ.data?.data || []).map((c) => (
                  <label key={c.id} className="text-xs flex items-center gap-1.5 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editPath.courseIds.includes(c.id)}
                      onChange={(e) => {
                        if (e.target.checked) setEditPath({ ...editPath, courseIds: [...editPath.courseIds, c.id] });
                        else setEditPath({ ...editPath, courseIds: editPath.courseIds.filter((x) => x !== c.id) });
                      }}
                    />
                    {c.title}
                  </label>
                ))}
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className="btn-secondary" onClick={() => setEditPath(null)}>Cancel</button>
              <button type="submit" disabled={updateMut.isPending} className="btn-primary">
                {updateMut.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {updateMut.isPending ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && deleteMut.mutate(deleteTarget.id)}
        loading={deleteMut.isPending}
        title="Delete Learning Path"
        message={`Delete "${deleteTarget?.title || ''}"? Existing learner course enrollments remain intact.`}
        confirmLabel="Delete Program"
      />
    </div>
  );
}

export function ResourcesLibraryPage() {
  const qc = useQueryClient();
  const addToast = useAppStore((s) => s.addToast);
  const { hasPermission } = useAuthContext();
  const [uploading, setUploading] = useState(false);
  const [uploadForm, setUploadForm] = useState({
    licenseType: 'proprietary',
    licenseAttribution: '',
    altText: '',
    isReusable: true
  });
  const [editAsset, setEditAsset] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const assetsQ = useQuery({
    queryKey: ['storage', 'assets'],
    queryFn: () => api.get('/storage/assets')
  });

  const updateMut = useMutation({
    mutationFn: ({ id, ...payload }) => api.patch(`/storage/${id}`, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['storage', 'assets'] });
      setEditAsset(null);
      addToast({ title: 'Resource updated', message: 'Licensing and accessibility metadata saved.', type: 'success' });
    },
    onError: (err) => addToast({ title: 'Update failed', message: err.message, type: 'error' })
  });

  const deleteMut = useMutation({
    mutationFn: (assetId) => api.delete(`/storage/${assetId}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['storage', 'assets'] });
      setDeleteTarget(null);
      addToast({ title: 'Resource deleted', message: 'Storage quota reclaimed.', type: 'info' });
    },
    onError: (err) => addToast({ title: 'Delete failed', message: err.message, type: 'error' })
  });

  const copyLink = async (shortUrl) => {
    const full = `${window.location.origin}${shortUrl}`;
    try {
      await navigator.clipboard.writeText(full);
      addToast({ title: 'Copied short URL', message: full, type: 'success' });
    } catch {
      addToast({ title: 'Short URL', message: full, type: 'info' });
    }
  };

  if (assetsQ.isLoading) return <LoadingSkeleton rows={6} />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold flex items-center gap-2"><FolderOpen className="w-6 h-6 text-brand" /> Resources & Content Library</h1>
        <p className="text-sm text-slate-500">Manage reusable documents, slides, media, captions, accessibility alt text, and content reuse licenses.</p>
      </div>

      {hasPermission('courses', 'edit') && (
        <div className="card p-5 space-y-3">
          <h3 className="text-sm font-semibold">Upload Reusable Resource</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Content License</label>
              <select
                className="input-field"
                value={uploadForm.licenseType}
                onChange={(e) => setUploadForm({ ...uploadForm, licenseType: e.target.value })}
              >
                {LICENSE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Attribution Notice (Optional)</label>
              <input
                className="input-field"
                placeholder="e.g. CC BY 4.0 — Acme Security"
                value={uploadForm.licenseAttribution}
                onChange={(e) => setUploadForm({ ...uploadForm, licenseAttribution: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Alt Text / Accessibility Note</label>
              <input
                className="input-field"
                placeholder="Describe media for screen readers"
                value={uploadForm.altText}
                onChange={(e) => setUploadForm({ ...uploadForm, altText: e.target.value })}
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={uploadForm.isReusable}
                onChange={(e) => setUploadForm({ ...uploadForm, isReusable: e.target.checked })}
              />
              Allow reuse across multiple courses (uncheck for single-course exclusive media)
            </label>
            <label className="btn-primary text-xs cursor-pointer">
              <Upload className="w-3.5 h-3.5" /> {uploading ? 'Uploading...' : 'Select & Upload File'}
              <input
                type="file"
                className="hidden"
                disabled={uploading}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  setUploading(true);
                  try {
                    const fd = new FormData();
                    fd.append('file', file);
                    fd.append('licenseType', uploadForm.licenseType);
                    fd.append('licenseAttribution', uploadForm.licenseAttribution);
                    fd.append('altText', uploadForm.altText);
                    fd.append('isReusable', String(uploadForm.isReusable));
                    const res = await api.post('/storage/upload', fd);
                    qc.invalidateQueries({ queryKey: ['storage', 'assets'] });
                    addToast({ title: 'Resource uploaded', message: res.data?.shortUrl || file.name, type: 'success' });
                  } catch (err) {
                    addToast({ title: 'Upload failed', message: err.message, type: 'error' });
                  } finally {
                    setUploading(false);
                    e.target.value = '';
                  }
                }}
              />
            </label>
          </div>
        </div>
      )}

      <DataTable
        data={assetsQ.data?.data || []}
        searchPlaceholder="Search uploaded resources..."
        columns={[
          {
            key: 'file_name',
            label: 'Resource',
            render: (r) => (
              <div>
                <p className="font-semibold text-xs">{r.file_name}</p>
                <p className="text-[11px] text-slate-500 capitalize">
                  {r.asset_kind} · {r.mime_type} · {formatFileSize(r.size_bytes)}
                </p>
                {r.metadata?.altText && (
                  <p className="text-[11px] text-slate-500">Alt: {r.metadata.altText}</p>
                )}
              </div>
            )
          },
          {
            key: 'licensing',
            label: 'License & Reuse',
            render: (r) => (
              <div className="space-y-0.5 text-xs">
                <p className="font-medium">{formatLicenseLabel(r.metadata?.licensing?.licenseType)}</p>
                <span className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                  r.is_reusable !== false && r.metadata?.licensing?.licenseType !== 'restricted'
                    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                }`}>
                  {r.is_reusable !== false && r.metadata?.licensing?.licenseType !== 'restricted' ? 'Reusable' : 'Single-Course / Restricted'}
                </span>
              </div>
            )
          },
          {
            key: 'shortUrl',
            label: 'Short Link',
            render: (r) =>
              r.metadata?.shortUrl ? (
                <button
                  type="button"
                  onClick={() => copyLink(r.metadata.shortUrl)}
                  className="inline-flex items-center gap-1 text-xs font-mono text-brand hover:underline"
                >
                  <Copy className="w-3 h-3" /> {r.metadata.shortUrl}
                </button>
              ) : (
                <span className="text-xs text-slate-400">—</span>
              )
          },
          {
            key: 'actions',
            label: 'Actions',
            sortable: false,
            render: (r) => (
              <div className="flex items-center gap-1.5">
                {r.metadata?.shortUrl && (
                  <a href={r.metadata.shortUrl} target="_blank" rel="noreferrer" className="btn-secondary px-2.5 py-1 text-xs">
                    Open
                  </a>
                )}
                {hasPermission('courses', 'edit') && (
                  <button
                    type="button"
                    className="btn-secondary p-1.5 text-xs"
                    onClick={() =>
                      setEditAsset({
                        id: r.id,
                        fileName: r.file_name,
                        licenseType: r.metadata?.licensing?.licenseType || 'proprietary',
                        licenseAttribution: r.metadata?.licensing?.attribution || '',
                        altText: r.metadata?.altText || '',
                        isReusable: r.is_reusable !== false
                      })
                    }
                    title="Edit licensing & accessibility"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                )}
                {hasPermission('courses', 'delete') && (
                  <button
                    type="button"
                    className="btn-secondary p-1.5 text-xs text-rose-600"
                    onClick={() => setDeleteTarget(r)}
                    title="Delete asset"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )
          }
        ]}
      />

      <Modal open={Boolean(editAsset)} onClose={() => setEditAsset(null)} title="Edit Resource Licensing & Accessibility">
        {editAsset && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateMut.mutate(editAsset);
            }}
            className="space-y-3"
          >
            <p className="text-xs text-slate-500">Resource: <strong>{editAsset.fileName}</strong></p>
            <div>
              <label className="block text-xs font-semibold mb-1">License Type</label>
              <select className="input-field" value={editAsset.licenseType} onChange={(e) => setEditAsset({ ...editAsset, licenseType: e.target.value })}>
                {LICENSE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Attribution Notice</label>
              <input className="input-field" value={editAsset.licenseAttribution} onChange={(e) => setEditAsset({ ...editAsset, licenseAttribution: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Alt Text / Accessibility Note</label>
              <input className="input-field" value={editAsset.altText} onChange={(e) => setEditAsset({ ...editAsset, altText: e.target.value })} />
            </div>
            <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input type="checkbox" checked={editAsset.isReusable} onChange={(e) => setEditAsset({ ...editAsset, isReusable: e.target.checked })} />
              Allow reuse across multiple courses
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className="btn-secondary" onClick={() => setEditAsset(null)}>Cancel</button>
              <button type="submit" disabled={updateMut.isPending} className="btn-primary">
                {updateMut.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {updateMut.isPending ? 'Saving...' : 'Save Metadata'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && deleteMut.mutate(deleteTarget.id)}
        loading={deleteMut.isPending}
        title="Delete Resource"
        message={`Permanently delete "${deleteTarget?.file_name || ''}" from storage? Any lessons pointing to its short link will no longer load it.`}
        confirmLabel="Delete Resource"
      />
    </div>
  );
}

export function EnrollmentsSessionsPage() {
  const qc = useQueryClient();
  const addToast = useAppStore((s) => s.addToast);
  const { terminology, hasPermission, isTenantAdmin, isInstructor } = useAuthContext();
  const canAssignLearning = Boolean(isTenantAdmin || isInstructor);
  const { formatDateTime } = useI18n();

  const [statusTab, setStatusTab] = useState('all');
  const [sessionView, setSessionView] = useState('list');
  const [instructorFilter, setInstructorFilter] = useState('');
  const [calendarMonth, setCalendarMonth] = useState(() => new Date());
  const [assignForm, setAssignForm] = useState({
    courseId: '',
    offeringId: '',
    targetType: 'department',
    membershipIds: [],
    departmentId: '',
    groupId: '',
    locationId: '',
    dueDate: '',
    isMandatory: false
  });
  const [offeringOpen, setOfferingOpen] = useState(false);
  const [offeringForm, setOfferingForm] = useState({
    courseId: '',
    cohortName: '',
    deliveryMode: 'instructor_led',
    instructorMembershipId: '',
    capacity: '25',
    waitlistEnabled: true,
    requiresApproval: false,
    startsAt: '',
    endsAt: '',
    dueDate: ''
  });
  const [sessionForm, setSessionForm] = useState({
    courseId: '',
    offeringId: '',
    instructorMembershipId: '',
    title: '',
    sessionType: 'virtual_live',
    meetingUrl: '',
    locationName: '',
    startsAt: '',
    endsAt: ''
  });
  const [attendanceSession, setAttendanceSession] = useState(null);
  const [attendanceDraft, setAttendanceDraft] = useState({});
  const [editOffering, setEditOffering] = useState(null);
  const [editEnrollment, setEditEnrollment] = useState(null);
  const [editSession, setEditSession] = useState(null);

  const enrQ = useQuery({ queryKey: ['enrollments'], queryFn: () => api.get('/enrollments') });
  const offeringsQ = useQuery({ queryKey: ['course-offerings'], queryFn: () => api.get('/enrollments/offerings') });
  const sessQ = useQuery({ queryKey: ['sessions'], queryFn: () => api.get('/enrollments/sessions') });
  const coursesQ = useQuery({ queryKey: ['courses'], queryFn: () => api.get('/courses?limit=100') });
  const hierarchyQ = useQuery({
    queryKey: ['org', 'hierarchy'],
    queryFn: () => api.get('/departments/hierarchy'),
    enabled: canAssignLearning && (hasPermission('departments', 'view') || isInstructor)
  });
  const usersQ = useQuery({
    queryKey: ['users', 'all-assign'],
    queryFn: () => api.get('/users?limit=100&status=active'),
    enabled: canAssignLearning && (hasPermission('users', 'view') || isInstructor)
  });
  const attQ = useQuery({
    queryKey: ['session-attendance', attendanceSession?.id],
    queryFn: () => api.get(`/enrollments/sessions/${attendanceSession.id}/attendance`),
    enabled: Boolean(attendanceSession?.id)
  });

  useEffect(() => {
    if (attQ.data?.data?.roster) {
      const map = {};
      for (const r of attQ.data.data.roster) {
        map[r.membership_id] = { status: r.status || 'unmarked', notes: r.notes || '' };
      }
      setAttendanceDraft(map);
    }
  }, [attQ.data]);

  const assignMut = useMutation({
    mutationFn: (p) => api.post('/enrollments', p),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['enrollments'] });
      qc.invalidateQueries({ queryKey: ['course-offerings'] });
      qc.invalidateQueries({ queryKey: ['notifications'] });
      addToast({ title: 'Assigned', message: `Processed ${res.data.length} enrollment(s).`, type: 'success' });
    },
    onError: (err) => addToast({ title: 'Error', message: err.message, type: 'error' })
  });

  const updateEnrollmentMut = useMutation({
    mutationFn: ({ id, ...payload }) => api.patch(`/enrollments/${id}`, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['enrollments'] });
      qc.invalidateQueries({ queryKey: ['enrollments', 'mine'] });
      qc.invalidateQueries({ queryKey: ['course-offerings'] });
      setEditEnrollment(null);
      addToast({ title: 'Enrollment updated', type: 'success' });
    },
    onError: (err) => addToast({ title: 'Update failed', message: err.message, type: 'error' })
  });

  const approveMut = useMutation({
    mutationFn: (id) => api.post(`/enrollments/${id}/approve`, {}),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['enrollments'] });
      qc.invalidateQueries({ queryKey: ['course-offerings'] });
      qc.invalidateQueries({ queryKey: ['notifications'] });
      addToast({ title: 'Enrollment approved', message: `Status: ${res.data?.status || 'active'}`, type: 'success' });
    },
    onError: (err) => addToast({ title: 'Approval failed', message: err.message, type: 'error' })
  });

  const rejectMut = useMutation({
    mutationFn: (id) => api.post(`/enrollments/${id}/reject`, {}),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['enrollments'] });
      qc.invalidateQueries({ queryKey: ['course-offerings'] });
      addToast({ title: 'Enrollment rejected', type: 'info' });
    },
    onError: (err) => addToast({ title: 'Reject failed', message: err.message, type: 'error' })
  });

  const dropMut = useMutation({
    mutationFn: (id) => api.post(`/enrollments/${id}/drop`, {}),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['enrollments'] });
      qc.invalidateQueries({ queryKey: ['course-offerings'] });
      qc.invalidateQueries({ queryKey: ['notifications'] });
      addToast({
        title: 'Enrollment dropped',
        message: res.promotedEnrollmentId ? 'Waitlisted learner automatically promoted to active!' : 'Seat freed.',
        type: 'info'
      });
    },
    onError: (err) => addToast({ title: 'Drop failed', message: err.message, type: 'error' })
  });

  const createOfferingMut = useMutation({
    mutationFn: (p) => api.post('/enrollments/offerings', p),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['course-offerings'] });
      qc.invalidateQueries({ queryKey: ['notifications'] });
      setOfferingOpen(false);
      setOfferingForm({
        courseId: '',
        cohortName: '',
        deliveryMode: 'instructor_led',
        instructorMembershipId: '',
        capacity: '25',
        waitlistEnabled: true,
        requiresApproval: false,
        startsAt: '',
        endsAt: '',
        dueDate: ''
      });
      addToast({ title: 'Cohort / Batch created', message: 'Ready for learner enrollments.', type: 'success' });
    },
    onError: (err) => addToast({ title: 'Error', message: err.message, type: 'error' })
  });

  const updateOfferingMut = useMutation({
    mutationFn: ({ id, ...payload }) => api.patch(`/enrollments/offerings/${id}`, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['course-offerings'] });
      qc.invalidateQueries({ queryKey: ['enrollments'] });
      setEditOffering(null);
      addToast({ title: 'Cohort updated', type: 'success' });
    },
    onError: (err) => addToast({ title: 'Update failed', message: err.message, type: 'error' })
  });

  const deleteOfferingMut = useMutation({
    mutationFn: (offeringId) => api.delete(`/enrollments/offerings/${offeringId}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['course-offerings'] });
      addToast({ title: 'Cohort deleted', type: 'info' });
    },
    onError: (err) => addToast({ title: 'Delete failed', message: err.message, type: 'error' })
  });

  const sessMut = useMutation({
    mutationFn: (p) => api.post('/enrollments/sessions', p),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['sessions'] });
      qc.invalidateQueries({ queryKey: ['notifications'] });
      setSessionForm({
        courseId: '',
        offeringId: '',
        instructorMembershipId: '',
        title: '',
        sessionType: 'virtual_live',
        meetingUrl: '',
        locationName: '',
        startsAt: '',
        endsAt: ''
      });
      addToast({ title: 'Live session scheduled', message: 'Added to learning calendar.', type: 'success' });
    },
    onError: (err) => addToast({ title: 'Session error', message: err.message, type: 'error' })
  });

  const updateSessMut = useMutation({
    mutationFn: ({ id, ...payload }) => api.patch(`/enrollments/sessions/${id}`, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['sessions'] });
      setEditSession(null);
      addToast({ title: 'Session updated', type: 'success' });
    },
    onError: (err) => addToast({ title: 'Update failed', message: err.message, type: 'error' })
  });

  const deleteSessMut = useMutation({
    mutationFn: (id) => api.delete(`/enrollments/sessions/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['sessions'] });
      addToast({ title: 'Session deleted', type: 'info' });
    }
  });

  const saveAttMut = useMutation({
    mutationFn: ({ sessionId, records }) => api.post(`/enrollments/sessions/${sessionId}/attendance`, { records }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['sessions'] });
      qc.invalidateQueries({ queryKey: ['session-attendance', attendanceSession?.id] });
      setAttendanceSession(null);
      addToast({ title: 'Attendance saved', message: 'Roster attendance updated.', type: 'success' });
    },
    onError: (err) => addToast({ title: 'Attendance error', message: err.message, type: 'error' })
  });

  const dispatchRemindersMut = useMutation({
    mutationFn: () => api.post('/engagement/reminders/dispatch', {}),
    onSuccess: (res) => {
      const d = res.data || {};
      qc.invalidateQueries({ queryKey: ['notifications'] });
      addToast({
        title: 'Reminders dispatched',
        message: `Sent ${d.totalSent ?? 0} reminder(s) (${d.sessionReminders ?? 0} session, ${d.dueReminders ?? 0} due/overdue, ${d.certificateReminders ?? 0} cert expiry).`,
        type: 'success'
      });
    },
    onError: (err) => addToast({ title: 'Reminder failed', message: err.message, type: 'error' })
  });

  const downloadIcs = async (sess) => {
    try {
      const res = await api.download(`/enrollments/sessions/${sess.id}/ics`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `session-${sess.id.slice(0, 8)}.ics`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      addToast({ title: 'Calendar export failed', message: err.message, type: 'error' });
    }
  };

  if (enrQ.isLoading) return <LoadingSkeleton rows={6} />;

  const departments = hierarchyQ.data?.departments || [];
  const groups = hierarchyQ.data?.groups || [];
  const locations = hierarchyQ.data?.locations || [];
  const users = usersQ.data?.data || [];
  const offerings = offeringsQ.data?.data || [];
  const courseOfferings = assignForm.courseId ? offerings.filter((o) => o.course_id === assignForm.courseId) : offerings;
  const sessionOfferings = sessionForm.courseId ? offerings.filter((o) => o.course_id === sessionForm.courseId) : offerings;

  const allEnrollments = enrQ.data?.data || [];
  const filteredEnrollments =
    statusTab === 'all'
      ? allEnrollments
      : statusTab === 'overdue'
        ? allEnrollments.filter((e) => e.is_expired && e.status !== 'completed')
        : allEnrollments.filter((e) => e.status === statusTab);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Enrollments, Cohorts & Live Sessions</h1>
          <p className="text-sm text-slate-500">Assign courses to individuals, groups, departments, or locations, manage cohorts, approvals, waitlists, and attendance.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {(canAssignLearning || hasPermission('courses', 'edit')) && (
            <button
              type="button"
              disabled={dispatchRemindersMut.isPending}
              className="btn-secondary"
              onClick={() => dispatchRemindersMut.mutate()}
              title="Dispatch upcoming session, due-date, and expiry reminders now"
            >
              <Bell className="w-4 h-4" />
              {dispatchRemindersMut.isPending ? 'Sending...' : 'Send Reminders'}
            </button>
          )}
          {hasPermission('courses', 'edit') && (
            <button type="button" className="btn-primary" onClick={() => setOfferingOpen(true)}>
              <Plus className="w-4 h-4" /> New Cohort / Batch
            </button>
          )}
        </div>
      </div>

      {canAssignLearning && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const payload = {
              courseId: assignForm.courseId,
              offeringId: assignForm.offeringId || null,
              isMandatory: Boolean(assignForm.isMandatory),
              dueDate: assignForm.dueDate ? new Date(assignForm.dueDate).toISOString() : undefined
            };
            if (assignForm.targetType === 'individual' && assignForm.membershipIds.length) {
              payload.membershipIds = assignForm.membershipIds;
            } else if (assignForm.targetType === 'department' && assignForm.departmentId) {
              payload.departmentId = assignForm.departmentId;
            } else if (assignForm.targetType === 'group' && assignForm.groupId) {
              payload.groupId = assignForm.groupId;
            } else if (assignForm.targetType === 'location' && assignForm.locationId) {
              payload.locationId = assignForm.locationId;
            }
            assignMut.mutate(payload);
          }}
          className="card p-5 space-y-3.5"
        >
          <h3 className="text-sm font-bold flex items-center gap-2"><Send className="w-4 h-4 text-brand" /> Assign Learning</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
            <div>
              <label className="block text-xs font-semibold mb-1">{terminology.course} <span className="text-rose-500">*</span></label>
              <select
                className="input-field"
                required
                value={assignForm.courseId}
                onChange={(e) => setAssignForm({ ...assignForm, courseId: e.target.value, offeringId: '' })}
              >
                <option value="">Select course...</option>
                {(coursesQ.data?.data || []).map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Cohort / Batch (Optional)</label>
              <select
                className="input-field"
                value={assignForm.offeringId}
                onChange={(e) => setAssignForm({ ...assignForm, offeringId: e.target.value })}
              >
                <option value="">Open enrollment (no cohort)</option>
                {courseOfferings.map((o) => (
                  <option key={o.id} value={o.id} disabled={o.is_expired}>
                    {o.cohort_name} ({o.active_count}/{o.capacity || '∞'}){o.is_expired ? ' [Expired]' : ''}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Assignment Scope</label>
              <select
                className="input-field"
                value={assignForm.targetType}
                onChange={(e) => setAssignForm({ ...assignForm, targetType: e.target.value })}
              >
                <option value="self">Self-enrollment</option>
                <option value="individual">Individual Learner(s)</option>
                <option value="department">By {terminology.department}</option>
                <option value="group">By Learning Group</option>
                <option value="location">By Location / Campus</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Due Date (Optional)</label>
              <input
                type="datetime-local"
                className="input-field"
                value={assignForm.dueDate}
                onChange={(e) => setAssignForm({ ...assignForm, dueDate: e.target.value })}
              />
            </div>
          </div>

          {assignForm.targetType === 'department' && (
            <div>
              <label className="block text-xs font-semibold mb-1">Select {terminology.department}</label>
              <select
                className="input-field max-w-sm"
                required
                value={assignForm.departmentId}
                onChange={(e) => setAssignForm({ ...assignForm, departmentId: e.target.value })}
              >
                <option value="">Choose department...</option>
                {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>
          )}

          {assignForm.targetType === 'group' && (
            <div>
              <label className="block text-xs font-semibold mb-1">Select Group</label>
              <select
                className="input-field max-w-sm"
                required
                value={assignForm.groupId}
                onChange={(e) => setAssignForm({ ...assignForm, groupId: e.target.value })}
              >
                <option value="">Choose group...</option>
                {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
              </select>
            </div>
          )}

          {assignForm.targetType === 'location' && (
            <div>
              <label className="block text-xs font-semibold mb-1">Select Location / Branch</label>
              <select
                className="input-field max-w-sm"
                required
                value={assignForm.locationId}
                onChange={(e) => setAssignForm({ ...assignForm, locationId: e.target.value })}
              >
                <option value="">Choose location...</option>
                {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
              </select>
            </div>
          )}

          {assignForm.targetType === 'individual' && (
            <div>
              <label className="block text-xs font-semibold mb-1">Select Learners</label>
              <div className="max-h-32 overflow-y-auto border border-slate-200 dark:border-slate-700 rounded-xl p-2 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5">
                {users.map((u) => (
                  <label key={u.membership_id} className="flex items-center gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={assignForm.membershipIds.includes(u.membership_id)}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setAssignForm({ ...assignForm, membershipIds: [...assignForm.membershipIds, u.membership_id] });
                        } else {
                          setAssignForm({ ...assignForm, membershipIds: assignForm.membershipIds.filter((x) => x !== u.membership_id) });
                        }
                      }}
                    />
                    <span className="truncate">{u.full_name} ({u.email})</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={assignForm.isMandatory}
                onChange={(e) => setAssignForm({ ...assignForm, isMandatory: e.target.checked })}
              />
              Mark as Mandatory assignment
            </label>
            <button type="submit" disabled={assignMut.isPending} className="btn-primary text-xs">
              {assignMut.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              {assignMut.isPending ? 'Assigning...' : 'Assign Learning'}
            </button>
          </div>
        </form>
      )}

      {/* Cohorts / Course Offerings */}
      <div className="card p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold flex items-center gap-2"><Layers className="w-4 h-4 text-brand" /> Cohorts & Batches</h3>
          <span className="text-xs text-slate-500">{offerings.length} cohort(s)</span>
        </div>
        {offerings.length === 0 ? (
          <p className="text-xs text-slate-500">No cohorts configured yet. Create a cohort to manage batch capacities, waitlists, instructors, and approval gates.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {offerings.map((o) => (
              <div key={o.id} className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-sm">{o.cohort_name}</p>
                    <p className="text-xs text-slate-500">{o.course_title}</p>
                  </div>
                  {hasPermission('courses', 'edit') && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setEditOffering({
                            id: o.id,
                            cohortName: o.cohort_name || '',
                            deliveryMode: o.delivery_mode || 'instructor_led',
                            instructorMembershipId: o.instructor_membership_id || '',
                            capacity: o.capacity ?? '',
                            waitlistEnabled: Boolean(o.waitlist_enabled),
                            requiresApproval: Boolean(o.requires_approval),
                            startsAt: toDatetimeLocal(o.starts_at),
                            endsAt: toDatetimeLocal(o.ends_at),
                            dueDate: toDatetimeLocal(o.due_date),
                            isActive: o.is_active !== false
                          })
                        }
                        className="p-1 text-slate-400 hover:text-brand"
                        title="Edit cohort"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteOfferingMut.mutate(o.id)}
                        className="p-1 text-slate-400 hover:text-rose-600"
                        title="Delete cohort"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5 text-[11px]">
                  <span className="px-2 py-0.5 rounded bg-brand-soft text-brand capitalize font-medium">{o.delivery_mode.replace('_', ' ')}</span>
                  <span className="px-2 py-0.5 rounded bg-slate-200/70 dark:bg-slate-700">
                    Seats: {o.active_count}/{o.capacity || '∞'}
                  </span>
                  {o.is_expired && (
                    <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 font-semibold">
                      Expired / Closed
                    </span>
                  )}
                  {o.waitlisted_count > 0 && (
                    <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                      Waitlist: {o.waitlisted_count}
                    </span>
                  )}
                  {o.pending_count > 0 && (
                    <span className="px-2 py-0.5 rounded bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300">
                      Pending: {o.pending_count}
                    </span>
                  )}
                  {o.requires_approval && <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">Approval Req.</span>}
                </div>
                <div className="text-[11px] text-slate-500 space-y-0.5">
                  {o.instructor_name && <p>Instructor: {o.instructor_name}</p>}
                  {o.due_date && <p>Due: {formatDateTime(o.due_date)}</p>}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Enrollments & Approval Queue */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex flex-wrap rounded-xl border border-slate-200 dark:border-slate-700 p-1 bg-white dark:bg-slate-900">
            {['all', 'overdue', 'pending_approval', 'waitlisted', 'active', 'completed', 'dropped'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusTab(st)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold capitalize transition ${
                  statusTab === st ? 'bg-brand text-white' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {st.replace('_', ' ')}
              </button>
            ))}
          </div>
        </div>

        <DataTable
          data={filteredEnrollments}
          searchPlaceholder="Search enrollments..."
          columns={[
            {
              key: 'learner_name',
              label: terminology.learner,
              render: (r) => (
                <div>
                  <p className="font-medium text-xs">{r.learner_name}</p>
                  <p className="text-[11px] text-slate-500">
                    {r.department_name || '—'}{r.location_name ? ` · ${r.location_name}` : ''}
                  </p>
                </div>
              )
            },
            {
              key: 'course_title',
              label: terminology.course,
              render: (r) => (
                <div>
                  <Link to={`/courses/${r.course_id}`} className="text-brand hover:underline font-medium text-xs">
                    {r.course_title}
                  </Link>
                  <div className="flex flex-wrap gap-1 mt-0.5">
                    {r.cohort_name && <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">{r.cohort_name}</span>}
                    {r.is_mandatory && <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 font-semibold">Mandatory</span>}
                    <span className="text-[10px] text-slate-400 capitalize">{r.assignment_source}</span>
                  </div>
                </div>
              )
            },
            {
              key: 'due_date',
              label: 'Due Date',
              render: (r) =>
                r.due_date ? (
                  <span className={`text-xs ${new Date(r.due_date) < new Date() && r.status === 'active' ? 'text-rose-600 font-semibold' : 'text-slate-500'}`}>
                    {formatDateTime(r.due_date)}
                  </span>
                ) : (
                  <span className="text-xs text-slate-400">—</span>
                )
            },
            {
              key: 'completion_percent',
              label: 'Progress',
              render: (r) => (
                <div className="min-w-[76px]">
                  <span className="text-xs font-semibold">{r.completion_percent || 0}%</span>
                  <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden mt-0.5">
                    <div className="h-full bg-emerald-500" style={{ width: `${r.completion_percent || 0}%` }} />
                  </div>
                </div>
              )
            },
            {
              key: 'assessment_passed',
              label: 'Assessment',
              render: (r) =>
                r.assessment_passed === true ? (
                  <StatusBadge status="passed" />
                ) : r.assessment_passed === false ? (
                  <StatusBadge status="failed" />
                ) : (
                  <span className="text-xs text-slate-400">—</span>
                )
            },
            {
              key: 'last_activity_at',
              label: 'Last Activity',
              render: (r) => (
                <span className="text-xs text-slate-500">
                  {r.last_activity_at ? formatDateTime(r.last_activity_at) : '—'}
                </span>
              )
            },
            {
              key: 'status',
              label: 'Status',
              render: (r) => (
                <div className="flex items-center gap-1.5">
                  <StatusBadge status={r.is_expired && r.status !== 'completed' ? 'expired' : r.status} />
                  {r.status === 'waitlisted' && r.waitlist_position && (
                    <span className="text-[11px] font-mono text-amber-600">#{r.waitlist_position}</span>
                  )}
                </div>
              )
            },
            {
              key: 'actions',
              label: 'Actions',
              sortable: false,
              render: (r) => (
                <div className="flex flex-wrap gap-1">
                  {hasPermission('enrollments', 'edit') && (
                    <button
                      type="button"
                      className="btn-secondary p-1 text-[11px]"
                      onClick={() =>
                        setEditEnrollment({
                          id: r.id,
                          learnerName: r.learner_name,
                          courseId: r.course_id,
                          courseTitle: r.course_title,
                          offeringId: r.offering_id || '',
                          isMandatory: Boolean(r.is_mandatory),
                          dueDate: toDatetimeLocal(r.due_date),
                          status: r.status
                        })
                      }
                      title="Edit enrollment"
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                  )}
                  {r.status === 'pending_approval' && !r.is_expired && hasPermission('enrollments', 'edit') && (
                    <>
                      <button
                        type="button"
                        disabled={approveMut.isPending && approveMut.variables === r.id}
                        className="btn-primary px-2 py-1 text-[11px]"
                        onClick={() => approveMut.mutate(r.id)}
                      >
                        {approveMut.isPending && approveMut.variables === r.id && <Loader2 className="w-3 h-3 animate-spin" />}
                        Approve
                      </button>
                      <button
                        type="button"
                        disabled={rejectMut.isPending && rejectMut.variables === r.id}
                        className="btn-secondary px-2 py-1 text-[11px] text-rose-600"
                        onClick={() => rejectMut.mutate(r.id)}
                      >
                        Reject
                      </button>
                    </>
                  )}
                  {['active', 'waitlisted', 'pending_approval'].includes(r.status) && !r.is_expired && hasPermission('enrollments', 'edit') && (
                    <button
                      type="button"
                      disabled={dropMut.isPending && dropMut.variables === r.id}
                      className="btn-secondary px-2 py-1 text-[11px]"
                      onClick={() => dropMut.mutate(r.id)}
                      title="Drop learner and promote waitlist if applicable"
                    >
                      {dropMut.isPending && dropMut.variables === r.id && <Loader2 className="w-3 h-3 animate-spin" />}
                      Drop
                    </button>
                  )}
                </div>
              )
            }
          ]}
        />
      </div>

      {/* Live & Classroom Training Calendar + Attendance */}
      <div className="card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-bold flex items-center gap-2">
            <Calendar className="w-4 h-4 text-brand" /> Live & Classroom Training Calendar
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter sessions by instructor"
              className="input-field py-1 text-xs w-48"
              value={instructorFilter}
              onChange={(e) => setInstructorFilter(e.target.value)}
            >
              <option value="">All Instructors</option>
              {users.map((u) => (
                <option key={u.membership_id} value={u.membership_id}>
                  {u.full_name}
                </option>
              ))}
            </select>
            <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-white dark:bg-slate-900 text-xs">
              <button
                type="button"
                onClick={() => setSessionView('list')}
                className={`px-2.5 py-1 rounded-md font-semibold ${sessionView === 'list' ? 'bg-brand text-white' : 'text-slate-600 dark:text-slate-300'}`}
              >
                List
              </button>
              <button
                type="button"
                onClick={() => setSessionView('calendar')}
                className={`px-2.5 py-1 rounded-md font-semibold ${sessionView === 'calendar' ? 'bg-brand text-white' : 'text-slate-600 dark:text-slate-300'}`}
              >
                Calendar
              </button>
            </div>
          </div>
        </div>
        {hasPermission('courses', 'edit') && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sessMut.mutate({
                ...sessionForm,
                offeringId: sessionForm.offeringId || null,
                instructorMembershipId: sessionForm.instructorMembershipId || null,
                startsAt: new Date(sessionForm.startsAt).toISOString(),
                endsAt: new Date(sessionForm.endsAt).toISOString()
              });
            }}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end"
          >
            <div>
              <label className="block text-xs font-semibold mb-1">{terminology.course} <span className="text-rose-500">*</span></label>
              <select
                className="input-field"
                required
                value={sessionForm.courseId}
                onChange={(e) => setSessionForm({ ...sessionForm, courseId: e.target.value, offeringId: '' })}
              >
                <option value="">Select course...</option>
                {(coursesQ.data?.data || []).map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Cohort (Optional)</label>
              <select className="input-field" value={sessionForm.offeringId} onChange={(e) => setSessionForm({ ...sessionForm, offeringId: e.target.value })}>
                <option value="">All cohorts</option>
                {sessionOfferings.map((o) => <option key={o.id} value={o.id}>{o.cohort_name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Instructor</label>
              <select
                className="input-field"
                value={sessionForm.instructorMembershipId}
                onChange={(e) => setSessionForm({ ...sessionForm, instructorMembershipId: e.target.value })}
              >
                <option value="">Assign myself</option>
                {users.map((u) => <option key={u.membership_id} value={u.membership_id}>{u.full_name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Session Type</label>
              <select className="input-field" value={sessionForm.sessionType} onChange={(e) => setSessionForm({ ...sessionForm, sessionType: e.target.value })}>
                <option value="virtual_live">Virtual Live</option>
                <option value="classroom">In-Person / Classroom</option>
                <option value="blended">Blended</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Session Title <span className="text-rose-500">*</span></label>
              <input className="input-field" required placeholder="e.g. Live Q&A Workshop" value={sessionForm.title} onChange={(e) => setSessionForm({ ...sessionForm, title: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Meeting URL (Virtual)</label>
              <input className="input-field" placeholder="https://meet..." value={sessionForm.meetingUrl} onChange={(e) => setSessionForm({ ...sessionForm, meetingUrl: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Classroom / Location</label>
              <input className="input-field" placeholder="e.g. HQ Room 4B" value={sessionForm.locationName} onChange={(e) => setSessionForm({ ...sessionForm, locationName: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold mb-1">Starts <span className="text-rose-500">*</span></label>
                <input type="datetime-local" className="input-field" required value={sessionForm.startsAt} onChange={(e) => setSessionForm({ ...sessionForm, startsAt: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Ends <span className="text-rose-500">*</span></label>
                <input type="datetime-local" className="input-field" required value={sessionForm.endsAt} onChange={(e) => setSessionForm({ ...sessionForm, endsAt: e.target.value })} />
              </div>
            </div>
            <button type="submit" disabled={sessMut.isPending} className="btn-primary sm:col-span-2 lg:col-span-4">
              {sessMut.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {sessMut.isPending ? 'Scheduling Session...' : 'Schedule Session'}
            </button>
          </form>
        )}

        {(() => {
          const allSess = sessQ.data?.data || [];
          const visibleSessions = instructorFilter
            ? allSess.filter((s) => s.instructor_membership_id === instructorFilter)
            : allSess;

          if (sessionView === 'calendar') {
            const year = calendarMonth.getFullYear();
            const month = calendarMonth.getMonth();
            const firstDay = new Date(year, month, 1).getDay();
            const daysInMonth = new Date(year, month + 1, 0).getDate();
            const cells = [];
            for (let i = 0; i < firstDay; i++) cells.push(null);
            for (let d = 1; d <= daysInMonth; d++) cells.push(d);

            return (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    className="btn-secondary px-2.5 py-1 text-xs"
                    onClick={() => setCalendarMonth(new Date(year, month - 1, 1))}
                  >
                    <ChevronLeft className="w-3.5 h-3.5" /> Prev
                  </button>
                  <span className="text-sm font-bold">
                    {calendarMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
                  </span>
                  <button
                    type="button"
                    className="btn-secondary px-2.5 py-1 text-xs"
                    onClick={() => setCalendarMonth(new Date(year, month + 1, 1))}
                  >
                    Next <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-semibold text-slate-500">
                  {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                    <div key={d} className="py-1">{d}</div>
                  ))}
                </div>
                <div className="grid grid-cols-7 gap-1.5">
                  {cells.map((day, idx) => {
                    if (!day) return <div key={`empty-${idx}`} className="min-h-[78px] rounded-xl bg-slate-50/40 dark:bg-slate-900/30" />;
                    const daySessions = visibleSessions.filter((s) => {
                      const sd = new Date(s.starts_at);
                      return sd.getFullYear() === year && sd.getMonth() === month && sd.getDate() === day;
                    });
                    return (
                      <div key={day} className="min-h-[78px] rounded-xl border border-slate-200 dark:border-slate-800 p-1.5 bg-white dark:bg-slate-900 space-y-1">
                        <span className="text-[11px] font-bold text-slate-500">{day}</span>
                        {daySessions.map((ds) => (
                          <button
                            key={ds.id}
                            type="button"
                            onClick={() => {
                              if (hasPermission('courses', 'edit')) {
                                setEditSession({
                                  id: ds.id,
                                  courseId: ds.course_id,
                                  offeringId: ds.offering_id || '',
                                  instructorMembershipId: ds.instructor_membership_id || '',
                                  title: ds.title || '',
                                  sessionType: ds.session_type || 'virtual_live',
                                  meetingUrl: ds.meeting_url || '',
                                  locationName: ds.location_name || '',
                                  startsAt: toDatetimeLocal(ds.starts_at),
                                  endsAt: toDatetimeLocal(ds.ends_at),
                                  status: ds.status || 'scheduled',
                                  rescheduledReason: ds.rescheduled_reason || ''
                                });
                              } else {
                                downloadIcs(ds);
                              }
                            }}
                            className={`w-full text-left px-1.5 py-0.5 rounded text-[10px] font-medium truncate block ${
                              ds.status === 'cancelled'
                                ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 line-through'
                                : ds.status === 'rescheduled'
                                  ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                                  : 'bg-brand-soft text-brand'
                            }`}
                            title={`${ds.title} (${formatDateTime(ds.starts_at)})${ds.instructor_name ? ` · ${ds.instructor_name}` : ''}`}
                          >
                            {new Date(ds.starts_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} {ds.title}
                          </button>
                        ))}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          }

          return (
            <div className="space-y-2 text-xs">
              {visibleSessions.length === 0 ? (
                <p className="text-xs text-slate-500">No training sessions scheduled yet.</p>
              ) : (
                visibleSessions.map((s) => (
                  <div key={s.id} className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold text-sm">{s.title} — {s.course_title}</p>
                        <StatusBadge status={s.is_expired && s.status !== 'completed' ? 'expired' : s.status} />
                        <span className="px-2 py-0.5 rounded bg-brand-soft text-brand capitalize text-[10px] font-semibold">
                          {String(s.session_type || 'virtual_live').replace('_', ' ')}
                        </span>
                        {s.cohort_name && <span className="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-[10px]">{s.cohort_name}</span>}
                      </div>
                      <p className="text-slate-500 flex flex-wrap items-center gap-3">
                        <span className="inline-flex items-center gap-1"><Clock className="w-3 h-3" /> {formatDateTime(s.starts_at)} to {formatDateTime(s.ends_at)}</span>
                        {s.location_name && <span className="inline-flex items-center gap-1"><MapPin className="w-3 h-3" /> {s.location_name}</span>}
                        {s.instructor_name && <span>Instructor: {s.instructor_name}</span>}
                        <span>Attendance: {s.attendance_present || 0}/{s.attendance_recorded || 0} present</span>
                      </p>
                      {s.rescheduled_reason && (
                        <p className="text-[11px] text-amber-700 dark:text-amber-300">Note: {s.rescheduled_reason}</p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {s.meeting_url && (
                        s.is_expired ? (
                          <button type="button" disabled className="btn-secondary px-2.5 py-1 text-xs opacity-60 cursor-not-allowed">
                            <Ban className="w-3.5 h-3.5" /> Ended
                          </button>
                        ) : (
                          <a href={s.meeting_url} target="_blank" rel="noreferrer" className="btn-secondary px-2.5 py-1 text-xs">
                            <Video className="w-3.5 h-3.5" /> Join
                          </a>
                        )
                      )}
                      <button
                        type="button"
                        className="btn-secondary px-2.5 py-1 text-xs"
                        onClick={() => downloadIcs(s)}
                        title="Download .ics calendar invite"
                      >
                        <Download className="w-3.5 h-3.5" /> .ics
                      </button>
                      {(hasPermission('courses', 'edit') || isInstructor) && (
                        <button
                          type="button"
                          className="btn-secondary px-2.5 py-1 text-xs"
                          onClick={() => setAttendanceSession(s)}
                        >
                          <UserCheck className="w-3.5 h-3.5" /> Attendance
                        </button>
                      )}
                      {hasPermission('courses', 'edit') && (
                        <button
                          type="button"
                          className="btn-secondary p-1.5 text-xs"
                          onClick={() =>
                            setEditSession({
                              id: s.id,
                              courseId: s.course_id,
                              offeringId: s.offering_id || '',
                              instructorMembershipId: s.instructor_membership_id || '',
                              title: s.title || '',
                              sessionType: s.session_type || 'virtual_live',
                              meetingUrl: s.meeting_url || '',
                              locationName: s.location_name || '',
                              startsAt: toDatetimeLocal(s.starts_at),
                              endsAt: toDatetimeLocal(s.ends_at),
                              status: s.status || 'scheduled',
                              rescheduledReason: s.rescheduled_reason || ''
                            })
                          }
                          title="Edit / Reschedule session"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {hasPermission('courses', 'edit') && s.status !== 'completed' && (
                        <button
                          type="button"
                          disabled={updateSessMut.isPending && updateSessMut.variables?.id === s.id}
                          className="btn-secondary px-2.5 py-1 text-xs"
                          onClick={() => updateSessMut.mutate({ id: s.id, status: 'completed' })}
                        >
                          Mark Completed
                        </button>
                      )}
                      {hasPermission('courses', 'edit') && (
                        <button
                          type="button"
                          disabled={deleteSessMut.isPending && deleteSessMut.variables === s.id}
                          className="btn-secondary p-1.5 text-xs text-rose-600"
                          onClick={() => deleteSessMut.mutate(s.id)}
                          title="Delete session"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          );
        })()}
      </div>

      {/* Create Cohort / Offering Modal */}
      <Modal open={offeringOpen} onClose={() => setOfferingOpen(false)} title="Create Cohort / Course Offering">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createOfferingMut.mutate({
              ...offeringForm,
              capacity: offeringForm.capacity ? Number(offeringForm.capacity) : null,
              instructorMembershipId: offeringForm.instructorMembershipId || null,
              startsAt: offeringForm.startsAt ? new Date(offeringForm.startsAt).toISOString() : null,
              endsAt: offeringForm.endsAt ? new Date(offeringForm.endsAt).toISOString() : null,
              dueDate: offeringForm.dueDate ? new Date(offeringForm.dueDate).toISOString() : null
            });
          }}
          className="space-y-3"
        >
          <div>
            <label className="block text-xs font-semibold mb-1">{terminology.course} <span className="text-rose-500">*</span></label>
            <select className="input-field" required value={offeringForm.courseId} onChange={(e) => setOfferingForm({ ...offeringForm, courseId: e.target.value })}>
              <option value="">Select course...</option>
              {(coursesQ.data?.data || []).map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Cohort / Batch Name <span className="text-rose-500">*</span></label>
              <input className="input-field" required placeholder="e.g. Winter 2026 Cohort A" value={offeringForm.cohortName} onChange={(e) => setOfferingForm({ ...offeringForm, cohortName: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Delivery Mode</label>
              <select className="input-field" value={offeringForm.deliveryMode} onChange={(e) => setOfferingForm({ ...offeringForm, deliveryMode: e.target.value })}>
                <option value="self_paced">Self-paced</option>
                <option value="instructor_led">Instructor-led</option>
                <option value="virtual_live">Virtual Live</option>
                <option value="blended">Blended</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Instructor (Optional)</label>
              <select className="input-field" value={offeringForm.instructorMembershipId} onChange={(e) => setOfferingForm({ ...offeringForm, instructorMembershipId: e.target.value })}>
                <option value="">Unassigned</option>
                {users.map((u) => <option key={u.membership_id} value={u.membership_id}>{u.full_name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Seat Capacity (Optional)</label>
              <input type="number" min={1} className="input-field" value={offeringForm.capacity} onChange={(e) => setOfferingForm({ ...offeringForm, capacity: e.target.value })} />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Starts At</label>
              <input type="datetime-local" className="input-field" value={offeringForm.startsAt} onChange={(e) => setOfferingForm({ ...offeringForm, startsAt: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Ends At</label>
              <input type="datetime-local" className="input-field" value={offeringForm.endsAt} onChange={(e) => setOfferingForm({ ...offeringForm, endsAt: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Completion Due Date</label>
              <input type="datetime-local" className="input-field" value={offeringForm.dueDate} onChange={(e) => setOfferingForm({ ...offeringForm, dueDate: e.target.value })} />
            </div>
          </div>
          <div className="flex flex-wrap gap-4 pt-1">
            <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input type="checkbox" checked={offeringForm.waitlistEnabled} onChange={(e) => setOfferingForm({ ...offeringForm, waitlistEnabled: e.target.checked })} />
              Enable automatic waitlist when full
            </label>
            <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input type="checkbox" checked={offeringForm.requiresApproval} onChange={(e) => setOfferingForm({ ...offeringForm, requiresApproval: e.target.checked })} />
              Require manager/admin approval on self-enroll
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn-secondary" onClick={() => setOfferingOpen(false)}>Cancel</button>
            <button type="submit" disabled={createOfferingMut.isPending} className="btn-primary">
              {createOfferingMut.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {createOfferingMut.isPending ? 'Creating Cohort...' : 'Create Cohort'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Cohort / Offering Modal */}
      <Modal open={Boolean(editOffering)} onClose={() => setEditOffering(null)} title="Edit Cohort / Course Offering">
        {editOffering && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateOfferingMut.mutate({
                id: editOffering.id,
                cohortName: editOffering.cohortName,
                deliveryMode: editOffering.deliveryMode,
                instructorMembershipId: editOffering.instructorMembershipId || null,
                capacity: editOffering.capacity ? Number(editOffering.capacity) : null,
                waitlistEnabled: editOffering.waitlistEnabled,
                requiresApproval: editOffering.requiresApproval,
                startsAt: editOffering.startsAt ? new Date(editOffering.startsAt).toISOString() : null,
                endsAt: editOffering.endsAt ? new Date(editOffering.endsAt).toISOString() : null,
                dueDate: editOffering.dueDate ? new Date(editOffering.dueDate).toISOString() : null,
                isActive: editOffering.isActive
              });
            }}
            className="space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Cohort / Batch Name <span className="text-rose-500">*</span></label>
                <input className="input-field" required value={editOffering.cohortName} onChange={(e) => setEditOffering({ ...editOffering, cohortName: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Delivery Mode</label>
                <select className="input-field" value={editOffering.deliveryMode} onChange={(e) => setEditOffering({ ...editOffering, deliveryMode: e.target.value })}>
                  <option value="self_paced">Self-paced</option>
                  <option value="instructor_led">Instructor-led</option>
                  <option value="virtual_live">Virtual Live</option>
                  <option value="blended">Blended</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Instructor</label>
                <select className="input-field" value={editOffering.instructorMembershipId} onChange={(e) => setEditOffering({ ...editOffering, instructorMembershipId: e.target.value })}>
                  <option value="">Unassigned</option>
                  {users.map((u) => <option key={u.membership_id} value={u.membership_id}>{u.full_name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Seat Capacity</label>
                <input type="number" min={1} className="input-field" value={editOffering.capacity} onChange={(e) => setEditOffering({ ...editOffering, capacity: e.target.value })} />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Starts At</label>
                <input type="datetime-local" className="input-field" value={editOffering.startsAt} onChange={(e) => setEditOffering({ ...editOffering, startsAt: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Ends At</label>
                <input type="datetime-local" className="input-field" value={editOffering.endsAt} onChange={(e) => setEditOffering({ ...editOffering, endsAt: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Due Date</label>
                <input type="datetime-local" className="input-field" value={editOffering.dueDate} onChange={(e) => setEditOffering({ ...editOffering, dueDate: e.target.value })} />
              </div>
            </div>
            <div className="flex flex-wrap gap-4 pt-1">
              <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                <input type="checkbox" checked={editOffering.isActive} onChange={(e) => setEditOffering({ ...editOffering, isActive: e.target.checked })} />
                Active (accepting enrollments)
              </label>
              <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                <input type="checkbox" checked={editOffering.waitlistEnabled} onChange={(e) => setEditOffering({ ...editOffering, waitlistEnabled: e.target.checked })} />
                Waitlist Enabled
              </label>
              <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                <input type="checkbox" checked={editOffering.requiresApproval} onChange={(e) => setEditOffering({ ...editOffering, requiresApproval: e.target.checked })} />
                Requires Approval
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className="btn-secondary" onClick={() => setEditOffering(null)}>Cancel</button>
              <button type="submit" disabled={updateOfferingMut.isPending} className="btn-primary">
                {updateOfferingMut.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {updateOfferingMut.isPending ? 'Saving...' : 'Save Cohort'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Edit Enrollment Modal */}
      <Modal open={Boolean(editEnrollment)} onClose={() => setEditEnrollment(null)} title="Edit Enrollment">
        {editEnrollment && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateEnrollmentMut.mutate({
                id: editEnrollment.id,
                offeringId: editEnrollment.offeringId || null,
                isMandatory: editEnrollment.isMandatory,
                dueDate: editEnrollment.dueDate ? new Date(editEnrollment.dueDate).toISOString() : null,
                status: editEnrollment.status
              });
            }}
            className="space-y-3"
          >
            <p className="text-xs text-slate-500">
              Learner: <strong>{editEnrollment.learnerName}</strong> · Course: <strong>{editEnrollment.courseTitle}</strong>
            </p>
            <div>
              <label className="block text-xs font-semibold mb-1">Cohort / Batch</label>
              <select className="input-field" value={editEnrollment.offeringId} onChange={(e) => setEditEnrollment({ ...editEnrollment, offeringId: e.target.value })}>
                <option value="">Open enrollment</option>
                {offerings
                  .filter((o) => o.course_id === editEnrollment.courseId)
                  .map((o) => (
                    <option key={o.id} value={o.id} disabled={o.is_expired}>
                      {o.cohort_name}{o.is_expired ? ' [Expired]' : ''}
                    </option>
                  ))}
              </select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Status</label>
                <select className="input-field" value={editEnrollment.status} onChange={(e) => setEditEnrollment({ ...editEnrollment, status: e.target.value })}>
                  <option value="active">Active</option>
                  <option value="pending_approval">Pending Approval</option>
                  <option value="waitlisted">Waitlisted</option>
                  <option value="completed">Completed</option>
                  <option value="dropped">Dropped</option>
                  <option value="expired">Expired</option>
                  <option value="rejected">Rejected</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Due Date</label>
                <input type="datetime-local" className="input-field" value={editEnrollment.dueDate} onChange={(e) => setEditEnrollment({ ...editEnrollment, dueDate: e.target.value })} />
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input type="checkbox" checked={editEnrollment.isMandatory} onChange={(e) => setEditEnrollment({ ...editEnrollment, isMandatory: e.target.checked })} />
              Mandatory assignment
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className="btn-secondary" onClick={() => setEditEnrollment(null)}>Cancel</button>
              <button type="submit" disabled={updateEnrollmentMut.isPending} className="btn-primary">
                {updateEnrollmentMut.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {updateEnrollmentMut.isPending ? 'Saving...' : 'Save Enrollment'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Edit Live Session Modal */}
      <Modal open={Boolean(editSession)} onClose={() => setEditSession(null)} title="Edit Live / Classroom Session">
        {editSession && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateSessMut.mutate({
                id: editSession.id,
                title: editSession.title,
                offeringId: editSession.offeringId || null,
                instructorMembershipId: editSession.instructorMembershipId || null,
                sessionType: editSession.sessionType,
                meetingUrl: editSession.meetingUrl || null,
                locationName: editSession.locationName || null,
                startsAt: new Date(editSession.startsAt).toISOString(),
                endsAt: new Date(editSession.endsAt).toISOString(),
                status: editSession.status,
                rescheduledReason: editSession.rescheduledReason || null
              });
            }}
            className="space-y-3"
          >
            <div>
              <label className="block text-xs font-semibold mb-1">Session Title <span className="text-rose-500">*</span></label>
              <input className="input-field" required value={editSession.title} onChange={(e) => setEditSession({ ...editSession, title: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Instructor</label>
              <select
                className="input-field"
                value={editSession.instructorMembershipId || ''}
                onChange={(e) => setEditSession({ ...editSession, instructorMembershipId: e.target.value })}
              >
                <option value="">Unassigned</option>
                {users.map((u) => <option key={u.membership_id} value={u.membership_id}>{u.full_name}</option>)}
              </select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Session Type</label>
                <select className="input-field" value={editSession.sessionType} onChange={(e) => setEditSession({ ...editSession, sessionType: e.target.value })}>
                  <option value="virtual_live">Virtual Live</option>
                  <option value="classroom">In-Person / Classroom</option>
                  <option value="blended">Blended</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Status</label>
                <select className="input-field" value={editSession.status} onChange={(e) => setEditSession({ ...editSession, status: e.target.value })}>
                  <option value="scheduled">Scheduled</option>
                  <option value="rescheduled">Rescheduled</option>
                  <option value="completed">Completed</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Meeting URL</label>
                <input className="input-field" value={editSession.meetingUrl} onChange={(e) => setEditSession({ ...editSession, meetingUrl: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Classroom / Location</label>
                <input className="input-field" value={editSession.locationName} onChange={(e) => setEditSession({ ...editSession, locationName: e.target.value })} />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Starts At <span className="text-rose-500">*</span></label>
                <input type="datetime-local" className="input-field" required value={editSession.startsAt} onChange={(e) => setEditSession({ ...editSession, startsAt: e.target.value })} />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Ends At <span className="text-rose-500">*</span></label>
                <input type="datetime-local" className="input-field" required value={editSession.endsAt} onChange={(e) => setEditSession({ ...editSession, endsAt: e.target.value })} />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Reschedule / Status Note (Optional)</label>
              <input className="input-field" value={editSession.rescheduledReason} onChange={(e) => setEditSession({ ...editSession, rescheduledReason: e.target.value })} />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className="btn-secondary" onClick={() => setEditSession(null)}>Cancel</button>
              <button type="submit" disabled={updateSessMut.isPending} className="btn-primary">
                {updateSessMut.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {updateSessMut.isPending ? 'Saving...' : 'Save Session'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Session Attendance Roster Modal */}
      <Modal open={Boolean(attendanceSession)} onClose={() => setAttendanceSession(null)} title={`Attendance — ${attendanceSession?.title || ''}`}>
        {attQ.isLoading ? (
          <LoadingSkeleton rows={4} />
        ) : (
          <div className="space-y-4">
            {(attQ.data?.data?.roster || []).length === 0 ? (
              <p className="text-xs text-slate-500">No active learners enrolled in this course/cohort yet.</p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {(attQ.data?.data?.roster || []).map((r) => {
                  const cur = attendanceDraft[r.membership_id] || { status: r.status || 'unmarked', notes: r.notes || '' };
                  return (
                    <div key={r.membership_id} className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold truncate">{r.learner_name}</p>
                        <p className="text-[11px] text-slate-500 truncate">{r.learner_email}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <select
                          aria-label={`Attendance status for ${r.learner_name}`}
                          className="input-field py-1 text-xs w-28"
                          value={cur.status}
                          disabled={!hasPermission('courses', 'edit')}
                          onChange={(e) =>
                            setAttendanceDraft((prev) => ({
                              ...prev,
                              [r.membership_id]: { ...cur, status: e.target.value }
                            }))
                          }
                        >
                          <option value="unmarked">Unmarked</option>
                          <option value="present">Present</option>
                          <option value="late">Late</option>
                          <option value="absent">Absent</option>
                          <option value="excused">Excused</option>
                        </select>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-secondary" onClick={() => setAttendanceSession(null)}>Close</button>
              {hasPermission('courses', 'edit') && (attQ.data?.data?.roster || []).length > 0 && (
                <button
                  type="button"
                  disabled={saveAttMut.isPending}
                  className="btn-primary"
                  onClick={() => {
                    const records = Object.entries(attendanceDraft).map(([membershipId, val]) => ({
                      membershipId,
                      status: val.status,
                      notes: val.notes
                    }));
                    saveAttMut.mutate({ sessionId: attendanceSession.id, records });
                  }}
                >
                  {saveAttMut.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {saveAttMut.isPending ? 'Saving...' : 'Save Attendance'}
                </button>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
