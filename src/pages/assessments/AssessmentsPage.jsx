import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Award, BookMarked, ClipboardCheck, Download, Eye, History, ListChecks,
  Loader2, Pencil, Play, Plus, ShieldAlert, Trash2, Unlock
} from 'lucide-react';
import { api } from '../../api/client.js';
import { useAuthContext } from '../../hooks/useAuthContext.js';
import { useAppStore } from '../../stores/useAppStore.js';
import { DataTable } from '../../components/ui/DataTable.jsx';
import { ConfirmDialog, Modal, StatusBadge, LoadingSkeleton } from '../../components/ui/Primitives.jsx';
import { useI18n } from '../../utils/i18nTimezone.js';
import { QuestionEditorForm } from './QuestionEditorForm.jsx';
import { ManageQuestionsModal } from './ManageQuestionsModal.jsx';
import { AttemptRunner } from './AttemptRunner.jsx';
import { AttemptReviewModal } from './AttemptReviewModal.jsx';

const EMPTY_ASSESSMENT_FORM = {
  courseId: '',
  moduleId: '',
  rubricId: '',
  title: '',
  description: '',
  assessmentType: 'quiz',
  passingScorePercent: '',
  maxAttempts: '',
  timeLimitMinutes: '',
  randomizeQuestions: false,
  questionDrawCount: '',
  allowResubmission: true,
  isPublished: true
};

