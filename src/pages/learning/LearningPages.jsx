import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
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
  FolderOpen
} from 'lucide-react';
import { api } from '../../api/client.js';
import { useAuthContext } from '../../hooks/useAuthContext.js';
import { useAppStore } from '../../stores/useAppStore.js';
import { DataTable } from '../../components/ui/DataTable.jsx';
import { ConfirmDialog, Modal, StatusBadge, LoadingSkeleton } from '../../components/ui/Primitives.jsx';
import { LANGUAGE_OPTIONS, useI18n } from '../../utils/i18nTimezone.js';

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
    thumbnailShortUrl: ''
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
  const enrolledCourseIds = new Set(
    (myEnrollQ.data?.data || []).filter((e) => e.status !== 'cancelled').map((e) => e.course_id)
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
        thumbnailAssetId: p.thumbnailAssetId || null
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
                  enrolledCourseIds.has(r.id) ? (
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
                      {enrollSelfMut.isPending && enrollSelfMut.variables === r.id ? 'Enrolling...' : 'Enroll'}
                    </button>
                  )
                )}
                {r.status === 'draft' && hasPermission('courses', 'edit') && (
                  <button className="btn-secondary px-2.5 py-1 text-xs" onClick={() => transitionMut.mutate({ id: r.id, action: 'submit_review' })}>Submit Review</button>
                )}
                {r.status === 'in_review' && hasPermission('courses', 'approve') && (
                  <button className="btn-secondary px-2.5 py-1 text-xs" onClick={() => transitionMut.mutate({ id: r.id, action: 'approve' })}>Approve</button>
                )}
                {['draft', 'in_review', 'approved'].includes(r.status) && hasPermission('courses', 'publish') && (
                  <button className="btn-primary px-2.5 py-1 text-xs" onClick={() => transitionMut.mutate({ id: r.id, action: 'publish' })}>Publish</button>
                )}
                {r.status === 'published' && hasPermission('courses', 'edit') && (
                  <button className="btn-secondary px-2.5 py-1 text-xs" onClick={() => transitionMut.mutate({ id: r.id, action: 'archive' })}>Archive</button>
                )}
                {['in_review', 'approved', 'published', 'archived'].includes(r.status) && hasPermission('courses', 'edit') && (
                  <button className="btn-secondary px-2.5 py-1 text-xs" onClick={() => transitionMut.mutate({ id: r.id, action: 'revert_draft' })}>Revert Draft</button>
                )}
                {hasPermission('courses', 'create') && (
                  <button
                    type="button"
                    disabled={cloneMut.isPending}
                    className="btn-secondary px-2.5 py-1 text-xs"
                    onClick={() => cloneMut.mutate(r.id)}
                    title={r.is_template ? 'Create course from this template' : 'Clone course'}
                  >
                    <CopyPlus className="w-3.5 h-3.5" /> {r.is_template ? 'Use Template' : 'Clone'}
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
            <button type="submit" disabled={createMut.isPending} className="btn-primary">Create {terminology.course}</button>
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
  const courseLookup = id || code;
  const navigate = useNavigate();
  const qc = useQueryClient();
  const addToast = useAppStore((s) => s.addToast);
  const { hasPermission } = useAuthContext();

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
  const [assetUploading, setAssetUploading] = useState(false);
  const [captionUploading, setCaptionUploading] = useState(false);

  const [versionsOpen, setVersionsOpen] = useState(false);
  const [versionForm, setVersionForm] = useState({ title: '', changelog: '' });
  const [editCourseOpen, setEditCourseOpen] = useState(false);
  const [courseEditForm, setCourseEditForm] = useState(null);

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

  const myEnrollQ = useQuery({
    queryKey: ['enrollments', 'mine'],
    queryFn: () => api.get('/enrollments?mine=true'),
    enabled: hasPermission('enrollments', 'view')
  });
  const myEnrollment = (myEnrollQ.data?.data || []).find((e) => e.course_id === courseId && e.status !== 'cancelled');

  const progressQ = useQuery({
    queryKey: ['progress', myEnrollment?.id],
    queryFn: () => api.get(`/progress/enrollment/${myEnrollment.id}`),
    enabled: Boolean(myEnrollment?.id)
  });

  const addModMut = useMutation({
    mutationFn: (payload) => api.post(`/courses/${courseId}/modules`, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['course', courseLookup] });
      setModTitle('');
      setModDescription('');
      addToast({ title: 'Module added', message: 'Course structure updated.', type: 'success' });
    },
    onError: (err) => addToast({ title: 'Module error', message: err.message, type: 'error' })
  });

  const deleteModMut = useMutation({
    mutationFn: (moduleId) => api.delete(`/courses/${courseId}/modules/${moduleId}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['course', courseLookup] });
      setDeleteModTarget(null);
      setActiveLesson(null);
      addToast({ title: 'Module deleted', message: 'Module and its lessons removed.', type: 'info' });
    },
    onError: (err) => addToast({ title: 'Delete failed', message: err.message, type: 'error' })
  });

  const addLessonMut = useMutation({
    mutationFn: (p) =>
      api.post(`/courses/${courseId}/modules/${p.moduleId}/lessons`, {
        title: p.title,
        contentType: p.contentType,
        bodyMarkdown: p.bodyMarkdown || null,
        externalUrl: p.externalUrl || null,
        assetId: p.assetId || null,
        captionAssetId: p.captionAssetId || null,
        transcript: p.transcript || null,
        altText: p.altText || undefined,
        language: p.language || 'en',
        translations: p.translations || {},
        durationMinutes: Number(p.durationMinutes) || 15,
        isRequired: p.isRequired !== false
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['course', courseLookup] });
      setLessonForm(emptyLessonForm);
      setTransDraft({ title: '', bodyMarkdown: '', transcript: '' });
      addToast({ title: 'Lesson added', message: 'Lesson saved to module.', type: 'success' });
    },
    onError: (err) => addToast({ title: 'Error', message: err.message, type: 'error' })
  });

  const deleteLessonMut = useMutation({
    mutationFn: (lessonId) => api.delete(`/courses/${courseId}/lessons/${lessonId}`),
    onSuccess: (_res, deletedId) => {
      qc.invalidateQueries({ queryKey: ['course', courseLookup] });
      if (activeLesson?.id === deletedId) setActiveLesson(null);
      addToast({ title: 'Lesson deleted', message: 'Lesson removed from module.', type: 'info' });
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
      setActiveLesson(null);
      addToast({ title: `Restored v${res.data?.version_number || ''}`, message: 'Course structure switched to restored version.', type: 'success' });
    },
    onError: (err) => addToast({ title: 'Restore failed', message: err.message, type: 'error' })
  });

  const enrollSelfMut = useMutation({
    mutationFn: () => api.post('/enrollments', { courseId }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['enrollments', 'mine'] });
      qc.invalidateQueries({ queryKey: ['enrollments'] });
      qc.invalidateQueries({ queryKey: ['courses'] });
      addToast({ title: 'Enrolled', message: 'You are now enrolled in this course.', type: 'success' });
    },
    onError: (err) => addToast({ title: 'Enrollment failed', message: err.message, type: 'error' })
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
      altText: course.alt_text || ''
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
          <div className="min-w-[200px] space-y-2">
            <div className="flex items-center justify-end">
              <button
                type="button"
                disabled
                className="btn-secondary px-2.5 py-1 text-xs opacity-75 cursor-not-allowed"
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> Enrolled
              </button>
            </div>
            <div className="flex justify-between text-xs font-semibold mb-1">
              <span>Your Completion</span>
              <span>{completionPct}%</span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div className="h-full bg-emerald-500 transition-all" style={{ width: `${completionPct}%` }} />
            </div>
          </div>
        ) : course.status === 'published' && hasPermission('enrollments', 'create') ? (
          <button
            type="button"
            disabled={enrollSelfMut.isPending}
            onClick={() => enrollSelfMut.mutate()}
            className="btn-primary text-xs"
          >
            {enrollSelfMut.isPending ? 'Enrolling...' : 'Enroll in Course'}
          </button>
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
                  <button
                    type="button"
                    className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 shrink-0"
                    onClick={() => setDeleteModTarget(mod)}
                    title="Delete module"
                    aria-label={`Delete module ${mod.title}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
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
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 shrink-0"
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
                        {isLessonDone ? 'Marked' : completeLessonMut.isPending ? 'Marking...' : 'Mark Complete'}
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
                <audio controls className="w-full" src={activeMediaSrc}>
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
                        const file = e.target.files?.[0];
                        if (!file) return;
                        setAssetUploading(true);
                        try {
                          const fd = new FormData();
                          fd.append('file', file);
                          const res = await api.post('/storage/upload', fd);
                          const asset = res.data;
                          setLessonForm((prev) => ({
                            ...prev,
                            assetId: asset.id,
                            externalUrl: asset.shortUrl || '',
                            contentType: asset.asset_kind || prev.contentType
                          }));
                          qc.invalidateQueries({ queryKey: ['storage', 'assets'] });
                          addToast({ title: 'Uploaded to storage', message: `Short link ${asset.shortUrl}`, type: 'success' });
                        } catch (err) {
                          addToast({ title: 'Upload failed', message: err.message, type: 'error' });
                        } finally {
                          setAssetUploading(false);
                          e.target.value = '';
                        }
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
                          const file = e.target.files?.[0];
                          if (!file) return;
                          setCaptionUploading(true);
                          try {
                            const fd = new FormData();
                            fd.append('file', file);
                            const res = await api.post('/storage/upload', fd);
                            setLessonForm((prev) => ({
                              ...prev,
                              captionAssetId: res.data.id,
                              captionShortUrl: res.data.shortUrl || ''
                            }));
                            addToast({ title: 'Captions uploaded', message: res.data.shortUrl, type: 'success' });
                          } catch (err) {
                            addToast({ title: 'Caption upload failed', message: err.message, type: 'error' });
                          } finally {
                            setCaptionUploading(false);
                            e.target.value = '';
                          }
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

              <button type="submit" disabled={addLessonMut.isPending} className="btn-primary text-xs">Save Lesson</button>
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
              <Plus className="w-3.5 h-3.5" /> Create New Version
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
                categoryId: courseEditForm.categoryId || null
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
              <button type="submit" disabled={updateCourseMut.isPending} className="btn-primary">Save Settings</button>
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
          <button className="btn-primary">Create Program</button>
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
                <button className="btn-primary text-xs px-3 py-1.5" onClick={() => enrollMut.mutate(lp.id)}>Enroll in Path</button>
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
            <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
              {(lp.items || []).map((item, idx) => (
                <li key={item.id}>{idx + 1}. {item.course_title}</li>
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
              <button type="submit" disabled={updateMut.isPending} className="btn-primary">Save Changes</button>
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
              <button type="submit" disabled={updateMut.isPending} className="btn-primary">Save Metadata</button>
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
  const { terminology, hasPermission } = useAuthContext();
  const { formatDateTime } = useI18n();
  const [assignForm, setAssignForm] = useState({ courseId: '', departmentId: '' });
  const [sessionForm, setSessionForm] = useState({ courseId: '', title: '', meetingUrl: '', startsAt: '', endsAt: '' });

  const enrQ = useQuery({ queryKey: ['enrollments'], queryFn: () => api.get('/enrollments') });
  const sessQ = useQuery({ queryKey: ['sessions'], queryFn: () => api.get('/enrollments/sessions') });
  const coursesQ = useQuery({ queryKey: ['courses'], queryFn: () => api.get('/courses?limit=100') });
  const deptsQ = useQuery({ queryKey: ['org', 'depts'], queryFn: () => api.get('/departments') });

  const assignMut = useMutation({
    mutationFn: (p) => api.post('/enrollments', p),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['enrollments'] });
      addToast({ title: 'Assigned', message: `Created ${res.data.length} enrollment(s).`, type: 'success' });
    },
    onError: (err) => addToast({ title: 'Error', message: err.message, type: 'error' })
  });

  const sessMut = useMutation({
    mutationFn: (p) => api.post('/enrollments/sessions', p),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['sessions'] });
      setSessionForm({ courseId: '', title: '', meetingUrl: '', startsAt: '', endsAt: '' });
      addToast({ title: 'Live session scheduled', message: 'Added to learning calendar.', type: 'success' });
    }
  });

  if (enrQ.isLoading) return <LoadingSkeleton rows={6} />;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Enrollments & Live Training Sessions</h1>

      {hasPermission('enrollments', 'create') && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            assignMut.mutate({ courseId: assignForm.courseId, departmentId: assignForm.departmentId || undefined });
          }}
          className="card p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end"
        >
          <div>
            <label className="block text-xs font-semibold mb-1">{terminology.course}</label>
            <select className="input-field" required value={assignForm.courseId} onChange={(e) => setAssignForm({ ...assignForm, courseId: e.target.value })}>
              <option value="">Select course...</option>
              {(coursesQ.data?.data || []).map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Assign to {terminology.department} (optional)</label>
            <select className="input-field" value={assignForm.departmentId} onChange={(e) => setAssignForm({ ...assignForm, departmentId: e.target.value })}>
              <option value="">Self-enrollment</option>
              {(deptsQ.data?.data || []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>
          <button className="btn-primary"><Send className="w-4 h-4" /> Assign Learning</button>
        </form>
      )}

      <DataTable
        data={enrQ.data?.data || []}
        searchPlaceholder="Search enrollments..."
        columns={[
          { key: 'learner_name', label: terminology.learner },
          { key: 'course_title', label: terminology.course, render: (r) => <Link to={`/courses/${r.course_id}`} className="text-blue-600 hover:underline font-medium">{r.course_title}</Link> },
          { key: 'department_name', label: terminology.department },
          { key: 'completion_percent', label: 'Progress', render: (r) => `${r.completion_percent || 0}%` },
          { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> }
        ]}
      />

      {/* Live Sessions */}
      <div className="card p-5 space-y-4">
        <h3 className="text-sm font-bold flex items-center gap-2"><Calendar className="w-4 h-4 text-blue-600" /> Live Training Calendar</h3>
        {hasPermission('courses', 'edit') && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sessMut.mutate({
                ...sessionForm,
                startsAt: new Date(sessionForm.startsAt).toISOString(),
                endsAt: new Date(sessionForm.endsAt).toISOString()
              });
            }}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
          >
            <div>
              <label className="block text-xs font-semibold mb-1">{terminology.course} <span className="text-rose-500">*</span></label>
              <select className="input-field" required value={sessionForm.courseId} onChange={(e) => setSessionForm({ ...sessionForm, courseId: e.target.value })}>
                <option value="">Select course...</option>
                {(coursesQ.data?.data || []).map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Session Title <span className="text-rose-500">*</span></label>
              <input className="input-field" required placeholder="e.g. Live Q&A Workshop" value={sessionForm.title} onChange={(e) => setSessionForm({ ...sessionForm, title: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Meeting URL (Optional)</label>
              <input className="input-field" placeholder="https://meet..." value={sessionForm.meetingUrl} onChange={(e) => setSessionForm({ ...sessionForm, meetingUrl: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Starts At <span className="text-rose-500">*</span></label>
              <input type="datetime-local" className="input-field" required value={sessionForm.startsAt} onChange={(e) => setSessionForm({ ...sessionForm, startsAt: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Ends At <span className="text-rose-500">*</span></label>
              <input type="datetime-local" className="input-field" required value={sessionForm.endsAt} onChange={(e) => setSessionForm({ ...sessionForm, endsAt: e.target.value })} />
            </div>
            <button className="btn-primary sm:col-span-2 lg:col-span-5">Schedule Live Session</button>
          </form>
        )}
        <div className="space-y-2 text-xs">
          {(sessQ.data?.data || []).map((s) => (
            <div key={s.id} className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 flex flex-wrap justify-between gap-2">
              <div>
                <p className="font-semibold">{s.title} — {s.course_title}</p>
                <p className="text-slate-500">{formatDateTime(s.starts_at)} to {formatDateTime(s.ends_at)}</p>
              </div>
              {s.meeting_url && <a href={s.meeting_url} target="_blank" rel="noreferrer" className="text-brand hover:underline">Join Link</a>}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
