import React, { useEffect, useRef, useState } from 'react';
import { Clock, FileUp, Loader2, Send } from 'lucide-react';
import { api } from '../../api/client.js';
import { useAppStore } from '../../stores/useAppStore.js';

function formatCountdown(secondsLeft) {
  if (secondsLeft === null || secondsLeft === undefined) return null;
  const clamped = Math.max(0, secondsLeft);
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function AttemptRunner({ activeAttempt, isSubmitting, onSubmit, onClose }) {
  const addToast = useAppStore((s) => s.addToast);
  const [answers, setAnswers] = useState({});
  const [uploadedNames, setUploadedNames] = useState({});
  const [uploadingQId, setUploadingQId] = useState(null);
  const [secondsLeft, setSecondsLeft] = useState(null);
  const autoSubmittedRef = useRef(false);
  const answersRef = useRef({});
  const onSubmitRef = useRef(onSubmit);

  const attempt = activeAttempt?.attempt;
  const assessment = activeAttempt?.assessment;
  const questions = activeAttempt?.questions || [];

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  useEffect(() => {
    onSubmitRef.current = onSubmit;
  }, [onSubmit]);

  useEffect(() => {
    setAnswers({});
    answersRef.current = {};
    setUploadedNames({});
    autoSubmittedRef.current = false;
  }, [attempt?.id]);

  useEffect(() => {
    if (!attempt?.expires_at) {
      setSecondsLeft(null);
      return undefined;
    }
    const triggerTimeout = () => {
      if (autoSubmittedRef.current) return;
      autoSubmittedRef.current = true;
      onSubmitRef.current({
        attemptId: attempt.id,
        payload: { answers: Object.values(answersRef.current), timedOut: true }
      });
    };

    const calcRemaining = () => Math.max(0, Math.floor((new Date(attempt.expires_at).getTime() - Date.now()) / 1000));
    const initialRemaining = calcRemaining();
    setSecondsLeft(initialRemaining);
    if (initialRemaining <= 0) {
      triggerTimeout();
      return undefined;
    }

    const timer = setInterval(() => {
      const rem = calcRemaining();
      setSecondsLeft(rem);
      if (rem <= 0) {
        clearInterval(timer);
        triggerTimeout();
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [attempt?.id, attempt?.expires_at]);

  const handleFileUpload = async (qId, file) => {
    if (!file) return;
    setUploadingQId(qId);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await api.post('/storage/upload', fd);
      const asset = res.data;
      setAnswers((prev) => ({
        ...prev,
        [qId]: { questionId: qId, fileAssetId: asset.id }
      }));
      setUploadedNames((prev) => ({ ...prev, [qId]: asset.file_name || file.name }));
      addToast({ title: 'File attached', message: `${file.name} uploaded.`, type: 'success' });
    } catch (err) {
      addToast({ title: 'Upload failed', message: err.message, type: 'error' });
    } finally {
      setUploadingQId(null);
    }
  };

  const formattedClock = formatCountdown(secondsLeft);
  const lowTime = secondsLeft !== null && secondsLeft <= 60;

  return (
    <div className="card p-6 space-y-5 border-2" style={{ borderColor: 'var(--brand-primary, #2563eb)' }}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">
            {assessment?.title || 'Assessment'} — Attempt #{attempt.attempt_number}
          </h2>
          <p className="text-xs text-slate-500">
            Pass mark: {assessment?.passing_score_percent ?? 70}% · {questions.length} question(s)
          </p>
        </div>
        <div className="flex items-center gap-2">
          {formattedClock && (
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-mono font-bold ${
                lowTime
                  ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                  : 'bg-brand-soft text-brand'
              }`}
            >
              <Clock className="w-3.5 h-3.5" /> {formattedClock} remaining
            </span>
          )}
          <button type="button" className="btn-secondary text-xs" onClick={onClose}>Close</button>
        </div>
      </div>

      {assessment?.rubric?.criteria?.length > 0 && (
        <div className="p-3 rounded-xl bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-900 text-xs">
          <p className="font-semibold text-indigo-800 dark:text-indigo-200 mb-1">
            Grading Rubric: {assessment.rubric.title}
          </p>
          <div className="flex flex-wrap gap-2">
            {assessment.rubric.criteria.map((c) => (
              <span key={c.id} className="px-2 py-0.5 rounded bg-white/80 dark:bg-slate-900/60">
                {c.title} ({c.maxPoints} pts)
              </span>
            ))}
          </div>
        </div>
      )}

      {questions.length === 0 ? (
        <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 text-xs text-slate-500">
          This assessment has no questions yet. Submitting will send it for rubric/instructor review if applicable.
        </div>
      ) : (
        questions.map((q, idx) => (
          <div key={q.id} className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <p className="font-semibold text-sm">
                {idx + 1}. {q.prompt} <span className="text-xs text-slate-400">({q.points} pts)</span>
              </p>
              <span className="text-[10px] uppercase font-semibold px-2 py-0.5 rounded bg-slate-200/70 dark:bg-slate-700 text-slate-600 dark:text-slate-300 shrink-0">
                {q.question_type.replace('_', ' ')}
              </span>
            </div>

            {['mcq_single', 'mcq_multi', 'true_false'].includes(q.question_type) && (
              <div className="space-y-1.5">
                {(q.options || []).map((o) => (
                  <label key={o.id} className="flex items-center gap-2 text-sm cursor-pointer">
                    <input
                      type={q.question_type === 'mcq_multi' ? 'checkbox' : 'radio'}
                      name={`q_${q.id}`}
                      checked={(answers[q.id]?.selectedOptionIds || []).includes(o.id)}
                      onChange={(e) => {
                        const prev = answers[q.id]?.selectedOptionIds || [];
                        const next = q.question_type === 'mcq_multi'
                          ? (e.target.checked ? [...prev, o.id] : prev.filter((x) => x !== o.id))
                          : [o.id];
                        setAnswers({ ...answers, [q.id]: { questionId: q.id, selectedOptionIds: next } });
                      }}
                    />
                    <span>{o.option_text}</span>
                  </label>
                ))}
              </div>
            )}

            {q.question_type === 'matching' && (
              <div className="space-y-2">
                {(q.options || []).map((pair) => {
                  const chosen = answers[q.id]?.matchingResponse?.[pair.id] || '';
                  return (
                    <div key={pair.id} className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-center text-xs">
                      <span className="px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-medium">
                        {pair.option_text}
                      </span>
                      <select
                        className="input-field text-xs"
                        value={chosen}
                        onChange={(e) => {
                          const prevMap = answers[q.id]?.matchingResponse || {};
                          setAnswers({
                            ...answers,
                            [q.id]: {
                              questionId: q.id,
                              matchingResponse: { ...prevMap, [pair.id]: e.target.value }
                            }
                          });
                        }}
                      >
                        <option value="">Select matching answer...</option>
                        {(q.match_targets || []).map((target, tIdx) => (
                          <option key={`${tIdx}_${target}`} value={target}>{target}</option>
                        ))}
                      </select>
                    </div>
                  );
                })}
              </div>
            )}

            {q.question_type === 'short_answer' && (
              <input
                className="input-field text-sm"
                placeholder="Type your concise answer..."
                value={answers[q.id]?.textResponse || ''}
                onChange={(e) => setAnswers({ ...answers, [q.id]: { questionId: q.id, textResponse: e.target.value } })}
              />
            )}

            {q.question_type === 'essay' && (
              <textarea
                className="input-field text-sm"
                rows={4}
                placeholder="Write your essay response..."
                value={answers[q.id]?.textResponse || ''}
                onChange={(e) => setAnswers({ ...answers, [q.id]: { questionId: q.id, textResponse: e.target.value } })}
              />
            )}

            {q.question_type === 'file_upload' && (
              <div className="flex flex-wrap items-center gap-3">
                <label className="btn-secondary text-xs cursor-pointer">
                  {uploadingQId === q.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileUp className="w-3.5 h-3.5" />}
                  {uploadingQId === q.id ? 'Uploading...' : 'Upload Submission File'}
                  <input
                    type="file"
                    className="hidden"
                    disabled={uploadingQId === q.id}
                    onChange={async (e) => {
                      await handleFileUpload(q.id, e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                </label>
                {uploadedNames[q.id] && (
                  <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                    Attached: {uploadedNames[q.id]}
                  </span>
                )}
              </div>
            )}
          </div>
        ))
      )}

      <div className="flex justify-end">
        <button
          type="button"
          className="btn-primary"
          disabled={isSubmitting || Boolean(uploadingQId)}
          onClick={() =>
            onSubmit({
              attemptId: attempt.id,
              payload: { answers: Object.values(answers) }
            })
          }
        >
          {isSubmitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
          {isSubmitting ? 'Submitting...' : 'Submit Assessment'}
        </button>
      </div>
    </div>
  );
}
