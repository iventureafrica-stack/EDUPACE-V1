import React, { useState } from 'react';
import { Send, ShieldCheck, Sparkles, Trash2 } from 'lucide-react';
import { FieldLabel, InlineAlert, SectionHeader, inputClassName, inputStyle } from '../UiPrimitives';
import { apiRequest } from '../../lib/api';
import type { StudentSubjectAllocation } from './types';

interface TutorMessage {
  role: 'user' | 'assistant';
  text: string;
}

interface StudentTutorTabProps {
  subjects: StudentSubjectAllocation[];
  aiTutorEnabled: boolean;
}

export const StudentTutorTab: React.FC<StudentTutorTabProps> = ({ subjects, aiTutorEnabled }) => {
  const [subjectName, setSubjectName] = useState(subjects[0]?.subjectName || 'General Studies');
  const [topic, setTopic] = useState('');
  const [assessmentMode, setAssessmentMode] = useState(false);
  const [question, setQuestion] = useState('');
  const [history, setHistory] = useState<TutorMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = question.trim();
    if (!trimmed || loading) return;
    setError(null);
    const nextUserMsg: TutorMessage = { role: 'user', text: trimmed };
    const priorHistory = history.slice(-6);
    setHistory((prev) => [...prev, nextUserMsg]);
    setQuestion('');
    setLoading(true);
    try {
      const res = await apiRequest<{ reply: string; model: string }>('/api/student/tutor', {
        method: 'POST',
        body: JSON.stringify({
          subjectName,
          topic: topic.trim() || undefined,
          question: trimmed,
          assessmentMode,
          history: priorHistory,
        }),
      });
      setHistory((prev) => [...prev, { role: 'assistant', text: res.reply }]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach the guided AI tutor.');
    } finally {
      setLoading(false);
    }
  };

  if (!aiTutorEnabled) {
    return (
      <div className="space-y-6">
        <SectionHeader
          title="Guided AI tutor"
          subtitle="Currently paused by your institution’s academic policy."
        />
        <InlineAlert
          type="info"
          message="Your institution has turned off the guided AI tutor. Please message your assigned teacher or supervisor for direct help."
        />
      </div>
    );
  }

  return (
    <div className="space-y-6 min-w-0">
      <SectionHeader
        title="Guided AI tutor"
        subtitle="Step-by-step explanations, progressive hints, and original practice examples. Never assigns grades, verifies mastery, or replaces your supervisor."
      />

      <div
        className="p-4 sm:p-5 rounded-2xl grid grid-cols-1 md:grid-cols-3 gap-4 items-end"
        style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}
      >
        <div>
          <FieldLabel>Subject context</FieldLabel>
          <select
            className={inputClassName}
            style={inputStyle}
            value={subjectName}
            onChange={(e) => setSubjectName(e.target.value)}
          >
            <option value="General Studies">General Studies</option>
            {subjects.map((s) => (
              <option key={s.subjectId} value={s.subjectName}>
                {s.subjectName}
              </option>
            ))}
          </select>
        </div>
        <div>
          <FieldLabel>Topic or concept (optional)</FieldLabel>
          <input
            className={inputClassName}
            style={inputStyle}
            placeholder="e.g. Equivalent fractions"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
          />
        </div>
        <label
          className="flex items-start gap-2.5 p-3 rounded-xl border text-xs cursor-pointer"
          style={{
            borderColor: assessmentMode ? 'var(--brand-primary)' : 'var(--brand-border)',
            backgroundColor: assessmentMode ? 'var(--brand-primary-soft)' : 'var(--brand-surface-alt)',
          }}
        >
          <input
            type="checkbox"
            checked={assessmentMode}
            onChange={(e) => setAssessmentMode(e.target.checked)}
            className="mt-0.5 accent-[var(--brand-primary)]"
          />
          <span className="min-w-0">
            <span className="font-bold flex items-center gap-1" style={{ color: 'var(--brand-text)' }}>
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--brand-primary)' }} />
              Protected assessment mode
            </span>
            <span className="block mt-0.5" style={{ color: 'var(--brand-text-muted)' }}>
              Concept hints only — blocks direct answers.
            </span>
          </span>
        </label>
      </div>

      {error && <InlineAlert type="error" message={error} onDismiss={() => setError(null)} />}

      <div
        className="rounded-2xl flex flex-col min-h-[380px] overflow-hidden"
        style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}
      >
        <div className="px-5 py-3 border-b flex items-center justify-between gap-2" style={{ borderColor: 'var(--brand-border)' }}>
          <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: 'var(--brand-text)' }}>
            <Sparkles className="w-4 h-4" style={{ color: 'var(--brand-primary)' }} />
            Learning conversation
          </div>
          {history.length > 0 && (
            <button
              type="button"
              onClick={() => setHistory([])}
              className="inline-flex items-center gap-1 text-xs cursor-pointer hover:underline"
              style={{ color: 'var(--brand-text-muted)' }}
            >
              <Trash2 className="w-3.5 h-3.5" /> Clear chat
            </button>
          )}
        </div>

        <div className="flex-1 p-5 space-y-4 overflow-y-auto max-h-[420px]">
          {history.length === 0 ? (
            <div className="text-sm space-y-3" style={{ color: 'var(--brand-text-muted)' }}>
              <p>
                Ask a question about any concept you are studying. Try asking for a progressive hint, a step-by-step math walkthrough, or an original practice example.
              </p>
              <div className="flex flex-wrap gap-2">
                {[
                  'Give me a step-by-step hint for solving 3x + 5 = 20',
                  'Explain the water cycle with an original example',
                  'Quiz me with one short vocabulary practice prompt',
                ].map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => setQuestion(prompt)}
                    className="px-3 py-2 rounded-lg text-xs border text-left cursor-pointer"
                    style={{
                      borderColor: 'var(--brand-border)',
                      backgroundColor: 'var(--brand-surface-alt)',
                      color: 'var(--brand-text)',
                    }}
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            history.map((msg, idx) => (
              <div
                key={idx}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className="max-w-[88%] sm:max-w-[78%] px-4 py-3 rounded-2xl text-sm whitespace-pre-wrap break-words leading-relaxed"
                  style={
                    msg.role === 'user'
                      ? { backgroundColor: 'var(--brand-primary)', color: '#FFFFFF' }
                      : {
                          backgroundColor: 'var(--brand-surface-alt)',
                          border: '1px solid var(--brand-border)',
                          color: 'var(--brand-text)',
                        }
                  }
                >
                  {msg.text}
                </div>
              </div>
            ))
          )}
          {loading && (
            <div className="text-xs italic" style={{ color: 'var(--brand-text-muted)' }}>
              Thinking through a guided explanation…
            </div>
          )}
        </div>

        <form
          onSubmit={handleAsk}
          className="p-4 border-t flex flex-col sm:flex-row gap-2.5"
          style={{ borderColor: 'var(--brand-border)' }}
        >
          <input
            className={inputClassName}
            style={inputStyle}
            placeholder={
              assessmentMode
                ? 'Ask for a concept hint (direct answers disabled in assessment mode)…'
                : 'Type your study question…'
            }
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            disabled={loading}
          />
          <button
            type="submit"
            disabled={loading || !question.trim()}
            className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-lg text-sm font-semibold text-white cursor-pointer shrink-0 disabled:opacity-50"
            style={{ backgroundColor: 'var(--brand-primary)' }}
          >
            <Send className="w-4 h-4" />
            Ask tutor
          </button>
        </form>
      </div>
    </div>
  );
};