export function AssessmentsPage() {
  const qc = useQueryClient();
  const addToast = useAppStore((s) => s.addToast);
  const { hasPermission, isInstructor } = useAuthContext();
  const { formatDate } = useI18n();

  const canManage = hasPermission('assessments', 'edit');
  const canGrade = hasPermission('assessments', 'approve') || canManage;
  const canCreateAssessment = isInstructor && hasPermission('assessments', 'create');

  const [activeTab, setActiveTab] = useState('assessments');
  const [openAssessModal, setOpenAssessModal] = useState(false);
  const [editingAssessId, setEditingAssessId] = useState(null);
  const [form, setForm] = useState(EMPTY_ASSESSMENT_FORM);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const [manageQTarget, setManageQTarget] = useState(null);
  const [activeAttempt, setActiveAttempt] = useState(null);
  const [reviewAttemptId, setReviewAttemptId] = useState(null);
  const [reopenAssessTarget, setReopenAssessTarget] = useState(null);
  const [reopenAssessForm, setReopenAssessForm] = useState({
    extraAttempts: '1',
    reopenAllTimedOut: true,
    reopenAllClosed: false,
    feedback: ''
  });

  const [attemptFilter, setAttemptFilter] = useState('');
  const [gradebookCourseId, setGradebookCourseId] = useState('');
  const [gradebookMode, setGradebookMode] = useState('latest');

  // Rubric builder state
  const [rubricTitle, setRubricTitle] = useState('');
  const [rubricDesc, setRubricDesc] = useState('');
  const [rubricCriteria, setRubricCriteria] = useState([
    { title: 'Accuracy & Completeness', maxPoints: 50 },
    { title: 'Clarity & Explanation', maxPoints: 50 }
  ]);

  const assessQ = useQuery({
    queryKey: ['assessments'],
    queryFn: () => api.get('/assessments'),
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true
  });
  const coursesQ = useQuery({ queryKey: ['courses'], queryFn: () => api.get('/courses') });
  const enrQ = useQuery({
    queryKey: ['enrollments', 'mine'],
    queryFn: () => api.get('/enrollments?mine=true'),
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true
  });
  const rubricsQ = useQuery({
    queryKey: ['assessment-rubrics'],
    queryFn: () => api.get('/assessments/rubrics'),
    enabled: canManage || canCreateAssessment,
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true
  });
  const selectedCourseDetailQ = useQuery({
    queryKey: ['course-modules-ref', form.courseId],
    queryFn: () => api.get(`/courses/${form.courseId}`),
    enabled: Boolean(openAssessModal && form.courseId)
  });

  const attemptsQ = useQuery({
    queryKey: ['assessment-attempts', attemptFilter],
    queryFn: () => api.get(`/assessment-attempts${attemptFilter ? `?status=${attemptFilter}` : ''}`),
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true
  });

  const gradebookQ = useQuery({
    queryKey: ['gradebook', gradebookCourseId, gradebookMode],
    queryFn: () => {
      const params = new URLSearchParams();
      if (gradebookCourseId) params.set('courseId', gradebookCourseId);
      params.set('mode', gradebookMode);
      return api.get(`/assessments/gradebook/entries?${params.toString()}`);
    },
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true
  });

  const bankQ = useQuery({
    queryKey: ['question-bank'],
    queryFn: () => api.get('/assessments/question-bank'),
    enabled: canManage && activeTab === 'bank',
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true
  });

  const invalidateAssessments = () => {
    for (const key of ['assessments', 'assessment-detail', 'assessment-attempts', 'gradebook', 'notifications', 'progress', 'certificates']) {
      qc.invalidateQueries({ queryKey: [key] });
      qc.refetchQueries({ queryKey: [key], type: 'active' });
    }
  };

  const saveAssessMut = useMutation({
    mutationFn: (payload) =>
      editingAssessId
        ? api.patch(`/assessments/${editingAssessId}`, payload)
        : api.post('/assessments', payload),
    onSuccess: () => {
      invalidateAssessments();
      setOpenAssessModal(false);
      setEditingAssessId(null);
      setForm(EMPTY_ASSESSMENT_FORM);
      addToast({
        title: editingAssessId ? 'Assessment updated' : 'Assessment created',
        message: editingAssessId ? 'Settings saved.' : 'Learners have been notified.',
        type: 'success'
      });
    },
    onError: (err) => addToast({ title: 'Save failed', message: err.message, type: 'error' })
  });

  const deleteAssessMut = useMutation({
    mutationFn: (id) => api.delete(`/assessments/${id}`),
    onSuccess: () => {
      invalidateAssessments();
      setDeleteTarget(null);
      addToast({ title: 'Assessment deleted', type: 'info' });
    },
    onError: (err) => addToast({ title: 'Delete failed', message: err.message, type: 'error' })
  });

  const startMut = useMutation({
    mutationFn: ({ assessmentId, enrollmentId }) => api.post('/assessment-attempts/start', { assessmentId, enrollmentId }),
    onSuccess: (res) => {
      setActiveAttempt(res.data);
    },
    onError: (err) => addToast({ title: 'Cannot start', message: err.message, type: 'error' })
  });

  const submitMut = useMutation({
    mutationFn: ({ attemptId, payload }) => api.post(`/assessment-attempts/${attemptId}/submit`, payload),
    onSuccess: (res) => {
      setActiveAttempt(null);
      invalidateAssessments();
      if (res.data.timedOut || res.data.status === 'timed_out') {
        addToast({
          title: 'Time Failure — Test Closed',
          message: 'Assessment time limit elapsed. The test screen was closed and recorded as Time Failure.',
          type: 'warning'
        });
        return;
      }
      addToast({
        title: res.data.requiresManualReview ? 'Submitted for Review' : 'Assessment Graded',
        message: res.data.requiresManualReview
          ? 'Manual grading items recorded; Gradebook synced as pending review.'
          : `Score: ${res.data.percentage}% (${res.data.passed ? 'Passed' : 'Did not pass'}) — Gradebook synced.`,
        type: 'success'
      });
    },
    onError: (err, variables) => {
      if (variables?.payload?.timedOut || /time limit|expired/i.test(err.message || '')) {
        setActiveAttempt(null);
        invalidateAssessments();
        addToast({
          title: 'Time Failure — Test Closed',
          message: 'Assessment time limit elapsed and the attempt was closed.',
          type: 'warning'
        });
        return;
      }
      addToast({ title: 'Submit failed', message: err.message, type: 'error' });
    }
  });

  const createBankMut = useMutation({
    mutationFn: (payload) => api.post('/assessments/question-bank', payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['question-bank'] });
      addToast({ title: 'Bank question added', type: 'success' });
    },
    onError: (err) => addToast({ title: 'Error', message: err.message, type: 'error' })
  });

  const deleteBankMut = useMutation({
    mutationFn: (id) => api.delete(`/assessments/question-bank/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['question-bank'] });
      addToast({ title: 'Removed from Question Bank', type: 'info' });
    }
  });

  const createRubricMut = useMutation({
    mutationFn: (payload) => api.post('/assessments/rubrics', payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['assessment-rubrics'] });
      setRubricTitle('');
      setRubricDesc('');
      setRubricCriteria([
        { title: 'Accuracy & Completeness', maxPoints: 50 },
        { title: 'Clarity & Explanation', maxPoints: 50 }
      ]);
      addToast({ title: 'Grading rubric created', type: 'success' });
    },
    onError: (err) => addToast({ title: 'Error', message: err.message, type: 'error' })
  });

  const deleteRubricMut = useMutation({
    mutationFn: (id) => api.delete(`/assessments/rubrics/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['assessment-rubrics'] });
      addToast({ title: 'Rubric deleted', type: 'info' });
    }
  });

  const reopenAssessMut = useMutation({
    mutationFn: ({ assessmentId, payload }) => api.post(`/assessments/${assessmentId}/reopen`, payload),
    onSuccess: (res) => {
      invalidateAssessments();
      setReopenAssessTarget(null);
      const count = res.data?.reopenedLearners ?? 0;
      addToast({
        title: 'Assessment reopened',
        message: count > 0
          ? `Reopened for ${count} learner(s) and notified participants.`
          : 'Assessment is open for new attempts.',
        type: 'success'
      });
    },
    onError: (err) => addToast({ title: 'Reopen failed', message: err.message, type: 'error' })
  });

  const reopenAttemptMut = useMutation({
    mutationFn: ({ attemptId, feedback }) => api.post(`/assessment-attempts/${attemptId}/reopen`, { feedback }),
    onSuccess: () => {
      invalidateAssessments();
      addToast({ title: 'Attempt reopened', message: 'Learner can now re-attempt this assessment.', type: 'success' });
    },
    onError: (err) => addToast({ title: 'Reopen failed', message: err.message, type: 'error' })
  });

  const openEditAssessment = (a) => {
    setEditingAssessId(a.id);
    setForm({
      courseId: a.course_id || '',
      moduleId: a.module_id || '',
      rubricId: a.rubric_id || '',
      title: a.title || '',
      description: a.description || '',
      assessmentType: a.assessment_type || 'quiz',
      passingScorePercent: String(a.passing_score_percent ?? 70),
      maxAttempts: String(a.max_attempts ?? 3),
      timeLimitMinutes: a.time_limit_minutes ? String(a.time_limit_minutes) : '',
      randomizeQuestions: Boolean(a.randomize_questions),
      questionDrawCount: a.question_draw_count ? String(a.question_draw_count) : '',
      allowResubmission: a.allow_resubmission !== false,
      isPublished: a.is_published !== false
    });
    setOpenAssessModal(true);
  };

  const exportGradebookCsv = () => {
    const entries = gradebookQ.data?.data || [];
    const headers = ['Learner', 'Email', 'Course', 'Assessment', 'Attempt', 'Status', 'Score', 'Max Score', 'Percentage', 'Result', 'Feedback'];
    const lines = [
      headers.join(','),
      ...entries.map((e) =>
        [
          e.learner_name,
          e.learner_email,
          e.course_title,
          e.assessment_title,
          e.attempt_number,
          e.attempt_status,
          e.total_score,
          e.max_score,
          `${e.percentage}%`,
          e.attempt_status === 'graded' ? (e.passed ? 'Passed' : 'Failed') : e.attempt_status,
          e.feedback || ''
        ]
          .map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`)
          .join(',')
      )
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'gradebook_export.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const tabs = useMemo(() => {
    const base = [
      { id: 'assessments', label: 'Assessments', icon: ListChecks },
      { id: 'history', label: canGrade ? 'Submissions & Grading' : 'Assessment History', icon: History },
      { id: 'gradebook', label: 'Gradebook', icon: ClipboardCheck }
    ];
    if (canManage) {
      base.push({ id: 'bank', label: 'Question Bank & Rubrics', icon: BookMarked });
    }
    return base;
  }, [canGrade, canManage]);

  if (assessQ.isLoading) return <LoadingSkeleton rows={5} />;

  const gradeSummary = gradebookQ.data?.summary || {};
  const courseModules = selectedCourseDetailQ.data?.data?.modules || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Assessments, Grading &amp; Gradebook</h1>
          <p className="text-sm text-slate-500">
            Timed exams, question banks, rubrics, auto &amp; manual grading, resubmissions, and synced gradebook.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!isInstructor && hasPermission('assessments', 'create') && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-200 border border-amber-200 dark:border-amber-800">
              <ShieldAlert className="w-3.5 h-3.5" /> Instructors only can create assessments
            </span>
          )}
          {canCreateAssessment && (
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                setEditingAssessId(null);
                setForm(EMPTY_ASSESSMENT_FORM);
                setOpenAssessModal(true);
              }}
            >
              <Plus className="w-4 h-4" /> Create Assessment
            </button>
          )}
        </div>
      </div>

      {/* Navigation Tabs */}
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

      {activeAttempt && (
        <AttemptRunner
          activeAttempt={activeAttempt}
          isSubmitting={submitMut.isPending}
          onSubmit={(arg) => submitMut.mutate(arg)}
          onClose={() => setActiveAttempt(null)}
        />
      )}

      {activeTab === 'assessments' && (
        <DataTable
          data={assessQ.data?.data || []}
          searchPlaceholder="Search assessments..."
          columns={[
            {
              key: 'title',
              label: 'Assessment',
              render: (r) => (
                <div>
                  <div className="flex items-center gap-2">
                    <p className="font-semibold">{r.title}</p>
                    {r.is_published === false && (
                      <span className="px-2 py-0.5 text-[10px] font-semibold rounded-full bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800">
                        Closed
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500">
                    {r.course_title}{r.module_title ? ` · ${r.module_title}` : ''}{r.rubric_title ? ` · Rubric: ${r.rubric_title}` : ''}
                  </p>
                </div>
              )
            },
            {
              key: 'assessment_type',
              label: 'Type & Rules',
              render: (r) => (
                <div className="text-xs">
                  <span className="capitalize font-medium">{r.assessment_type.replace('_', ' ')}</span>
                  <p className="text-[11px] text-slate-400">
                    {r.time_limit_minutes ? `${r.time_limit_minutes}m timed` : 'Untimed'}
                    {r.randomize_questions ? ' · Randomized' : ''}
                  </p>
                </div>
              )
            },
            { key: 'question_count', label: 'Questions' },
            { key: 'passing_score_percent', label: 'Pass %', render: (r) => `${r.passing_score_percent}%` },
            {
              key: 'my_attempts_count',
              label: 'Attempts',
              render: (r) => (
                <span className="text-xs">
                  {r.my_attempts_count || 0} / {r.max_attempts}
                </span>
              )
            },
            {
              key: 'actions',
              label: 'Actions',
              sortable: false,
              render: (r) => {
                const enr = (enrQ.data?.data || []).find((e) => e.course_id === r.course_id && ['active', 'completed'].includes(e.status));
                const latestStatus = r.my_latest_attempt?.status;
                const used = r.my_attempts_count || 0;
                const isClosed = r.is_published === false;
                const blockedByResubmit = !r.allow_resubmission && used >= 1 && latestStatus !== 'resubmission_requested';
                const blockedByMax = used >= r.max_attempts && latestStatus !== 'resubmission_requested';
                const takeLabel = latestStatus === 'resubmission_requested' ? 'Re-attempt' : used > 0 ? 'Retake' : 'Start';

                return (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {enr ? (
                      <button
                        type="button"
                        className="btn-primary px-2.5 py-1 text-xs"
                        disabled={(startMut.isPending && startMut.variables?.assessmentId === r.id) || isClosed || blockedByMax || blockedByResubmit}
                        onClick={() => startMut.mutate({ assessmentId: r.id, enrollmentId: enr.id })}
                      >
                        {startMut.isPending && startMut.variables?.assessmentId === r.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Play className="w-3.5 h-3.5" />
                        )}
                        {isClosed ? 'Closed' : blockedByMax ? 'Limit Reached' : blockedByResubmit ? 'Submitted' : takeLabel}
                      </button>
                    ) : (
                      !canManage && <span className="text-xs text-slate-400">Enroll first</span>
                    )}

                    {canGrade && (
                      <button
                        type="button"
                        className="btn-secondary px-2.5 py-1 text-xs text-emerald-700 dark:text-emerald-300"
                        onClick={() => {
                          setReopenAssessForm({
                            extraAttempts: '1',
                            reopenAllTimedOut: true,
                            reopenAllClosed: r.is_published === false,
                            feedback: ''
                          });
                          setReopenAssessTarget(r);
                        }}
                        title="Reopen closed or expired attempts"
                      >
                        <Unlock className="w-3.5 h-3.5" /> Reopen
                      </button>
                    )}

                    {canManage && (
                      <>
                        <button
                          type="button"
                          className="btn-secondary px-2.5 py-1 text-xs"
                          onClick={() => setManageQTarget(r)}
                        >
                          Questions ({r.question_count})
                        </button>
                        <button
                          type="button"
                          className="btn-secondary px-2 py-1 text-xs"
                          onClick={() => openEditAssessment(r)}
                          title="Edit assessment settings"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          className="btn-secondary px-2 py-1 text-xs text-rose-600"
                          onClick={() => setDeleteTarget(r)}
                          title="Delete assessment"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                );
              }
            }
          ]}
        />
      )}

      {activeTab === 'history' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-bold flex items-center gap-2">
              <History className="w-4 h-4 text-brand" />
              {canGrade ? 'Assessment Submissions & Manual Grading Queue' : 'My Assessment History'}
            </h3>
            <select
              className="input-field w-52 text-xs"
              value={attemptFilter}
              onChange={(e) => setAttemptFilter(e.target.value)}
            >
              <option value="">All Statuses</option>
              <option value="submitted">Pending Manual Review</option>
              <option value="graded">Graded</option>
              <option value="timed_out">Time Failure</option>
              <option value="resubmission_requested">Resubmission Requested</option>
              <option value="in_progress">In Progress</option>
            </select>
          </div>

          <DataTable
            data={attemptsQ.data?.data || []}
            searchPlaceholder="Search attempts by learner or assessment..."
            columns={[
              { key: 'learner_name', label: 'Learner' },
              {
                key: 'assessment_title',
                label: 'Assessment',
                render: (r) => (
                  <div>
                    <p className="font-semibold">{r.assessment_title}</p>
                    <p className="text-xs text-slate-500">{r.course_title}</p>
                  </div>
                )
              },
              { key: 'attempt_number', label: 'Attempt #', render: (r) => `#${r.attempt_number}` },
              {
                key: 'status',
                label: 'Status',
                render: (r) => (
                  <StatusBadge
                    status={r.status === 'graded' ? (r.passed ? 'approved' : 'suspended') : r.status}
                  />
                )
              },
              {
                key: 'percentage',
                label: 'Score',
                render: (r) =>
                  r.percentage !== null && r.percentage !== undefined
                    ? `${r.percentage}% (${r.score_earned}/${r.score_possible})`
                    : `${r.score_earned ?? 0}/${r.score_possible ?? 0} provisional`
              },
              {
                key: 'submitted_at',
                label: 'Submitted',
                render: (r) => (r.submitted_at ? formatDate(r.submitted_at) : 'In Progress')
              },
              {
                key: 'actions',
                label: 'Actions',
                sortable: false,
                render: (r) => (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      className="btn-secondary px-2.5 py-1 text-xs"
                      onClick={() => setReviewAttemptId(r.id)}
                    >
                      <Eye className="w-3.5 h-3.5" /> {canGrade ? 'Review / Grade' : 'View Result'}
                    </button>
                    {canGrade && ['timed_out', 'graded', 'submitted'].includes(r.status) && (
                      <button
                        type="button"
                        disabled={reopenAttemptMut.isPending && reopenAttemptMut.variables?.attemptId === r.id}
                        className="btn-secondary px-2.5 py-1 text-xs text-emerald-700 dark:text-emerald-300"
                        onClick={() =>
                          reopenAttemptMut.mutate({
                            attemptId: r.id,
                            feedback: r.status === 'timed_out'
                              ? 'Time failure reopened by trainer — you may re-attempt.'
                              : 'Assessment reopened by trainer for re-attempt.'
                          })
                        }
                        title="Reopen for learner re-attempt"
                      >
                        {reopenAttemptMut.isPending && reopenAttemptMut.variables?.attemptId === r.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Unlock className="w-3.5 h-3.5" />
                        )}
                        Reopen
                      </button>
                    )}
                  </div>
                )
              }
            ]}
          />
        </div>
      )}

      {activeTab === 'gradebook' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="card p-3.5">
              <p className="text-[11px] text-slate-500 font-semibold uppercase">Synced Entries</p>
              <p className="text-xl font-bold mt-1">{gradeSummary.totalEntries ?? 0}</p>
            </div>
            <div className="card p-3.5">
              <p className="text-[11px] text-slate-500 font-semibold uppercase">Graded</p>
              <p className="text-xl font-bold mt-1">{gradeSummary.gradedCount ?? 0}</p>
            </div>
            <div className="card p-3.5">
              <p className="text-[11px] text-slate-500 font-semibold uppercase">Average Score</p>
              <p className="text-xl font-bold mt-1">{gradeSummary.averagePercent ?? 0}%</p>
            </div>
            <div className="card p-3.5">
              <p className="text-[11px] text-slate-500 font-semibold uppercase">Pass Rate</p>
              <p className="text-xl font-bold mt-1 text-emerald-600">{gradeSummary.passRatePercent ?? 0}%</p>
            </div>
            <div className="card p-3.5">
              <p className="text-[11px] text-slate-500 font-semibold uppercase">Pending Review</p>
              <p className="text-xl font-bold mt-1 text-amber-600">{gradeSummary.pendingReviewCount ?? 0}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-bold flex items-center gap-2">
              <ClipboardCheck className="w-4 h-4 text-brand" /> Gradebook (Auto-Synced)
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              <select
                className="input-field w-48 text-xs"
                value={gradebookCourseId}
                onChange={(e) => setGradebookCourseId(e.target.value)}
              >
                <option value="">All Courses</option>
                {(coursesQ.data?.data || []).map((c) => (
                  <option key={c.id} value={c.id}>{c.title}</option>
                ))}
              </select>
              <select
                className="input-field w-44 text-xs"
                value={gradebookMode}
                onChange={(e) => setGradebookMode(e.target.value)}
              >
                <option value="latest">Latest Result per Learner</option>
                <option value="all">All Attempts</option>
              </select>
              <button type="button" className="btn-secondary text-xs" onClick={exportGradebookCsv}>
                <Download className="w-3.5 h-3.5" /> Export CSV
              </button>
            </div>
          </div>

          <DataTable
            data={gradebookQ.data?.data || []}
            searchPlaceholder="Search gradebook..."
            columns={[
              { key: 'learner_name', label: 'Learner' },
              { key: 'course_title', label: 'Course' },
              { key: 'assessment_title', label: 'Assessment' },
              { key: 'attempt_number', label: 'Attempt', render: (r) => `#${r.attempt_number}` },
              { key: 'percentage', label: 'Score', render: (r) => `${r.percentage}% (${r.total_score}/${r.max_score})` },
              {
                key: 'passed',
                label: 'Result',
                render: (r) => (
                  <StatusBadge
                    status={r.attempt_status === 'graded' ? (r.passed ? 'approved' : 'suspended') : r.attempt_status}
                  />
                )
              },
              { key: 'feedback', label: 'Feedback', render: (r) => <span className="text-xs text-slate-500">{r.feedback || '—'}</span> },
              {
                key: 'actions',
                label: 'Inspect',
                sortable: false,
                render: (r) => (
                  <button
                    type="button"
                    className="btn-secondary px-2.5 py-1 text-xs"
                    onClick={() => setReviewAttemptId(r.attempt_id)}
                  >
                    <Eye className="w-3.5 h-3.5" /> {canGrade ? 'Grade' : 'View'}
                  </button>
                )
              }
            ]}
          />
        </div>
      )}

      {activeTab === 'bank' && canManage && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Question Bank Panel */}
          <div className="space-y-4">
            <h3 className="text-sm font-bold flex items-center gap-2">
              <BookMarked className="w-4 h-4 text-brand" /> Reusable Question Bank
            </h3>
            <QuestionEditorForm
              showBankToggle={false}
              isPending={createBankMut.isPending}
              submitLabel="Add to Question Bank"
              onSubmit={(payload, resetForm) => createBankMut.mutate(payload, { onSuccess: () => resetForm() })}
            />
            <div className="space-y-2">
              {(bankQ.data?.data || []).map((bq) => (
                <div key={bq.id} className="card p-3.5 flex items-start justify-between gap-3 text-xs">
                  <div>
                    <p className="font-semibold">{bq.prompt}</p>
                    <p className="text-[11px] text-slate-500 uppercase mt-0.5">
                      {bq.question_type.replace('_', ' ')} · {bq.points} pts · {(bq.options || []).length} option(s)
                    </p>
                  </div>
                  <button
                    type="button"
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600"
                    onClick={() => deleteBankMut.mutate(bq.id)}
                    title="Remove from Question Bank"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Grading Rubrics Panel */}
          <div className="space-y-4">
            <h3 className="text-sm font-bold flex items-center gap-2">
              <Award className="w-4 h-4 text-brand" /> Grading Rubrics
            </h3>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                createRubricMut.mutate({
                  title: rubricTitle.trim(),
                  description: rubricDesc.trim() || null,
                  criteria: rubricCriteria.map((c) => ({ title: c.title.trim(), maxPoints: Number(c.maxPoints) || 10, levels: [] }))
                });
              }}
              className="card p-4 space-y-3"
            >
              <div>
                <label className="block text-xs font-semibold mb-1">Rubric Title <span className="text-rose-500">*</span></label>
                <input
                  className="input-field text-xs"
                  required
                  placeholder="e.g. Incident Response Assignment Rubric"
                  value={rubricTitle}
                  onChange={(e) => setRubricTitle(e.target.value)}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Description</label>
                <input
                  className="input-field text-xs"
                  placeholder="Optional instructions for graders..."
                  value={rubricDesc}
                  onChange={(e) => setRubricDesc(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold">Criteria</span>
                  <button
                    type="button"
                    className="text-xs font-semibold text-brand hover:underline inline-flex items-center gap-1"
                    onClick={() => setRubricCriteria([...rubricCriteria, { title: '', maxPoints: 25 }])}
                  >
                    <Plus className="w-3 h-3" /> Add Criterion
                  </button>
                </div>
                {rubricCriteria.map((c, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      className="input-field text-xs flex-1"
                      required
                      placeholder={`Criterion ${idx + 1}`}
                      value={c.title}
                      onChange={(e) => {
                        const next = [...rubricCriteria];
                        next[idx] = { ...next[idx], title: e.target.value };
                        setRubricCriteria(next);
                      }}
                    />
                    <input
                      type="number"
                      min={1}
                      required
                      className="input-field text-xs w-24"
                      placeholder="Max pts"
                      value={c.maxPoints}
                      onChange={(e) => {
                        const next = [...rubricCriteria];
                        next[idx] = { ...next[idx], maxPoints: e.target.value };
                        setRubricCriteria(next);
                      }}
                    />
                    {rubricCriteria.length > 1 && (
                      <button
                        type="button"
                        className="p-1 text-slate-400 hover:text-rose-600"
                        onClick={() => setRubricCriteria(rubricCriteria.filter((_, i) => i !== idx))}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <button type="submit" disabled={createRubricMut.isPending} className="btn-primary text-xs">
                {createRubricMut.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {createRubricMut.isPending ? 'Creating Rubric...' : 'Save Grading Rubric'}
              </button>
            </form>

            <div className="space-y-2">
              {(rubricsQ.data?.data || []).map((rub) => (
                <div key={rub.id} className="card p-3.5 flex items-start justify-between gap-3 text-xs">
                  <div>
                    <p className="font-semibold">{rub.title}</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {(rub.criteria || []).map((c) => `${c.title} (${c.maxPoints} pts)`).join(' · ')}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600"
                    onClick={() => deleteRubricMut.mutate(rub.id)}
                    title="Delete rubric"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Assessment Modal */}
      <Modal
        open={openAssessModal}
        onClose={() => {
          setOpenAssessModal(false);
          setEditingAssessId(null);
        }}
        title={editingAssessId ? 'Edit Assessment Settings' : 'Create Assessment'}
        maxWidth="max-w-2xl"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveAssessMut.mutate({
              courseId: form.courseId,
              moduleId: form.moduleId || null,
              rubricId: form.rubricId || null,
              title: form.title.trim(),
              description: form.description.trim() || null,
              assessmentType: form.assessmentType,
              passingScorePercent: Number(form.passingScorePercent || 70),
              maxAttempts: Number(form.maxAttempts || 3),
              timeLimitMinutes: form.timeLimitMinutes ? Number(form.timeLimitMinutes) : null,
              randomizeQuestions: Boolean(form.randomizeQuestions),
              questionDrawCount: form.questionDrawCount ? Number(form.questionDrawCount) : null,
              allowResubmission: Boolean(form.allowResubmission),
              isPublished: Boolean(form.isPublished)
            });
          }}
          className="space-y-3.5 max-h-[75vh] overflow-y-auto pr-1"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Course <span className="text-rose-500">*</span></label>
              <select
                className="input-field"
                required
                value={form.courseId}
                onChange={(e) => setForm({ ...form, courseId: e.target.value, moduleId: '' })}
              >
                <option value="">Select course...</option>
                {(coursesQ.data?.data || []).map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Module (Optional)</label>
              <select
                className="input-field"
                value={form.moduleId}
                onChange={(e) => setForm({ ...form, moduleId: e.target.value })}
              >
                <option value="">Course-wide</option>
                {courseModules.map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1">Assessment Title <span className="text-rose-500">*</span></label>
              <input
                className="input-field"
                required
                placeholder="e.g. Security Foundations Exam"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Type</label>
              <select className="input-field" value={form.assessmentType} onChange={(e) => setForm({ ...form, assessmentType: e.target.value })}>
                <option value="quiz">Quiz</option>
                <option value="exam">Exam</option>
                <option value="assignment">Assignment</option>
                <option value="survey_eval">Survey / Eval</option>
                <option value="practice">Practice</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Pass Mark (%)</label>
              <input
                type="number"
                min={0}
                max={100}
                className="input-field"
                value={form.passingScorePercent}
                onChange={(e) => setForm({ ...form, passingScorePercent: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Max Attempts</label>
              <input
                type="number"
                min={1}
                className="input-field"
                value={form.maxAttempts}
                onChange={(e) => setForm({ ...form, maxAttempts: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Time Limit (Min)</label>
              <input
                type="number"
                min={1}
                className="input-field"
                placeholder="Untimed"
                value={form.timeLimitMinutes}
                onChange={(e) => setForm({ ...form, timeLimitMinutes: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Question Draw Count</label>
              <input
                type="number"
                min={1}
                className="input-field"
                placeholder="All"
                value={form.questionDrawCount}
                onChange={(e) => setForm({ ...form, questionDrawCount: e.target.value })}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Grading Rubric (Optional)</label>
            <select
              className="input-field"
              value={form.rubricId}
              onChange={(e) => setForm({ ...form, rubricId: e.target.value })}
            >
              <option value="">No attached rubric</option>
              {(rubricsQ.data?.data || []).map((rub) => (
                <option key={rub.id} value={rub.id}>{rub.title}</option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap gap-5 pt-1">
            <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={form.randomizeQuestions}
                onChange={(e) => setForm({ ...form, randomizeQuestions: e.target.checked })}
              />
              Randomize Question Order
            </label>
            <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={form.allowResubmission}
                onChange={(e) => setForm({ ...form, allowResubmission: e.target.checked })}
              />
              Allow Resubmission
            </label>
            <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={form.isPublished}
                onChange={(e) => setForm({ ...form, isPublished: e.target.checked })}
              />
              Open for Attempts
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn-secondary" onClick={() => setOpenAssessModal(false)}>Cancel</button>
            <button type="submit" disabled={saveAssessMut.isPending} className="btn-primary">
              {saveAssessMut.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {saveAssessMut.isPending ? 'Saving...' : editingAssessId ? 'Save Changes' : 'Create Assessment'}
            </button>
          </div>
        </form>
      </Modal>

      <ManageQuestionsModal
        assessmentId={manageQTarget?.id}
        assessmentTitle={manageQTarget?.title}
        onClose={() => setManageQTarget(null)}
      />

      <AttemptReviewModal
        attemptId={reviewAttemptId}
        canGrade={canGrade}
        onClose={() => setReviewAttemptId(null)}
      />

      {/* Reopen Assessment Modal */}
      <Modal
        open={Boolean(reopenAssessTarget)}
        onClose={() => setReopenAssessTarget(null)}
        title={`Reopen Assessment — ${reopenAssessTarget?.title || ''}`}
      >
        {reopenAssessTarget && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              reopenAssessMut.mutate({
                assessmentId: reopenAssessTarget.id,
                payload: {
                  extraAttempts: Number(reopenAssessForm.extraAttempts) || 0,
                  reopenAllTimedOut: Boolean(reopenAssessForm.reopenAllTimedOut),
                  reopenAllClosed: Boolean(reopenAssessForm.reopenAllClosed),
                  feedback: reopenAssessForm.feedback.trim() || null
                }
              });
            }}
            className="space-y-3.5"
          >
            <p className="text-xs text-slate-500">
              Reopening publishes the assessment, enables resubmission, and unlocks affected learners so they can start a new timed attempt.
            </p>
            <div>
              <label className="block text-xs font-semibold mb-1">Grant Extra Attempts (+ to current limit of {reopenAssessTarget.max_attempts})</label>
              <input
                type="number"
                min={0}
                max={20}
                className="input-field w-32"
                value={reopenAssessForm.extraAttempts}
                onChange={(e) => setReopenAssessForm({ ...reopenAssessForm, extraAttempts: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={reopenAssessForm.reopenAllTimedOut}
                  onChange={(e) => setReopenAssessForm({ ...reopenAssessForm, reopenAllTimedOut: e.target.checked })}
                />
                Reopen all Time Failure (timed-out) learners
              </label>
              <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={reopenAssessForm.reopenAllClosed}
                  onChange={(e) => setReopenAssessForm({ ...reopenAssessForm, reopenAllClosed: e.target.checked })}
                />
                Also reopen all previously graded / submitted learners
              </label>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Message to Learners (Optional)</label>
              <input
                className="input-field text-xs"
                placeholder="e.g. Assessment reopened after timer adjustment — please re-attempt."
                value={reopenAssessForm.feedback}
                onChange={(e) => setReopenAssessForm({ ...reopenAssessForm, feedback: e.target.value })}
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className="btn-secondary" onClick={() => setReopenAssessTarget(null)}>Cancel</button>
              <button type="submit" disabled={reopenAssessMut.isPending} className="btn-primary">
                {reopenAssessMut.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Unlock className="w-3.5 h-3.5" />}
                {reopenAssessMut.isPending ? 'Reopening...' : 'Reopen Assessment'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && deleteAssessMut.mutate(deleteTarget.id)}
        loading={deleteAssessMut.isPending}
        title="Delete Assessment"
        message={`Permanently delete "${deleteTarget?.title || ''}" and all associated questions and attempts?`}
        confirmLabel="Delete Assessment"
      />
    </div>
  );
}
