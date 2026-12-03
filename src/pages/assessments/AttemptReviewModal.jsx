import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ExternalLink, Loader2, RotateCcw, Unlock, XCircle } from 'lucide-react';
import { api } from '../../api/client.js';
import { useAppStore } from '../../stores/useAppStore.js';
import { Modal, StatusBadge } from '../../components/ui/Primitives.jsx';

export function AttemptReviewModal({ attemptId, canGrade, onClose }) {
  const qc = useQueryClient();
  const addToast = useAppStore((s) => s.addToast);

  const detailQ = useQuery({
    queryKey: ['attempt-detail', attemptId],
    queryFn: () => api.get(`/assessment-attempts/${attemptId}`),
    enabled: Boolean(attemptId)
  });

  const detail = detailQ.data?.data;
  const [questionScores, setQuestionScores] = useState({});
  const [rubricScores, setRubricScores] = useState({});
  const [applyRubricAsScore, setApplyRubricAsScore] = useState(false);
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    if (!detail) return;
    const ansMap = new Map((detail.answers || []).map((a) => [a.question_id, a]));
    const nextQScores = {};
    for (const q of detail.questions || []) {
      const ans = ansMap.get(q.id);
      nextQScores[q.id] = {
        pointsAwarded: ans ? Number(ans.points_awarded ?? 0) : 0,
        graderFeedback: ans?.grader_feedback || ''
      };
    }
    setQuestionScores(nextQScores);
    setRubricScores(detail.grade?.rubric_scores || {});
    setFeedback(detail.grade?.feedback || '');
    setApplyRubricAsScore((detail.questions || []).length === 0 && Boolean(detail.assessment?.rubric));
  }, [detail]);

  const gradeMut = useMutation({
    mutationFn: (payload) => api.post(`/assessment-attempts/${attemptId}/grade`, payload),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['attempt-detail', attemptId] });
      qc.invalidateQueries({ queryKey: ['assessment-attempts'] });
      qc.invalidateQueries({ queryKey: ['gradebook'] });
      qc.invalidateQueries({ queryKey: ['assessments'] });
      qc.invalidateQueries({ queryKey: ['progress'] });
      qc.invalidateQueries({ queryKey: ['certificates'] });
      addToast({
        title: 'Grade saved & Gradebook synced',
        message: `Final score: ${res.data.percentage}% (${res.data.passed ? 'Passed' : 'Did not pass'})`,
        type: 'success'
      });
      onClose();
    },
    onError: (err) => addToast({ title: 'Grading failed', message: err.message, type: 'error' })
  });

  const resubMut = useMutation({
    mutationFn: (fb) => api.post(`/assessment-attempts/${attemptId}/resubmission`, { feedback: fb }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['attempt-detail', attemptId] });
      qc.invalidateQueries({ queryKey: ['assessment-attempts'] });
      qc.invalidateQueries({ queryKey: ['gradebook'] });
      qc.invalidateQueries({ queryKey: ['assessments'] });
      addToast({ title: 'Resubmission requested', message: 'Learner has been notified to resubmit.', type: 'info' });
      onClose();
    },
    onError: (err) => addToast({ title: 'Request failed', message: err.message, type: 'error' })
  });

  const reopenMut = useMutation({
    mutationFn: (fb) => api.post(`/assessment-attempts/${attemptId}/reopen`, { feedback: fb }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['attempt-detail', attemptId] });
      qc.invalidateQueries({ queryKey: ['assessment-attempts'] });
      qc.invalidateQueries({ queryKey: ['gradebook'] });
      qc.invalidateQueries({ queryKey: ['assessments'] });
      addToast({ title: 'Test reopened', message: 'Learner can now re-attempt this assessment.', type: 'success' });
      onClose();
    },
    onError: (err) => addToast({ title: 'Reopen failed', message: err.message, type: 'error' })
  });

  const ansMap = new Map((detail?.answers || []).map((a) => [a.question_id, a]));
  const rubric = detail?.assessment?.rubric;

  return (
    <Modal
      open={Boolean(attemptId)}
      onClose={onClose}
      title={detail ? `${detail.assessment?.title || 'Attempt'} — #${detail.attempt_number}` : 'Attempt Review'}
      maxWidth="max-w-3xl"
    >
      {detailQ.isLoading || !detail ? (
        <div className="py-8 text-center text-xs text-slate-500">Loading attempt details...</div>
      ) : (
        <div className="space-y-4 max-h-[75vh] overflow-y-auto pr-1">
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div>
              <p className="font-bold text-sm">{detail.learner_name || 'Learner'}</p>
              <p className="text-slate-500">
                {detail.assessment?.course?.title} · Attempt #{detail.attempt_number} · Pass mark {detail.assessment?.passing_score_percent}%
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-sm">
                {detail.percentage !== null && detail.percentage !== undefined
                  ? `${detail.percentage}% (${detail.score_earned}/${detail.score_possible})`
                  : `${detail.score_earned ?? 0}/${detail.score_possible ?? 0} provisional`}
              </span>
              <StatusBadge
                status={
                  detail.status === 'graded'
                    ? (detail.passed ? 'approved' : 'suspended')
                    : detail.status
                }
              />
            </div>
          </div>

          <div className="space-y-3">
            {(detail.questions || []).map((q, idx) => {
              const ans = ansMap.get(q.id);
              const qOpts = q.options || [];
              const selectedSet = new Set(ans?.selected_option_ids || []);
              const qEdit = questionScores[q.id] || { pointsAwarded: 0, graderFeedback: '' };

              return (
                <div key={q.id} className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold text-sm">
                      {idx + 1}. {q.prompt} <span className="text-xs text-slate-400">({q.points} pts)</span>
                    </p>
                    {ans?.is_correct === true && <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />}
                    {ans?.is_correct === false && <XCircle className="w-4 h-4 text-rose-500 shrink-0" />}
                  </div>

                  {['mcq_single', 'mcq_multi', 'true_false'].includes(q.question_type) && (
                    <div className="space-y-1 pl-2">
                      {qOpts.map((o) => {
                        const picked = selectedSet.has(o.id);
                        return (
                          <div
                            key={o.id}
                            className={`px-2 py-1 rounded flex items-center justify-between ${
                              picked ? 'bg-brand-soft text-brand font-semibold' : 'text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            <span>{picked ? '● ' : '○ '}{o.option_text}</span>
                            {o.is_correct && detail.status !== 'in_progress' && (
                              <span className="text-[10px] text-emerald-600 font-semibold">Correct answer</span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {q.question_type === 'matching' && (
                    <div className="space-y-1 pl-2">
                      {qOpts.map((pair) => {
                        const given = ans?.matching_response?.[pair.id] ?? ans?.matching_response?.[pair.option_text] ?? '—';
                        return (
                          <div key={pair.id} className="flex flex-wrap gap-2 items-center">
                            <span className="font-medium">{pair.option_text}</span>
                            <span className="text-slate-400">→</span>
                            <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800">{given}</span>
                            {detail.status !== 'in_progress' && pair.match_target && (
                              <span className="text-[11px] text-emerald-600">(Expected: {pair.match_target})</span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {['short_answer', 'essay'].includes(q.question_type) && (
                    <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/60 whitespace-pre-wrap">
                      {ans?.text_response || <span className="text-slate-400 italic">No written response</span>}
                    </div>
                  )}

                  {q.question_type === 'file_upload' && (
                    <div>
                      {ans?.file_url ? (
                        <a
                          href={ans.file_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 text-brand font-semibold hover:underline"
                        >
                          <ExternalLink className="w-3.5 h-3.5" /> {ans.file_name || 'Download Uploaded File'}
                        </a>
                      ) : (
                        <span className="text-slate-400 italic">No file attached</span>
                      )}
                    </div>
                  )}

                  {q.explanation && detail.status !== 'in_progress' && (
                    <p className="text-[11px] text-slate-500">Explanation: {q.explanation}</p>
                  )}

                  {canGrade ? (
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <div>
                        <label className="block text-[11px] font-semibold mb-0.5">Awarded Points (max {q.points})</label>
                        <input
                          type="number"
                          min={0}
                          max={q.points}
                          step="0.5"
                          className="input-field text-xs py-1.5"
                          value={qEdit.pointsAwarded}
                          onChange={(e) =>
                            setQuestionScores({
                              ...questionScores,
                              [q.id]: { ...qEdit, pointsAwarded: e.target.value }
                            })
                          }
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label className="block text-[11px] font-semibold mb-0.5">Question Feedback</label>
                        <input
                          className="input-field text-xs py-1.5"
                          placeholder="Feedback on this answer..."
                          value={qEdit.graderFeedback}
                          onChange={(e) =>
                            setQuestionScores({
                              ...questionScores,
                              [q.id]: { ...qEdit, graderFeedback: e.target.value }
                            })
                          }
                        />
                      </div>
                    </div>
                  ) : (
                    (ans?.grader_feedback || ans?.points_awarded !== undefined) && (
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] pt-1 text-slate-600 dark:text-slate-300">
                        <span>Score: <strong>{ans?.points_awarded ?? 0} / {q.points}</strong></span>
                        {ans?.grader_feedback && <span>Feedback: {ans.grader_feedback}</span>}
                      </div>
                    )
                  )}
                </div>
              );
            })}
          </div>

          {rubric?.criteria?.length > 0 && (
            <div className="p-3.5 rounded-xl border border-indigo-200 dark:border-indigo-900 bg-indigo-50/40 dark:bg-indigo-950/20 space-y-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-bold text-indigo-800 dark:text-indigo-200">Grading Rubric: {rubric.title}</p>
                {canGrade && (detail.questions || []).length > 0 && (
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={applyRubricAsScore}
                      onChange={(e) => setApplyRubricAsScore(e.target.checked)}
                    />
                    Score final grade from rubric criteria
                  </label>
                )}
              </div>
              {rubric.criteria.map((c) => {
                const cur = rubricScores[c.id] || { points: 0, comment: '' };
                return (
                  <div key={c.id} className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-center p-2 rounded-lg bg-white/80 dark:bg-slate-900/50">
                    <div className="sm:col-span-2">
                      <p className="font-semibold">{c.title}</p>
                      <p className="text-[11px] text-slate-500">Max {c.maxPoints} pts</p>
                    </div>
                    {canGrade ? (
                      <>
                        <input
                          type="number"
                          min={0}
                          max={c.maxPoints}
                          step="0.5"
                          className="input-field text-xs py-1"
                          value={cur.points ?? 0}
                          onChange={(e) =>
                            setRubricScores({
                              ...rubricScores,
                              [c.id]: { ...cur, points: Number(e.target.value) }
                            })
                          }
                        />
                        <input
                          className="input-field text-xs py-1"
                          placeholder="Criterion comment..."
                          value={cur.comment || ''}
                          onChange={(e) =>
                            setRubricScores({
                              ...rubricScores,
                              [c.id]: { ...cur, comment: e.target.value }
                            })
                          }
                        />
                      </>
                    ) : (
                      <div className="sm:col-span-2 text-right">
                        <span className="font-bold">{cur.points ?? 0} / {c.maxPoints}</span>
                        {cur.comment && <p className="text-[11px] text-slate-500">{cur.comment}</p>}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {canGrade ? (
            <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-700">
              <div>
                <label className="block text-xs font-semibold mb-1">Overall Instructor Feedback</label>
                <textarea
                  className="input-field text-xs"
                  rows={2}
                  placeholder="Provide overall feedback for the learner..."
                  value={feedback}
                  onChange={(e) => setFeedback(e.target.value)}
                />
              </div>
              <div className="flex flex-wrap justify-between gap-2">
                <div className="flex flex-wrap gap-2">
                  {detail.status !== 'in_progress' && (
                    <button
                      type="button"
                      disabled={reopenMut.isPending}
                      className="btn-secondary text-xs text-emerald-700 dark:text-emerald-300"
                      onClick={() => reopenMut.mutate(feedback || 'Reopened by trainer — you may re-attempt this test.')}
                    >
                      {reopenMut.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Unlock className="w-3.5 h-3.5" />}
                      {reopenMut.isPending ? 'Reopening...' : 'Reopen for Re-attempt'}
                    </button>
                  )}
                  {detail.assessment?.allow_resubmission !== false && (
                    <button
                      type="button"
                      disabled={resubMut.isPending}
                      className="btn-secondary text-xs text-amber-700 dark:text-amber-300"
                      onClick={() => resubMut.mutate(feedback || 'Please review feedback and resubmit.')}
                    >
                      {resubMut.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RotateCcw className="w-3.5 h-3.5" />}
                      {resubMut.isPending ? 'Requesting...' : 'Request Resubmission'}
                    </button>
                  )}
                </div>
                <div className="flex gap-2">
                  <button type="button" className="btn-secondary text-xs" onClick={onClose}>Close</button>
                  <button
                    type="button"
                    disabled={gradeMut.isPending}
                    className="btn-primary text-xs"
                    onClick={() =>
                      gradeMut.mutate({
                        questionScores: Object.entries(questionScores).map(([questionId, val]) => ({
                          questionId,
                          pointsAwarded: Number(val.pointsAwarded) || 0,
                          graderFeedback: val.graderFeedback || null
                        })),
                        rubricScores,
                        applyRubricAsScore,
                        feedback: feedback || null
                      })
                    }
                  >
                    {gradeMut.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    {gradeMut.isPending ? 'Saving...' : 'Save Grade & Sync Gradebook'}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            detail.grade?.feedback && (
              <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs">
                <span className="font-semibold">Instructor Feedback: </span>
                <span>{detail.grade.feedback}</span>
              </div>
            )
          )}
        </div>
      )}
    </Modal>
  );
}
