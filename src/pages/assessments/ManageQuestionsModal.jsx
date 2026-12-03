import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BookMarked, Loader2, Pencil, Trash2 } from 'lucide-react';
import { api } from '../../api/client.js';
import { useAppStore } from '../../stores/useAppStore.js';
import { Modal } from '../../components/ui/Primitives.jsx';
import { QuestionEditorForm } from './QuestionEditorForm.jsx';

export function ManageQuestionsModal({ assessmentId, assessmentTitle, onClose }) {
  const qc = useQueryClient();
  const addToast = useAppStore((s) => s.addToast);
  const [editingQuestion, setEditingQuestion] = useState(null);
  const [showBankPicker, setShowBankPicker] = useState(false);
  const [selectedBankIds, setSelectedBankIds] = useState([]);

  const detailQ = useQuery({
    queryKey: ['assessment-detail', assessmentId],
    queryFn: () => api.get(`/assessments/${assessmentId}`),
    enabled: Boolean(assessmentId),
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true
  });

  const bankQ = useQuery({
    queryKey: ['question-bank'],
    queryFn: () => api.get('/assessments/question-bank'),
    enabled: Boolean(assessmentId && showBankPicker),
    staleTime: 0,
    refetchOnMount: 'always'
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['assessment-detail', assessmentId] });
    qc.refetchQueries({ queryKey: ['assessment-detail', assessmentId] });
    qc.invalidateQueries({ queryKey: ['assessments'] });
    qc.refetchQueries({ queryKey: ['assessments'] });
    qc.invalidateQueries({ queryKey: ['question-bank'] });
  };

  const addQMut = useMutation({
    mutationFn: (payload) => api.post(`/assessments/${assessmentId}/questions`, payload),
    onSuccess: () => {
      invalidate();
      addToast({ title: 'Question added', type: 'success' });
    },
    onError: (err) => addToast({ title: 'Failed to add question', message: err.message, type: 'error' })
  });

  const updateQMut = useMutation({
    mutationFn: ({ questionId, payload }) => api.patch(`/assessments/${assessmentId}/questions/${questionId}`, payload),
    onSuccess: () => {
      invalidate();
      setEditingQuestion(null);
      addToast({ title: 'Question updated', type: 'success' });
    },
    onError: (err) => addToast({ title: 'Update failed', message: err.message, type: 'error' })
  });

  const deleteQMut = useMutation({
    mutationFn: (questionId) => api.delete(`/assessments/${assessmentId}/questions/${questionId}`),
    onSuccess: () => {
      invalidate();
      addToast({ title: 'Question removed', type: 'info' });
    },
    onError: (err) => addToast({ title: 'Delete failed', message: err.message, type: 'error' })
  });

  const importBankMut = useMutation({
    mutationFn: (questionIds) => api.post(`/assessments/${assessmentId}/import-bank`, { questionIds }),
    onSuccess: (res) => {
      invalidate();
      setSelectedBankIds([]);
      setShowBankPicker(false);
      addToast({ title: 'Questions imported', message: `Added ${res.count || 0} question(s) from Question Bank.`, type: 'success' });
    },
    onError: (err) => addToast({ title: 'Import failed', message: err.message, type: 'error' })
  });

  const questions = detailQ.data?.data?.questions || [];

  const formatForEdit = (q) => ({
    questionType: q.question_type,
    prompt: q.prompt || '',
    explanation: q.explanation || '',
    points: q.points ?? 1,
    correctAnswer: Array.isArray(q.correct_answer) ? q.correct_answer.join(', ') : (q.correct_answer || ''),
    isBankItem: Boolean(q.is_bank_item),
    options: (q.options || []).map((o) => ({
      optionText: o.option_text || '',
      matchTarget: o.match_target || '',
      isCorrect: Boolean(o.is_correct)
    }))
  });

  return (
    <Modal
      open={Boolean(assessmentId)}
      onClose={() => {
        setEditingQuestion(null);
        setShowBankPicker(false);
        onClose();
      }}
      title={`Questions — ${assessmentTitle || ''}`}
      maxWidth="max-w-3xl"
    >
      <div className="space-y-4 max-h-[75vh] overflow-y-auto pr-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-slate-500">{questions.length} question(s) currently in this assessment.</p>
          <button
            type="button"
            className="btn-secondary text-xs"
            onClick={() => setShowBankPicker((v) => !v)}
          >
            <BookMarked className="w-3.5 h-3.5" />
            {showBankPicker ? 'Hide Question Bank' : 'Import from Question Bank'}
          </button>
        </div>

        {showBankPicker && (
          <div className="p-3.5 rounded-xl border border-indigo-200 dark:border-indigo-900 bg-indigo-50/40 dark:bg-indigo-950/20 space-y-2.5">
            <p className="text-xs font-bold">Select Bank Questions to Import</p>
            <div className="max-h-44 overflow-y-auto space-y-1.5">
              {(bankQ.data?.data || []).length === 0 ? (
                <p className="text-xs text-slate-500">No questions in your Question Bank yet.</p>
              ) : (
                (bankQ.data?.data || []).map((bq) => {
                  const checked = selectedBankIds.includes(bq.id);
                  return (
                    <label key={bq.id} className="flex items-start gap-2 text-xs p-2 rounded-lg bg-white/80 dark:bg-slate-900/50 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          if (e.target.checked) setSelectedBankIds([...selectedBankIds, bq.id]);
                          else setSelectedBankIds(selectedBankIds.filter((x) => x !== bq.id));
                        }}
                      />
                      <span className="flex-1">
                        <span className="font-semibold">{bq.prompt}</span>{' '}
                        <span className="text-slate-400">({bq.question_type} · {bq.points} pts)</span>
                      </span>
                    </label>
                  );
                })
              )}
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                disabled={selectedBankIds.length === 0 || importBankMut.isPending}
                className="btn-primary text-xs"
                onClick={() => importBankMut.mutate(selectedBankIds)}
              >
                {importBankMut.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {importBankMut.isPending ? 'Importing...' : `Import Selected (${selectedBankIds.length})`}
              </button>
            </div>
          </div>
        )}

        {questions.length > 0 && (
          <div className="space-y-2">
            {questions.map((q, idx) => (
              <div key={q.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/60 flex items-start justify-between gap-3 text-xs">
                <div className="min-w-0 space-y-1">
                  <p className="font-semibold">
                    {idx + 1}. {q.prompt}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Type: <span className="uppercase">{q.question_type.replace('_', ' ')}</span> · {q.points} pts
                    {q.is_bank_item && ' · In Bank'}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    className="p-1.5 rounded-lg text-slate-400 hover:text-brand hover:bg-brand-soft"
                    onClick={() => setEditingQuestion(q)}
                    title="Edit question"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={deleteQMut.isPending}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                    onClick={() => deleteQMut.mutate(q.id)}
                    title="Delete question"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-700">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            {editingQuestion ? 'Edit Question' : 'Add New Question'}
          </h4>
          <QuestionEditorForm
            key={editingQuestion?.id || 'new'}
            initialValue={editingQuestion ? formatForEdit(editingQuestion) : null}
            showBankToggle
            isPending={editingQuestion ? updateQMut.isPending : addQMut.isPending}
            submitLabel={editingQuestion ? 'Update Question' : 'Add Question'}
            onCancel={editingQuestion ? () => setEditingQuestion(null) : undefined}
            onSubmit={(payload, resetForm) => {
              if (editingQuestion) {
                updateQMut.mutate({ questionId: editingQuestion.id, payload });
              } else {
                addQMut.mutate(payload, { onSuccess: () => resetForm() });
              }
            }}
          />
        </div>
      </div>
    </Modal>
  );
}
