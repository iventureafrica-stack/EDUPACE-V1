import React, { useState } from 'react';
import { CheckCircle2, Plus, Send } from 'lucide-react';
import {
  EmptyState,
  FieldLabel,
  ModalDialog,
  SectionHeader,
  inputClassName,
  inputStyle,
} from '../UiPrimitives';
import { apiRequest } from '../../lib/api';
import { formatDate } from '../../lib/format';
import type { StudentPaceGoalItem, StudentSubjectAllocation } from './types';

interface StudentPaceGoalsTabProps {
  goals: StudentPaceGoalItem[];
  subjects: StudentSubjectAllocation[];
  onRefresh: () => Promise<void>;
  onFeedback: (fb: { type: 'success' | 'error'; text: string }) => void;
}

const STATUS_LABELS: Record<string, string> = {
  in_progress: 'In progress',
  awaiting_review: 'Awaiting supervisor review',
  verified: 'Verified by supervisor',
  retake_required: 'Review & retake requested',
};

export const StudentPaceGoalsTab: React.FC<StudentPaceGoalsTabProps> = ({
  goals,
  subjects,
  onRefresh,
  onFeedback,
}) => {
  const [createOpen, setCreateOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<StudentPaceGoalItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    subjectId: subjects[0]?.subjectId || '',
    paceIdentifier: '',
    currentPageOrActivity: '',
    dailyTarget: '',
    startDate: new Date().toISOString().slice(0, 10),
    expectedCompletionDate: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
    workMode: 'independent' as 'assisted' | 'independent',
    studentNote: '',
    scriptureReflection: '',
  });
  const [editForm, setEditForm] = useState({
    currentPageOrActivity: '',
    workMode: 'independent' as 'assisted' | 'independent',
    studentNote: '',
    scriptureReflection: '',
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.subjectId || !form.paceIdentifier.trim() || !form.dailyTarget.trim()) {
      onFeedback({ type: 'error', text: 'Subject, PACE identifier, and daily target are required.' });
      return;
    }
    setSaving(true);
    try {
      await apiRequest('/api/pace-goals', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      setCreateOpen(false);
      setForm({
        subjectId: subjects[0]?.subjectId || '',
        paceIdentifier: '',
        currentPageOrActivity: '',
        dailyTarget: '',
        startDate: new Date().toISOString().slice(0, 10),
        expectedCompletionDate: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
        workMode: 'independent',
        studentNote: '',
        scriptureReflection: '',
      });
      onFeedback({ type: 'success', text: 'Digital PACE goal card created.' });
      await onRefresh();
    } catch (err) {
      onFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Unable to create goal card.' });
    } finally {
      setSaving(false);
    }
  };

  const openEdit = (g: StudentPaceGoalItem) => {
    setEditingGoal(g);
    setEditForm({
      currentPageOrActivity: g.currentPageOrActivity,
      workMode: g.workMode,
      studentNote: g.studentNote || '',
      scriptureReflection: g.scriptureReflection || '',
    });
  };

  const handleUpdate = async (requestReview: boolean) => {
    if (!editingGoal) return;
    setSaving(true);
    try {
      await apiRequest(`/api/pace-goals/${encodeURIComponent(editingGoal.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          ...editForm,
          requestReview,
        }),
      });
      setEditingGoal(null);
      onFeedback({
        type: 'success',
        text: requestReview
          ? 'Goal card updated and submitted for supervisor review.'
          : 'Goal card progress saved.',
      });
      await onRefresh();
    } catch (err) {
      onFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Unable to update goal card.' });
    } finally {
      setSaving(false);
    }
  };

  const handleQuickRequestReview = async (goal: StudentPaceGoalItem) => {
    try {
      await apiRequest(`/api/pace-goals/${encodeURIComponent(goal.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ requestReview: true }),
      });
      onFeedback({
        type: 'success',
        text: `Sent ${goal.paceIdentifier} to your supervisor for mastery verification.`,
      });
      await onRefresh();
    } catch (err) {
      onFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Request failed.' });
    }
  };

  return (
    <div className="space-y-6 min-w-0">
      <SectionHeader
        title="Digital PACE goal cards"
        subtitle="Track daily targets, note whether work was assisted or independent, and request supervisor review. Mastery verification and progression always require authorized supervisor approval."
        action={
          <button
            type="button"
            onClick={() => {
              setForm((prev) => ({ ...prev, subjectId: prev.subjectId || subjects[0]?.subjectId || '' }));
              setCreateOpen(true);
            }}
            disabled={subjects.length === 0}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
            style={{ backgroundColor: 'var(--brand-primary)' }}
          >
            <Plus className="w-4 h-4" />
            New goal card
          </button>
        }
      />

      {goals.length === 0 ? (
        <EmptyState
          title="No PACE goal cards yet"
          description="Set a daily learning target for one of your subjects to start structured goal tracking."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {goals.map((g) => (
            <article
              key={g.id}
              className="p-5 rounded-2xl flex flex-col justify-between gap-4 min-w-0"
              style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}
            >
              <div className="space-y-2.5 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold" style={{ color: 'var(--brand-primary)' }}>
                    {g.subjectName} · {g.paceIdentifier}
                  </span>
                  <span className="font-semibold" style={{ color: g.completionStatus === 'verified' ? '#166534' : 'var(--brand-text-muted)' }}>
                    {STATUS_LABELS[g.completionStatus] || g.completionStatus}
                  </span>
                </div>
                <h3 className="text-sm font-bold break-words" style={{ color: 'var(--brand-text)' }}>
                  Daily target: {g.dailyTarget}
                </h3>
                <div className="grid grid-cols-2 gap-2 text-xs" style={{ color: 'var(--brand-text-muted)' }}>
                  <div>
                    <span className="block text-[11px]">Current position</span>
                    <span className="font-semibold break-words" style={{ color: 'var(--brand-text)' }}>
                      {g.currentPageOrActivity}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[11px]">Work mode</span>
                    <span className="font-semibold capitalize" style={{ color: 'var(--brand-text)' }}>
                      {g.workMode} work
                    </span>
                  </div>
                  <div>
                    <span className="block text-[11px]">Start date</span>
                    <span className="tabular-nums font-medium">{formatDate(g.startDate)}</span>
                  </div>
                  <div>
                    <span className="block text-[11px]">Target completion</span>
                    <span className="tabular-nums font-medium">{formatDate(g.expectedCompletionDate)}</span>
                  </div>
                </div>
                {g.studentNote && (
                  <p className="text-xs break-words p-3 rounded-lg" style={{ backgroundColor: 'var(--brand-surface-alt)', color: 'var(--brand-text)' }}>
                    <span className="font-semibold">Student note:</span> {g.studentNote}
                  </p>
                )}
                {g.scriptureReflection && (
                  <p className="text-xs break-words p-3 rounded-lg" style={{ backgroundColor: 'var(--brand-primary-soft)', color: 'var(--brand-primary-deep)' }}>
                    <span className="font-semibold">Personal reflection (optional, unscored & unranked):</span>{' '}
                    {g.scriptureReflection}
                  </p>
                )}
                {g.supervisorFeedback && (
                  <p className="text-xs break-words p-3 rounded-lg border" style={{ borderColor: 'var(--brand-border)', color: 'var(--brand-text)' }}>
                    <span className="font-semibold">Supervisor feedback:</span> {g.supervisorFeedback}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t" style={{ borderColor: 'var(--brand-border)' }}>
                {g.completionStatus === 'verified' ? (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
                    <CheckCircle2 className="w-4 h-4" />
                    Verified {g.verifiedAt ? formatDate(g.verifiedAt) : ''}
                  </span>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => openEdit(g)}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer"
                      style={{ borderColor: 'var(--brand-border)', color: 'var(--brand-text)' }}
                    >
                      Update progress
                    </button>
                    {g.completionStatus !== 'awaiting_review' && (
                      <button
                        type="button"
                        onClick={() => void handleQuickRequestReview(g)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white cursor-pointer"
                        style={{ backgroundColor: 'var(--brand-primary)' }}
                      >
                        <Send className="w-3.5 h-3.5" />
                        Request supervisor review
                      </button>
                    )}
                  </>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Create Goal Card Modal */}
      <ModalDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create digital PACE goal card"
        subtitle="Students may track targets and request review; supervisors verify mastery and next steps."
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel required>Subject</FieldLabel>
              <select
                required
                className={inputClassName}
                style={inputStyle}
                value={form.subjectId}
                onChange={(e) => setForm({ ...form, subjectId: e.target.value })}
              >
                {subjects.map((s) => (
                  <option key={s.subjectId} value={s.subjectId}>
                    {s.subjectName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <FieldLabel required>PACE / unit identifier</FieldLabel>
              <input
                required
                className={inputClassName}
                style={inputStyle}
                placeholder="e.g. Math Unit 4 / Self-paced module"
                value={form.paceIdentifier}
                onChange={(e) => setForm({ ...form, paceIdentifier: e.target.value })}
              />
            </div>
          </div>
          <div>
            <FieldLabel required>Daily target</FieldLabel>
            <input
              required
              className={inputClassName}
              style={inputStyle}
              placeholder="e.g. Complete 4 pages and check exercises"
              value={form.dailyTarget}
              onChange={(e) => setForm({ ...form, dailyTarget: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel>Current page or activity</FieldLabel>
              <input
                className={inputClassName}
                style={inputStyle}
                placeholder="e.g. Page 6"
                value={form.currentPageOrActivity}
                onChange={(e) => setForm({ ...form, currentPageOrActivity: e.target.value })}
              />
            </div>
            <div>
              <FieldLabel>Work mode</FieldLabel>
              <select
                className={inputClassName}
                style={inputStyle}
                value={form.workMode}
                onChange={(e) => setForm({ ...form, workMode: e.target.value as 'assisted' | 'independent' })}
              >
                <option value="independent">Independent work</option>
                <option value="assisted">Assisted with supervisor</option>
              </select>
            </div>
            <div>
              <FieldLabel>Start date</FieldLabel>
              <input
                type="date"
                className={inputClassName}
                style={inputStyle}
                value={form.startDate}
                onChange={(e) => setForm({ ...form, startDate: e.target.value })}
              />
            </div>
            <div>
              <FieldLabel>Expected completion</FieldLabel>
              <input
                type="date"
                className={inputClassName}
                style={inputStyle}
                value={form.expectedCompletionDate}
                onChange={(e) => setForm({ ...form, expectedCompletionDate: e.target.value })}
              />
            </div>
          </div>
          <div>
            <FieldLabel>Progress note or question</FieldLabel>
            <textarea
              rows={2}
              className={inputClassName}
              style={inputStyle}
              value={form.studentNote}
              onChange={(e) => setForm({ ...form, studentNote: e.target.value })}
            />
          </div>
          <div>
            <FieldLabel>Optional Scripture / character reflection (unscored & unranked)</FieldLabel>
            <textarea
              rows={2}
              className={inputClassName}
              style={inputStyle}
              placeholder="Optional personal reflection — never graded, ranked, or scored."
              value={form.scriptureReflection}
              onChange={(e) => setForm({ ...form, scriptureReflection: e.target.value })}
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="w-full py-2.5 rounded-lg text-sm font-semibold text-white cursor-pointer disabled:opacity-60"
            style={{ backgroundColor: 'var(--brand-primary)' }}
          >
            {saving ? 'Saving…' : 'Create goal card'}
          </button>
        </form>
      </ModalDialog>

      {/* Edit Goal Card Modal */}
      <ModalDialog
        open={Boolean(editingGoal)}
        onClose={() => setEditingGoal(null)}
        title={`Update: ${editingGoal?.paceIdentifier || ''}`}
        subtitle="Record your latest page and note whether today’s work was assisted or independent."
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel>Current page or activity</FieldLabel>
              <input
                className={inputClassName}
                style={inputStyle}
                value={editForm.currentPageOrActivity}
                onChange={(e) => setEditForm({ ...editForm, currentPageOrActivity: e.target.value })}
              />
            </div>
            <div>
              <FieldLabel>Work mode</FieldLabel>
              <select
                className={inputClassName}
                style={inputStyle}
                value={editForm.workMode}
                onChange={(e) => setEditForm({ ...editForm, workMode: e.target.value as 'assisted' | 'independent' })}
              >
                <option value="independent">Independent work</option>
                <option value="assisted">Assisted with supervisor</option>
              </select>
            </div>
          </div>
          <div>
            <FieldLabel>Student note</FieldLabel>
            <textarea
              rows={3}
              className={inputClassName}
              style={inputStyle}
              value={editForm.studentNote}
              onChange={(e) => setEditForm({ ...editForm, studentNote: e.target.value })}
            />
          </div>
          <div>
            <FieldLabel>Optional Scripture reflection (unscored & unranked)</FieldLabel>
            <textarea
              rows={2}
              className={inputClassName}
              style={inputStyle}
              value={editForm.scriptureReflection}
              onChange={(e) => setEditForm({ ...editForm, scriptureReflection: e.target.value })}
            />
          </div>
          <div className="flex flex-wrap gap-2 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleUpdate(false)}
              className="flex-1 py-2.5 rounded-lg text-xs font-semibold border cursor-pointer disabled:opacity-60"
              style={{ borderColor: 'var(--brand-border)', color: 'var(--brand-text)' }}
            >
              Save progress
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleUpdate(true)}
              className="flex-1 py-2.5 rounded-lg text-xs font-semibold text-white cursor-pointer disabled:opacity-60"
              style={{ backgroundColor: 'var(--brand-primary)' }}
            >
              Save & request supervisor review
            </button>
          </div>
        </div>
      </ModalDialog>
    </div>
  );
};
