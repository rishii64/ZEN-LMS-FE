import React, { useState } from 'react';
import { Loader2, Plus, Trash2 } from 'lucide-react';

export const QUESTION_TYPES = [
  { value: 'mcq_single', label: 'Multiple Choice (Single)' },
  { value: 'mcq_multi', label: 'Multiple Select' },
  { value: 'true_false', label: 'True / False' },
  { value: 'short_answer', label: 'Short Answer' },
  { value: 'essay', label: 'Essay (Manual Grading)' },
  { value: 'matching', label: 'Matching Pairs' },
  { value: 'file_upload', label: 'File Upload (Manual Grading)' }
];

export function buildEmptyQuestion(questionType = 'mcq_single', showBankToggle = true) {
  let options = [];
  if (questionType === 'mcq_single' || questionType === 'mcq_multi') {
    options = [
      { optionText: '', matchTarget: '', isCorrect: true },
      { optionText: '', matchTarget: '', isCorrect: false }
    ];
  } else if (questionType === 'true_false') {
    options = [
      { optionText: 'True', matchTarget: '', isCorrect: true },
      { optionText: 'False', matchTarget: '', isCorrect: false }
    ];
  } else if (questionType === 'matching') {
    options = [
      { optionText: '', matchTarget: '', isCorrect: true },
      { optionText: '', matchTarget: '', isCorrect: true }
    ];
  }

  return {
    questionType,
    prompt: '',
    explanation: '',
    points: 10,
    correctAnswer: '',
    isBankItem: showBankToggle ? false : true,
    options
  };
}

