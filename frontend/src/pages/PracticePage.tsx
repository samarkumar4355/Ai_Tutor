import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  FlaskConical,
  Play,
  RotateCcw,
  Trash2,
  Trophy,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import type { DifficultyLevel, Quiz, QuizSubmitResult, StudyDocument } from '@/types';

interface PracticePageProps {
  workspaceId: string;
  documents: StudyDocument[];
  hasApiKey: boolean;
}

export function PracticePage({ workspaceId, documents, hasApiKey }: PracticePageProps) {
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [topic, setTopic] = useState('');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('intermediate');
  const [questionCount, setQuestionCount] = useState(5);
  const [generating, setGenerating] = useState(false);

  const [activeQuiz, setActiveQuiz] = useState<Quiz | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [result, setResult] = useState<QuizSubmitResult | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadQuizzes = async () => {
    try {
      const list = await api.listQuizzes(workspaceId);
      setQuizzes(list);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load quizzes');
    }
  };

  useEffect(() => {
    loadQuizzes();
  }, [workspaceId]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasApiKey) {
      toast.error('Configure your Gemini API key in Settings first.');
      return;
    }
    setGenerating(true);
    try {
      const quiz = await api.generateQuiz({
        workspace_id: workspaceId,
        topic: topic.trim(),
        document_ids: [],
        difficulty,
        question_count: questionCount,
      });
      setQuizzes((prev) => [quiz, ...prev]);
      setActiveQuiz(quiz);
      setAnswers({});
      setResult(null);
      toast.success('Practice quiz generated!');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to generate quiz');
    } finally {
      setGenerating(false);
    }
  };

  const handleSubmitQuiz = async () => {
    if (!activeQuiz) return;
    setSubmitting(true);
    try {
      const res = await api.submitQuiz(activeQuiz.id, answers);
      setResult(res);
      await loadQuizzes();
      toast.success(`Score: ${res.score}% (${res.correct}/${res.total})`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to grade quiz');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteQuiz = async (quizId: string) => {
    try {
      await api.deleteQuiz(quizId);
      setQuizzes((prev) => prev.filter((q) => q.id !== quizId));
      if (activeQuiz?.id === quizId) {
        setActiveQuiz(null);
        setResult(null);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete quiz');
    }
  };

  if (activeQuiz) {
    const resultMap = new Map(result?.results.map((r) => [r.id, r]) ?? []);
    const answeredCount = Object.keys(answers).length;

    return (
      <div className="flex flex-col h-full overflow-hidden">
        <header
          className="px-6 py-4 border-b flex items-center justify-between flex-shrink-0"
          style={{ borderColor: 'var(--border)' }}
        >
          <div>
            <h1 className="font-display text-base font-semibold" style={{ color: 'var(--text)' }}>
              {activeQuiz.title}
            </h1>
            <p className="text-xs capitalize" style={{ color: 'var(--muted)' }}>
              {activeQuiz.difficulty} • {activeQuiz.questions.length} questions
            </p>
          </div>
          <div className="flex items-center gap-2">
            {result && (
              <button
                onClick={() => {
                  setAnswers({});
                  setResult(null);
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border"
                style={{ background: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--text)' }}
              >
                <RotateCcw size={13} />
                Retake
              </button>
            )}
            <button
              onClick={() => {
                setActiveQuiz(null);
                setResult(null);
              }}
              className="px-3 py-1.5 rounded-xl text-xs font-medium border"
              style={{ background: 'var(--elevated)', borderColor: 'var(--border)', color: 'var(--muted)' }}
            >
              Back to Lab
            </button>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto p-6">
          <div className="max-w-2xl mx-auto space-y-5">
            {result && (
              <div
                className="rounded-2xl p-5 border flex items-center justify-between"
                style={{
                  background: 'rgba(199,245,138,0.08)',
                  borderColor: 'rgba(199,245,138,0.35)',
                }}
              >
                <div className="flex items-center gap-3">
                  <Trophy size={24} style={{ color: 'var(--accent)' }} />
                  <div>
                    <div className="font-display text-lg font-semibold" style={{ color: 'var(--text)' }}>
                      You scored {result.score}%
                    </div>
                    <div className="text-xs" style={{ color: 'var(--muted)' }}>
                      {result.correct} out of {result.total} correct
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeQuiz.questions.map((q, idx) => {
              const qResult = resultMap.get(q.id);
              const selected = answers[q.id];

              return (
                <div
                  key={q.id}
                  className="rounded-2xl p-5 border space-y-3"
                  style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-sm font-medium leading-relaxed" style={{ color: 'var(--text)' }}>
                      <span className="font-mono text-xs mr-2" style={{ color: 'var(--accent)' }}>
                        Q{idx + 1}.
                      </span>
                      {q.question}
                    </div>
                  </div>

                  <div className="space-y-2">
                    {q.options.map((opt) => {
                      const isPicked = selected === opt;
                      const isCorrectOpt = qResult && qResult.correct_answer === opt;
                      const isWrongPicked = qResult && isPicked && !qResult.is_correct;

                      let borderColor = 'var(--border)';
                      let bg = 'var(--elevated)';
                      if (qResult) {
                        if (isCorrectOpt) {
                          borderColor = 'var(--success)';
                          bg = 'rgba(126,201,154,0.14)';
                        } else if (isWrongPicked) {
                          borderColor = 'var(--error)';
                          bg = 'rgba(228,119,119,0.14)';
                        }
                      } else if (isPicked) {
                        borderColor = 'var(--accent)';
                        bg = 'rgba(199,245,138,0.12)';
                      }

                      return (
                        <button
                          key={opt}
                          disabled={Boolean(result)}
                          onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: opt }))}
                          className="w-full text-left px-3.5 py-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 transition-colors"
                          style={{ background: bg, borderColor, color: 'var(--text)' }}
                        >
                          <span>{opt}</span>
                          {qResult && isCorrectOpt && <CheckCircle2 size={14} style={{ color: 'var(--success)' }} />}
                          {qResult && isWrongPicked && <XCircle size={14} style={{ color: 'var(--error)' }} />}
                        </button>
                      );
                    })}
                  </div>

                  {qResult && (
                    <div
                      className="rounded-xl p-3 text-xs leading-relaxed"
                      style={{ background: 'var(--elevated)', color: 'var(--muted)' }}
                    >
                      <span className="font-semibold" style={{ color: 'var(--teal)' }}>
                        Explanation:{' '}
                      </span>
                      {qResult.explanation}
                    </div>
                  )}
                </div>
              );
            })}

            {!result && (
              <div className="flex justify-end pt-2">
                <button
                  onClick={handleSubmitQuiz}
                  disabled={submitting || answeredCount === 0}
                  className="px-6 py-2.5 rounded-xl text-xs font-semibold disabled:opacity-40"
                  style={{ background: 'var(--accent)', color: '#101311' }}
                >
                  {submitting
                    ? 'Grading...'
                    : `Submit Quiz (${answeredCount}/${activeQuiz.questions.length})`}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <header className="px-6 py-4 border-b flex-shrink-0" style={{ borderColor: 'var(--border)' }}>
        <h1 className="font-display text-lg font-semibold" style={{ color: 'var(--text)' }}>
          Practice Lab
        </h1>
        <p className="text-xs mt-0.5" style={{ color: 'var(--muted)' }}>
          Generate interactive multiple-choice quizzes from your uploaded materials or any study topic
        </p>
      </header>

      <div className="flex-1 overflow-y-auto p-6 space-y-6">
        <form
          onSubmit={handleGenerate}
          className="rounded-2xl border p-5 space-y-4 max-w-2xl"
          style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <div className="flex items-center gap-2">
            <FlaskConical size={16} style={{ color: 'var(--accent)' }} />
            <h2 className="font-display text-sm font-semibold" style={{ color: 'var(--text)' }}>
              Create Practice Quiz
            </h2>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1" style={{ color: 'var(--muted)' }}>
              Topic Focus {documents.length > 0 ? '(optional — defaults to workspace documents)' : '(required when no docs uploaded)'}
            </label>
            <input
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="e.g. Recursion & Dynamic Programming, Cell Respiration..."
              className="w-full px-3 py-2 rounded-xl border text-sm outline-none"
              style={{ background: 'var(--elevated)', borderColor: 'var(--border)', color: 'var(--text)' }}
            />
          </div>

          <div className="flex flex-wrap items-center gap-6">
            <div>
              <span className="block text-xs font-medium mb-1.5" style={{ color: 'var(--muted)' }}>
                Difficulty
              </span>
              <div className="flex gap-1.5">
                {(['beginner', 'intermediate', 'advanced'] as DifficultyLevel[]).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDifficulty(d)}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium capitalize border"
                    style={{
                      background: difficulty === d ? 'var(--accent)' : 'var(--elevated)',
                      color: difficulty === d ? '#101311' : 'var(--muted)',
                      borderColor: difficulty === d ? 'transparent' : 'var(--border)',
                    }}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-xs font-medium mb-1.5" style={{ color: 'var(--muted)' }}>
                Questions
              </span>
              <div className="flex gap-1.5">
                {[3, 5, 10].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setQuestionCount(n)}
                    className="px-3 py-1.5 rounded-lg text-xs font-mono font-medium border"
                    style={{
                      background: questionCount === n ? 'var(--teal)' : 'var(--elevated)',
                      color: questionCount === n ? '#101311' : 'var(--muted)',
                      borderColor: questionCount === n ? 'transparent' : 'var(--border)',
                    }}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={generating}
            className="px-5 py-2.5 rounded-xl text-xs font-semibold transition-opacity hover:opacity-90 disabled:opacity-50"
            style={{ background: 'var(--accent)', color: '#101311' }}
          >
            {generating ? 'Generating Quiz with Gemini...' : 'Generate Quiz'}
          </button>
        </form>

        {/* Saved Quizzes */}
        <div className="max-w-2xl">
          <h2 className="text-xs font-semibold uppercase tracking-wider mb-3" style={{ color: 'var(--muted)' }}>
            Saved Practice Quizzes ({quizzes.length})
          </h2>
          {quizzes.length === 0 ? (
            <p className="text-xs" style={{ color: 'var(--muted)' }}>
              No quizzes generated yet.
            </p>
          ) : (
            <div className="space-y-2.5">
              {quizzes.map((q) => (
                <div
                  key={q.id}
                  className="rounded-xl p-4 border flex items-center justify-between gap-3"
                  style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium truncate" style={{ color: 'var(--text)' }}>
                      {q.title}
                    </div>
                    <div className="text-[11px] capitalize mt-0.5" style={{ color: 'var(--muted)' }}>
                      {q.difficulty} • {q.questions.length} questions
                      {q.last_score !== null && q.last_score !== undefined
                        ? ` • Best/Last Score: ${q.last_score}%`
                        : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <button
                      onClick={() => {
                        setActiveQuiz(q);
                        setAnswers({});
                        setResult(null);
                      }}
                      className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold"
                      style={{ background: 'var(--elevated)', color: 'var(--accent)' }}
                    >
                      <Play size={12} />
                      Start
                    </button>
                    <button
                      onClick={() => handleDeleteQuiz(q.id)}
                      className="p-1.5 rounded-lg"
                      style={{ background: 'var(--elevated)', color: 'var(--error)' }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
