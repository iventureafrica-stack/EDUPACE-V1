import React, { useCallback, useEffect, useState } from 'react';
import {
  Bookmark,
  CheckSquare,
  Download,
  FileText,
  Layers,
  Lock,
  Plus,
  Share2,
  Trash2,
} from 'lucide-react';
import {
  EmptyState,
  FieldLabel,
  ModalDialog,
  SectionHeader,
  SkeletonRows,
  inputClassName,
  inputStyle,
} from '../UiPrimitives';
import { FileDropzone, type UploadedItem } from '../FileDropzone';
import { apiRequest, downloadAuthorizedFile } from '../../lib/api';
import { formatDate } from '../../lib/format';
import type { NotebookItemKind, StudentNotebookItem } from '../../types';
import type { StudentSubjectAllocation } from './types';

interface StudentNotebookTabProps {
  subjects: StudentSubjectAllocation[];
  supervisors: { id: string; fullName: string; subjectName: string }[];
  onFeedback: (fb: { type: 'success' | 'error'; text: string }) => void;
}

const KIND_OPTIONS: { value: NotebookItemKind; label: string }[] = [
  { value: 'note', label: 'Personal note' },
  { value: 'bookmark', label: 'Bookmark' },
  { value: 'checklist', label: 'Study checklist' },
  { value: 'study_goal', label: 'Study goal' },
  { value: 'flashcard', label: 'Flashcard' },
  { value: 'practice', label: 'Practice exercise' },
  { value: 'saved_resource', label: 'Saved resource' },
  { value: 'reminder', label: 'Reminder' },
  { value: 'portfolio', label: 'Portfolio entry' },
  { value: 'offline_pack', label: 'Offline study pack' },
];