export function QuestionEditorForm({
  initialValue = null,
  showBankToggle = true,
  isPending = false,
  submitLabel = 'Save Question',
  onCancel,
  onSubmit
}) {
  const [form, setForm] = useState(() => initialValue || buildEmptyQuestion('mcq_single', showBankToggle));

  const changeType = (nextType) => {
    const template = buildEmptyQuestion(nextType, showBankToggle);
    setForm((prev) => ({
      ...template,
      prompt: prev.prompt,
      explanation: prev.explanation,
      points: prev.points,
      isBankItem: prev.isBankItem
    }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const payload = {
      questionType: form.questionType,
      prompt: form.prompt.trim(),
      explanation: form.explanation?.trim() || null,
      points: Number(form.points) || 1,
      isBankItem: showBankToggle ? Boolean(form.isBankItem) : true
    };

    if (['mcq_single', 'mcq_multi', 'true_false', 'matching'].includes(form.questionType)) {
      payload.options = (form.options || [])
        .filter((o) => String(o.optionText || '').trim())
        .map((o) => ({
          optionText: o.optionText.trim(),
          matchTarget: form.questionType === 'matching' ? String(o.matchTarget || '').trim() : null,
          isCorrect: form.questionType === 'matching' ? true : Boolean(o.isCorrect)
        }));
    } else if (form.questionType === 'short_answer') {
      const keys = String(form.correctAnswer || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      payload.correctAnswer = keys.length > 0 ? keys : null;
      payload.options = [];
    } else {
      payload.options = [];
    }

    onSubmit(payload, () => {
      if (!initialValue) {
        setForm(buildEmptyQuestion(form.questionType, showBankToggle));
      }
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3 p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/30">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="sm:col-span-2">
          <label className="block text-xs font-semibold mb-1">Question Type</label>
          <select className="input-field text-xs" value={form.questionType} onChange={(e) => changeType(e.target.value)}>
            {QUESTION_TYPES.map((qt) => (
              <option key={qt.value} value={qt.value}>{qt.label}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1">Points</label>
          <input
            type="number"
            min={1}
            step="0.5"
            required
            className="input-field text-xs"
            value={form.points}
            onChange={(e) => setForm({ ...form, points: e.target.value })}
          />
        </div>
      </div>

      <div>
        <label className="block text-xs font-semibold mb-1">Question Prompt <span className="text-rose-500">*</span></label>
        <textarea
          className="input-field text-xs"
          rows={2}
          required
          placeholder="Enter your question..."
          value={form.prompt}
          onChange={(e) => setForm({ ...form, prompt: e.target.value })}
        />
      </div>

      {['mcq_single', 'mcq_multi', 'true_false'].includes(form.questionType) && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold">Answer Choices (check correct)</span>
            {form.questionType !== 'true_false' && (
              <button
                type="button"
                className="text-xs font-semibold text-brand hover:underline inline-flex items-center gap-1"
                onClick={() =>
                  setForm({
                    ...form,
                    options: [...(form.options || []), { optionText: '', matchTarget: '', isCorrect: false }]
                  })
                }
              >
                <Plus className="w-3 h-3" /> Add Option
              </button>
            )}
          </div>
          {(form.options || []).map((opt, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <input
                type={form.questionType === 'mcq_multi' ? 'checkbox' : 'radio'}
                name="correct_option_selector"
                checked={Boolean(opt.isCorrect)}
                onChange={(e) => {
                  const next = (form.options || []).map((o, i) => {
                    if (form.questionType === 'mcq_multi') {
                      return i === idx ? { ...o, isCorrect: e.target.checked } : o;
                    }
                    return { ...o, isCorrect: i === idx };
                  });
                  setForm({ ...form, options: next });
                }}
              />
              <input
                className="input-field text-xs flex-1"
                required
                readOnly={form.questionType === 'true_false'}
                placeholder={`Option ${idx + 1}`}
                value={opt.optionText}
                onChange={(e) => {
                  const next = [...form.options];
                  next[idx] = { ...next[idx], optionText: e.target.value };
                  setForm({ ...form, options: next });
                }}
              />
              {form.questionType !== 'true_false' && form.options.length > 2 && (
                <button
                  type="button"
                  className="p-1 text-slate-400 hover:text-rose-600"
                  onClick={() => setForm({ ...form, options: form.options.filter((_, i) => i !== idx) })}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {form.questionType === 'matching' && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold">Matching Pairs (Prompt ↔ Correct Match)</span>
            <button
              type="button"
              className="text-xs font-semibold text-brand hover:underline inline-flex items-center gap-1"
              onClick={() =>
                setForm({
                  ...form,
                  options: [...(form.options || []), { optionText: '', matchTarget: '', isCorrect: true }]
                })
              }
            >
              <Plus className="w-3 h-3" /> Add Pair
            </button>
          </div>
          {(form.options || []).map((opt, idx) => (
            <div key={idx} className="grid grid-cols-1 sm:grid-cols-11 gap-2 items-center">
              <input
                className="input-field text-xs sm:col-span-5"
                required
                placeholder={`Left item ${idx + 1}`}
                value={opt.optionText}
                onChange={(e) => {
                  const next = [...form.options];
                  next[idx] = { ...next[idx], optionText: e.target.value };
                  setForm({ ...form, options: next });
                }}
              />
              <span className="text-center text-xs text-slate-400 hidden sm:block">↔</span>
              <input
                className="input-field text-xs sm:col-span-4"
                required
                placeholder={`Match target ${idx + 1}`}
                value={opt.matchTarget}
                onChange={(e) => {
                  const next = [...form.options];
                  next[idx] = { ...next[idx], matchTarget: e.target.value };
                  setForm({ ...form, options: next });
                }}
              />
              {form.options.length > 2 && (
                <button
                  type="button"
                  className="p-1 text-slate-400 hover:text-rose-600 justify-self-end"
                  onClick={() => setForm({ ...form, options: form.options.filter((_, i) => i !== idx) })}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {form.questionType === 'short_answer' && (
        <div>
          <label className="block text-xs font-semibold mb-1">
            Accepted Keywords / Answers (Comma-separated; leave empty for manual grading)
          </label>
          <input
            className="input-field text-xs"
            placeholder="e.g. least privilege, zero trust"
            value={Array.isArray(form.correctAnswer) ? form.correctAnswer.join(', ') : (form.correctAnswer || '')}
            onChange={(e) => setForm({ ...form, correctAnswer: e.target.value })}
          />
        </div>
      )}

      <div>
        <label className="block text-xs font-semibold mb-1">Explanation / Grading Guide (Shown after grading)</label>
        <input
          className="input-field text-xs"
          placeholder="Optional explanation for learners..."
          value={form.explanation}
          onChange={(e) => setForm({ ...form, explanation: e.target.value })}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        {showBankToggle ? (
          <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(form.isBankItem)}
              onChange={(e) => setForm({ ...form, isBankItem: e.target.checked })}
            />
            Also save in Question Bank
          </label>
        ) : (
          <span className="text-[11px] text-slate-500">Saved directly to reusable Question Bank</span>
        )}
        <div className="flex items-center gap-2">
          {onCancel && (
            <button type="button" className="btn-secondary text-xs" onClick={onCancel}>Cancel</button>
          )}
          <button type="submit" disabled={isPending} className="btn-primary text-xs">
            {isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {isPending ? 'Saving...' : submitLabel}
          </button>
        </div>
      </div>
    </form>
  );
}