export const StudentNotebookTab: React.FC<StudentNotebookTabProps> = ({
  subjects,
  supervisors,
  onFeedback,
}) => {
  const [items, setItems] = useState<StudentNotebookItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [kindFilter, setKindFilter] = useState<string>('all');
  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [flippedIds, setFlippedIds] = useState<Set<string>>(new Set());
  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [attachments, setAttachments] = useState<UploadedItem[]>([]);
  const [form, setForm] = useState({
    kind: 'note' as NotebookItemKind,
    subjectId: '',
    title: '',
    content: '',
    answerOrBack: '',
    reminderDate: '',
    offlineReady: false,
    sharedWithTeacherId: '',
  });

  const loadItems = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ items: StudentNotebookItem[] }>('/api/notebook');
      setItems(res.items);
    } catch (err) {
      onFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Unable to load notebook.' });
    } finally {
      setLoading(false);
    }
  }, [onFeedback]);

  useEffect(() => {
    void loadItems();
  }, [loadItems]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    setSaving(true);
    try {
      await apiRequest('/api/notebook', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          subjectId: form.subjectId || undefined,
          sharedWithTeacherId: form.sharedWithTeacherId || undefined,
          reminderDate: form.reminderDate || undefined,
          answerOrBack: form.answerOrBack || undefined,
          fileIds: attachments.map((f) => f.id),
        }),
      });
      setCreateOpen(false);
      setAttachments([]);
      setForm({
        kind: 'note',
        subjectId: '',
        title: '',
        content: '',
        answerOrBack: '',
        reminderDate: '',
        offlineReady: false,
        sharedWithTeacherId: '',
      });
      onFeedback({ type: 'success', text: 'Saved to your private study notebook.' });
      await loadItems();
    } catch (err) {
      onFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Unable to save entry.' });
    } finally {
      setSaving(false);
    }
  };

  const toggleCompleted = async (item: StudentNotebookItem) => {
    try {
      await apiRequest(`/api/notebook/${encodeURIComponent(item.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ completed: !item.completed }),
      });
      await loadItems();
    } catch (err) {
      onFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Unable to update item.' });
    }
  };

  const toggleOffline = async (item: StudentNotebookItem) => {
    try {
      await apiRequest(`/api/notebook/${encodeURIComponent(item.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ offlineReady: !item.offlineReady }),
      });
      await loadItems();
    } catch (err) {
      onFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Unable to update offline pack flag.' });
    }
  };

  const updateShare = async (item: StudentNotebookItem, teacherId: string) => {
    try {
      await apiRequest(`/api/notebook/${encodeURIComponent(item.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ sharedWithTeacherId: teacherId }),
      });
      onFeedback({
        type: 'success',
        text: teacherId
          ? 'Shared this entry with your assigned teacher.'
          : 'Entry returned to private mode.',
      });
      await loadItems();
    } catch (err) {
      onFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Unable to change sharing.' });
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiRequest(`/api/notebook/${encodeURIComponent(id)}`, { method: 'DELETE' });
      onFeedback({ type: 'success', text: 'Notebook entry deleted.' });
      await loadItems();
    } catch (err) {
      onFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Unable to delete item.' });
    }
  };

  const visibleItems = items.filter((item) => {
    if (kindFilter !== 'all' && item.kind !== kindFilter) return false;
    if (subjectFilter !== 'all' && item.subjectId !== subjectFilter) return false;
    return true;
  });

  const subjectMap = new Map(subjects.map((s) => [s.subjectId, s.subjectName]));

  return (
    <div className="space-y-6 min-w-0">
      <SectionHeader
        title="Personal study notebook"
        subtitle="Your private notes, flashcards, checklists, reminders, portfolio items, and offline packs. Teachers only see entries you explicitly share."
        action={
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer"
            style={{ backgroundColor: 'var(--brand-primary)' }}
          >
            <Plus className="w-4 h-4" />
            Add entry
          </button>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        <select
          aria-label="Filter by entry type"
          className={inputClassName}
          style={inputStyle}
          value={kindFilter}
          onChange={(e) => setKindFilter(e.target.value)}
        >
          <option value="all">All notebook entry types</option>
          {KIND_OPTIONS.map((k) => (
            <option key={k.value} value={k.value}>
              {k.label}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by subject"
          className={inputClassName}
          style={inputStyle}
          value={subjectFilter}
          onChange={(e) => setSubjectFilter(e.target.value)}
        >
          <option value="all">All subjects</option>
          {subjects.map((s) => (
            <option key={s.subjectId} value={s.subjectId}>
              {s.subjectName}
            </option>
          ))}
        </select>
        <div
          className="flex items-center gap-2 px-3.5 py-2.5 rounded-lg text-xs"
          style={{ backgroundColor: 'var(--brand-surface-alt)', border: '1px solid var(--brand-border)', color: 'var(--brand-text-muted)' }}
        >
          <Lock className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--brand-primary)' }} />
          Private by default ({items.length} entries)
        </div>
      </div>

      {loading ? (
        <SkeletonRows rows={3} />
      ) : visibleItems.length === 0 ? (
        <EmptyState
          title="Your notebook is ready"
          description="Capture revision notes, practice flashcards, bookmarks, checklists, or portfolio artifacts here."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visibleItems.map((item) => {
            const isFlipped = flippedIds.has(item.id);
            const label = KIND_OPTIONS.find((k) => k.value === item.kind)?.label || item.kind;
            return (
              <article
                key={item.id}
                className="p-5 rounded-2xl flex flex-col justify-between gap-3 min-w-0"
                style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}
              >
                <div className="space-y-2 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="font-bold uppercase tracking-wide flex items-center gap-1" style={{ color: 'var(--brand-primary)' }}>
                      {item.kind === 'flashcard' ? (
                        <Layers className="w-3.5 h-3.5" />
                      ) : item.kind === 'bookmark' ? (
                        <Bookmark className="w-3.5 h-3.5" />
                      ) : item.kind === 'checklist' ? (
                        <CheckSquare className="w-3.5 h-3.5" />
                      ) : (
                        <FileText className="w-3.5 h-3.5" />
                      )}
                      {label}
                    </span>
                    <span style={{ color: 'var(--brand-text-muted)' }}>
                      {item.subjectId ? subjectMap.get(item.subjectId) || 'Subject' : 'General'} · {formatDate(item.updatedAt)}
                    </span>
                  </div>

                  <h3 className="text-sm font-bold break-words" style={{ color: 'var(--brand-text)' }}>
                    {item.title}
                  </h3>

                  {item.kind === 'flashcard' ? (
                    <div
                      className="p-3.5 rounded-xl text-xs whitespace-pre-wrap break-words"
                      style={{
                        backgroundColor: isFlipped ? 'var(--brand-primary-soft)' : 'var(--brand-surface-alt)',
                        color: 'var(--brand-text)',
                      }}
                    >
                      <div className="text-[11px] font-semibold mb-1" style={{ color: 'var(--brand-text-muted)' }}>
                        {isFlipped ? 'Answer / back' : 'Prompt / front'}
                      </div>
                      {isFlipped ? item.answerOrBack || 'No answer saved yet.' : item.content}
                      <button
                        type="button"
                        onClick={() =>
                          setFlippedIds((prev) => {
                            const next = new Set(prev);
                            if (next.has(item.id)) next.delete(item.id);
                            else next.add(item.id);
                            return next;
                          })
                        }
                        className="block mt-2 font-semibold underline cursor-pointer"
                        style={{ color: 'var(--brand-primary)' }}
                      >
                        {isFlipped ? 'Show prompt' : 'Flip flashcard'}
                      </button>
                    </div>
                  ) : (
                    <p className="text-xs whitespace-pre-wrap break-words leading-relaxed" style={{ color: 'var(--brand-text-muted)' }}>
                      {item.content}
                    </p>
                  )}

                  {item.reminderDate && (
                    <div className="text-[11px] font-semibold tabular-nums" style={{ color: 'var(--brand-primary)' }}>
                      Reminder: {formatDate(item.reminderDate)}
                    </div>
                  )}

                  {item.fileIds && item.fileIds.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {item.fileIds.map((fid, i) => (
                        <button
                          key={fid}
                          type="button"
                          onClick={() => void downloadAuthorizedFile(fid, `notebook-file-${i + 1}`)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold underline cursor-pointer"
                          style={{ color: 'var(--brand-primary)' }}
                        >
                          <Download className="w-3 h-3" /> Attachment {i + 1}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t text-xs" style={{ borderColor: 'var(--brand-border)' }}>
                  <div className="flex flex-wrap items-center gap-3">
                    {(item.kind === 'checklist' || item.kind === 'study_goal' || item.kind === 'reminder') && (
                      <button
                        type="button"
                        onClick={() => void toggleCompleted(item)}
                        className="font-semibold cursor-pointer underline"
                        style={{ color: item.completed ? '#166534' : 'var(--brand-text)' }}
                      >
                        {item.completed ? 'Completed' : 'Mark done'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void toggleOffline(item)}
                      className="text-[11px] font-medium cursor-pointer"
                      style={{ color: item.offlineReady ? 'var(--brand-primary)' : 'var(--brand-text-muted)' }}
                    >
                      {item.offlineReady ? 'Offline ready' : 'Save for offline'}
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    {supervisors.length > 0 && (
                      <div className="inline-flex items-center gap-1">
                        <Share2 className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--brand-text-muted)' }} />
                        <select
                          aria-label="Share with assigned teacher"
                          className="text-[11px] border rounded px-1.5 py-1 max-w-[140px]"
                          style={inputStyle}
                          value={item.sharedWithTeacherId || ''}
                          onChange={(e) => void updateShare(item, e.target.value)}
                        >
                          <option value="">Private only</option>
                          {supervisors.map((s) => (
                            <option key={s.id} value={s.id}>
                              Share: {s.fullName}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleDelete(item.id)}
                      className="p-1.5 rounded hover:bg-black/5 cursor-pointer text-red-700"
                      aria-label="Delete notebook entry"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <ModalDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Add study notebook entry"
        subtitle="Everything here stays private unless you choose to share it with your assigned teacher."
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel required>Entry type</FieldLabel>
              <select
                className={inputClassName}
                style={inputStyle}
                value={form.kind}
                onChange={(e) => setForm({ ...form, kind: e.target.value as NotebookItemKind })}
              >
                {KIND_OPTIONS.map((k) => (
                  <option key={k.value} value={k.value}>
                    {k.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <FieldLabel>Subject (optional)</FieldLabel>
              <select
                className={inputClassName}
                style={inputStyle}
                value={form.subjectId}
                onChange={(e) => setForm({ ...form, subjectId: e.target.value })}
              >
                <option value="">General study</option>
                {subjects.map((s) => (
                  <option key={s.subjectId} value={s.subjectId}>
                    {s.subjectName}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <FieldLabel required>Title</FieldLabel>
            <input
              required
              className={inputClassName}
              style={inputStyle}
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />
          </div>
          <div>
            <FieldLabel required>{form.kind === 'flashcard' ? 'Prompt / front' : 'Notes or details'}</FieldLabel>
            <textarea
              required
              rows={3}
              className={inputClassName}
              style={inputStyle}
              value={form.content}
              onChange={(e) => setForm({ ...form, content: e.target.value })}
            />
          </div>
          {form.kind === 'flashcard' && (
            <div>
              <FieldLabel required>Answer / back</FieldLabel>
              <textarea
                required
                rows={2}
                className={inputClassName}
                style={inputStyle}
                value={form.answerOrBack}
                onChange={(e) => setForm({ ...form, answerOrBack: e.target.value })}
              />
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel>Reminder date (optional)</FieldLabel>
              <input
                type="date"
                className={inputClassName}
                style={inputStyle}
                value={form.reminderDate}
                onChange={(e) => setForm({ ...form, reminderDate: e.target.value })}
              />
            </div>
            <div>
              <FieldLabel>Share with assigned teacher</FieldLabel>
              <select
                className={inputClassName}
                style={inputStyle}
                value={form.sharedWithTeacherId}
                onChange={(e) => setForm({ ...form, sharedWithTeacherId: e.target.value })}
              >
                <option value="">Keep completely private</option>
                {supervisors.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={form.offlineReady}
              onChange={(e) => setForm({ ...form, offlineReady: e.target.checked })}
              className="accent-[var(--brand-primary)]"
            />
            Mark as part of my offline study pack
          </label>
          <FileDropzone
            category="notebook_attachment"
            label="Attach study file or portfolio image (optional)"
            uploadedFiles={attachments}
            onFilesChange={setAttachments}
          />
          <button
            type="submit"
            disabled={saving}
            className="w-full py-2.5 rounded-lg text-sm font-semibold text-white cursor-pointer disabled:opacity-60"
            style={{ backgroundColor: 'var(--brand-primary)' }}
          >
            {saving ? 'Saving…' : 'Save notebook entry'}
          </button>
        </form>
      </ModalDialog>
    </div>
  );
};
