import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Download,
  ExternalLink,
  MessageSquare,
  Plus,
  Send,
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
import type {
  AssessmentResult,
  LessonPlan,
  PaceGoalCard,
  StudentNotebookItem,
  Subject,
  SubjectUnit,
} from '../../types';
import type { AuthorizedMaterial, StudentAssignmentItem, StudentSubjectAllocation } from './types';

interface WorkspacePayload {
  subject: Subject;
  allocation: { id: string; classId: string; className: string; studentLevel?: string };
  teacher: { id: string; fullName: string; role: string } | null;
  units: SubjectUnit[];
  lessonPlans: LessonPlan[];
  materials: AuthorizedMaterial[];
  goals: PaceGoalCard[];
  assignments: StudentAssignmentItem[];
  notes: StudentNotebookItem[];
  results: AssessmentResult[];
}

type WorkspaceTabId =
  | 'overview'
  | 'units'
  | 'materials'
  | 'goals'
  | 'assignments'
  | 'notes'
  | 'assessments'
  | 'progress'
  | 'ask';

const WORKSPACE_TABS: { id: WorkspaceTabId; label: string }[] = [
  { id: 'overview', label: 'Course Overview' },
  { id: 'units', label: 'Learning Units' },
  { id: 'materials', label: 'Learning Materials' },
  { id: 'goals', label: 'Current PACE Goals' },
  { id: 'assignments', label: 'Assignments' },
  { id: 'notes', label: 'Personal Notes' },
  { id: 'assessments', label: 'Assessments' },
  { id: 'progress', label: 'Academic Progress' },
  { id: 'ask', label: 'Ask My Teacher' },
];

function isSafeExternalLink(url?: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

interface StudentSubjectsTabProps {
  subjects: StudentSubjectAllocation[];
  selectedSubjectId: string | null;
  onSelectSubject: (subjectId: string | null) => void;
  onAskTeacher: (teacherId: string, subjectName?: string) => void;
  onRefreshDashboard: () => Promise<void>;
  onFeedback: (fb: { type: 'success' | 'error'; text: string }) => void;
}

export const StudentSubjectsTab: React.FC<StudentSubjectsTabProps> = ({
  subjects,
  selectedSubjectId,
  onSelectSubject,
  onAskTeacher,
  onRefreshDashboard,
  onFeedback,
}) => {
  const [workspace, setWorkspace] = useState<WorkspacePayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [wsTab, setWsTab] = useState<WorkspaceTabId>('overview');

  // Assignment submission modal
  const [submitModal, setSubmitModal] = useState<StudentAssignmentItem | null>(null);
  const [subNotes, setSubNotes] = useState('');
  const [subFiles, setSubFiles] = useState<UploadedItem[]>([]);
  const [submitting, setSubmitting] = useState(false);

  // Quick subject note form
  const [noteTitle, setNoteTitle] = useState('');
  const [noteBody, setNoteBody] = useState('');
  const [savingNote, setSavingNote] = useState(false);

  // Ask teacher inline form
  const [askSubject, setAskSubject] = useState('');
  const [askBody, setAskBody] = useState('');
  const [sendingAsk, setSendingAsk] = useState(false);

  const loadWorkspace = useCallback(
    async (subjectId: string) => {
      setLoading(true);
      try {
        const res = await apiRequest<WorkspacePayload>(
          `/api/student/subjects/${encodeURIComponent(subjectId)}/workspace`,
        );
        setWorkspace(res);
      } catch (err) {
        onFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Unable to load subject workspace.' });
      } finally {
        setLoading(false);
      }
    },
    [onFeedback],
  );

  useEffect(() => {
    if (selectedSubjectId) {
      setWsTab('overview');
      void loadWorkspace(selectedSubjectId);
    } else {
      setWorkspace(null);
    }
  }, [selectedSubjectId, loadWorkspace]);

  const handleSaveSubmission = async (asDraft: boolean) => {
    if (!submitModal || !selectedSubjectId) return;
    setSubmitting(true);
    try {
      const idempotencyKey = `${submitModal.id}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      await apiRequest('/api/submissions', {
        method: 'POST',
        body: JSON.stringify({
          assignmentId: submitModal.id,
          notes: subNotes,
          fileIds: subFiles.map((f) => f.id),
          status: asDraft ? 'draft' : 'submitted',
          idempotencyKey,
        }),
      });
      setSubmitModal(null);
      setSubNotes('');
      setSubFiles([]);
      onFeedback({
        type: 'success',
        text: asDraft
          ? 'Assignment draft saved privately.'
          : `Submitted directly to ${submitModal.teacherName}. Confirmation sent to your School Inbox.`,
      });
      await Promise.all([loadWorkspace(selectedSubjectId), onRefreshDashboard()]);
    } catch (err) {
      onFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Submission failed.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddSubjectNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSubjectId || !noteTitle.trim() || !noteBody.trim()) return;
    setSavingNote(true);
    try {
      await apiRequest('/api/notebook', {
        method: 'POST',
        body: JSON.stringify({
          kind: 'note',
          subjectId: selectedSubjectId,
          title: noteTitle.trim(),
          content: noteBody.trim(),
        }),
      });
      setNoteTitle('');
      setNoteBody('');
      onFeedback({ type: 'success', text: 'Note saved privately to this subject.' });
      await loadWorkspace(selectedSubjectId);
    } catch (err) {
      onFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Unable to save note.' });
    } finally {
      setSavingNote(false);
    }
  };

  const handleSendAskTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspace?.teacher || !askBody.trim()) return;
    setSendingAsk(true);
    try {
      await apiRequest('/api/messages', {
        method: 'POST',
        body: JSON.stringify({
          recipientId: workspace.teacher.id,
          subject: askSubject.trim() || `Question in ${workspace.subject.name}`,
          body: askBody.trim(),
          category: 'message',
        }),
      });
      setAskSubject('');
      setAskBody('');
      onFeedback({ type: 'success', text: `Message sent to ${workspace.teacher.fullName}.` });
      await onRefreshDashboard();
    } catch (err) {
      onFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Message could not be sent.' });
    } finally {
      setSendingAsk(false);
    }
  };

  // Catalogue view
  if (!selectedSubjectId) {
    return (
      <div className="space-y-6 min-w-0">
        <SectionHeader
          title="My subjects"
          subtitle="Select any enrolled subject to open its full 9-tab learning workspace: units, published materials, PACE goals, assignments, personal notes, and direct teacher messaging."
        />
        {subjects.length === 0 ? (
          <EmptyState
            title="No subjects allocated yet"
            description="Your school administrator will allocate subjects and teachers to your enrolled class."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {subjects.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => onSelectSubject(s.subjectId)}
                className="p-5 rounded-2xl text-left flex flex-col justify-between gap-4 cursor-pointer group min-w-0"
                style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono" style={{ color: 'var(--brand-text-muted)' }}>
                    <span className="truncate">{s.subjectCode} · {s.className}</span>
                    <BookOpen className="w-4 h-4 shrink-0" style={{ color: 'var(--brand-primary)' }} />
                  </div>
                  <h3 className="text-base font-bold break-words" style={{ color: 'var(--brand-text)' }}>
                    {s.subjectName}
                  </h3>
                  <div className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>
                    {s.category} · Level: {s.academicLevel}
                    {s.isEarlyLearning ? ' · Early Learning' : ''}
                    {s.isElective ? ' · Elective' : ''}
                  </div>
                </div>
                <div className="pt-3 border-t flex items-center justify-between gap-2 text-xs" style={{ borderColor: 'var(--brand-border)' }}>
                  <span className="truncate" style={{ color: 'var(--brand-text-muted)' }}>
                    {s.teacherName} · {s.publishedMaterialsCount} materials
                  </span>
                  <span className="inline-flex items-center gap-1 font-semibold shrink-0" style={{ color: 'var(--brand-primary)' }}>
                    Open <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  // Individual 9-tab Subject Workspace
  return (
    <div className="space-y-6 min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => onSelectSubject(null)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer hover:underline"
          style={{ color: 'var(--brand-primary)' }}
        >
          <ArrowLeft className="w-4 h-4" />
          Back to all subjects
        </button>
        {workspace?.teacher && (
          <button
            type="button"
            onClick={() => onAskTeacher(workspace.teacher!.id, workspace.subject.name)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer"
            style={{ borderColor: 'var(--brand-border)', color: 'var(--brand-text)' }}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            Message {workspace.teacher.fullName}
          </button>
        )}
      </div>

      {loading || !workspace ? (
        <SkeletonRows rows={4} />
      ) : (
        <>
          <div
            className="p-5 sm:p-6 rounded-2xl space-y-1.5"
            style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}
          >
            <div className="text-xs font-mono" style={{ color: 'var(--brand-text-muted)' }}>
              {workspace.subject.code} · {workspace.allocation.className} · Level:{' '}
              {workspace.allocation.studentLevel || workspace.subject.academicLevel || 'Standard'}
              {workspace.subject.isAceAligned ? ' · A.C.E.-aligned editable structure' : ''}
            </div>
            <h2 className="text-xl sm:text-2xl font-bold break-words" style={{ color: 'var(--brand-text)' }}>
              {workspace.subject.name}
            </h2>
            <p className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>
              Supervisor / Teacher: <strong>{workspace.teacher?.fullName || 'Unassigned'}</strong>
              {workspace.subject.description ? ` — ${workspace.subject.description}` : ''}
            </p>
          </div>

          {/* Responsive Wrapping 9-Tab Navigation (ZERO horizontal scroll) */}
          <div className="flex flex-wrap gap-1.5 border-b pb-3" style={{ borderColor: 'var(--brand-border)' }}>
            {WORKSPACE_TABS.map((t) => {
              const active = wsTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setWsTab(t.id)}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--brand-primary)' : 'var(--brand-surface)',
                    color: active ? '#FFFFFF' : 'var(--brand-text)',
                    border: `1px solid ${active ? 'var(--brand-primary)' : 'var(--brand-border)'}`,
                  }}
                >
                  {t.label}
                </button>
              );
            })}
          </div>

          {/* 1. Course Overview */}
          {wsTab === 'overview' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="p-5 rounded-2xl space-y-3" style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}>
                <h3 className="text-sm font-bold">Course overview & progression</h3>
                <p className="text-xs leading-relaxed break-words" style={{ color: 'var(--brand-text-muted)' }}>
                  {workspace.subject.description || 'Structured learning pathway aligned to your institution’s academic curriculum.'}
                </p>
                {workspace.subject.progressionRules && (
                  <p className="text-xs p-3 rounded-lg" style={{ backgroundColor: 'var(--brand-surface-alt)', color: 'var(--brand-text)' }}>
                    <strong>Progression guideline:</strong> {workspace.subject.progressionRules}
                  </p>
                )}
                {workspace.subject.paceCategories && workspace.subject.paceCategories.length > 0 && (
                  <div className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>
                    <strong>Categories:</strong> {workspace.subject.paceCategories.join(' · ')}
                  </div>
                )}
              </div>
              <div className="p-5 rounded-2xl space-y-3" style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}>
                <h3 className="text-sm font-bold">Published lesson focus</h3>
                {workspace.lessonPlans.length === 0 ? (
                  <p className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>
                    No published lesson plans for this subject yet.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {workspace.lessonPlans.slice(0, 3).map((lp) => (
                      <div key={lp.id} className="text-xs space-y-1">
                        <div className="font-bold">
                          {lp.title} ({lp.weekLabel})
                        </div>
                        <ul className="list-disc pl-5 space-y-0.5" style={{ color: 'var(--brand-text-muted)' }}>
                          {lp.learningObjectives.map((obj, idx) => (
                            <li key={idx}>{obj}</li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 2. Learning Units */}
          {wsTab === 'units' && (
            workspace.units.length === 0 ? (
              <EmptyState title="No learning units configured" description="Your teacher or registrar can add editable learning units for this subject." />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {workspace.units.map((u, idx) => (
                  <div key={u.id} className="p-5 rounded-2xl space-y-1.5" style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}>
                    <div className="text-[11px] font-bold uppercase tracking-wide" style={{ color: 'var(--brand-primary)' }}>
                      Unit {idx + 1} {u.paceRef ? `· ${u.paceRef}` : ''} {u.level ? `· ${u.level}` : ''}
                    </div>
                    <h4 className="text-sm font-bold break-words">{u.title}</h4>
                    <p className="text-xs break-words" style={{ color: 'var(--brand-text-muted)' }}>{u.summary}</p>
                  </div>
                ))}
              </div>
            )
          )}

          {/* 3. Learning Materials (Strictly Published Only) */}
          {wsTab === 'materials' && (
            workspace.materials.length === 0 ? (
              <EmptyState
                title="No published materials yet"
                description="Only materials approved and published by your institution are visible to students."
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {workspace.materials.map((m) => (
                  <article key={m.id} className="p-5 rounded-2xl space-y-2.5 min-w-0" style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="font-bold uppercase tracking-wide" style={{ color: 'var(--brand-primary)' }}>
                        {m.materialType} {m.unitOrPaceRef ? `· ${m.unitOrPaceRef}` : ''}
                      </span>
                      <span style={{ color: 'var(--brand-text-muted)' }}>Published</span>
                    </div>
                    <h4 className="text-sm font-bold break-words">{m.title}</h4>
                    <p className="text-xs break-words" style={{ color: 'var(--brand-text-muted)' }}>
                      {m.description}
                    </p>
                    {m.learningObjective && (
                      <div className="text-xs" style={{ color: 'var(--brand-text)' }}>
                        <strong>Objective:</strong> {m.learningObjective}
                      </div>
                    )}
                    {m.notesContent && (
                      <div className="p-3 rounded-xl text-xs whitespace-pre-wrap break-words leading-relaxed" style={{ backgroundColor: 'var(--brand-surface-alt)', color: 'var(--brand-text)' }}>
                        {m.notesContent}
                      </div>
                    )}
                    <div className="flex flex-wrap gap-2 pt-1">
                      {m.files.map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => void downloadAuthorizedFile(f.id, f.originalName)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer"
                          style={{ borderColor: 'var(--brand-border)', color: 'var(--brand-primary)' }}
                        >
                          <Download className="w-3.5 h-3.5" />
                          {f.originalName}
                        </button>
                      ))}
                      {isSafeExternalLink(m.externalUrl) && (
                        <a
                          href={m.externalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border"
                          style={{ borderColor: 'var(--brand-border)', color: 'var(--brand-primary)' }}
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          Open resource link
                        </a>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )
          )}

          {/* 4. Current PACE Goals */}
          {wsTab === 'goals' && (
            workspace.goals.length === 0 ? (
              <EmptyState title="No PACE goal cards for this subject" description="Open the PACE Goals tab in the sidebar to create a daily target." />
            ) : (
              <div className="space-y-3">
                {workspace.goals.map((g) => (
                  <div key={g.id} className="p-5 rounded-2xl text-xs space-y-1.5" style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-sm" style={{ color: 'var(--brand-primary)' }}>
                        {g.paceIdentifier}
                      </span>
                      <span className="font-semibold capitalize" style={{ color: 'var(--brand-text-muted)' }}>
                        {g.completionStatus.replace(/_/g, ' ')} · {g.workMode}
                      </span>
                    </div>
                    <div className="font-semibold text-sm">{g.dailyTarget}</div>
                    <div style={{ color: 'var(--brand-text-muted)' }}>
                      Current: {g.currentPageOrActivity} · Target: {formatDate(g.expectedCompletionDate)}
                    </div>
                  </div>
                ))}
              </div>
            )
          )}

          {/* 5. Assignments (Drafts, Uploads, Resubmissions, History) */}
          {wsTab === 'assignments' && (
            workspace.assignments.length === 0 ? (
              <EmptyState title="No assignments published" description="Coursework assigned by your teacher will appear here." />
            ) : (
              <div className="space-y-3">
                {workspace.assignments.map((a) => {
                  const sub = a.mySubmission;
                  const statusLabel = sub ? (sub.status || 'submitted').replace(/_/g, ' ') : 'not started';
                  return (
                    <div
                      key={a.id}
                      className="p-5 rounded-2xl space-y-3"
                      style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <div className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>
                            Assigned to {a.teacherName} · Due {formatDate(a.dueDate)} · Max {a.maxScore} pts ·{' '}
                            <span className="capitalize font-semibold">{statusLabel}</span>
                          </div>
                          <h4 className="text-base font-bold break-words">{a.title}</h4>
                          <p className="text-xs break-words" style={{ color: 'var(--brand-text-muted)' }}>
                            {a.instructions}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setSubNotes(sub?.notes || '');
                            setSubFiles([]);
                            setSubmitModal(a);
                          }}
                          className="px-4 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer shrink-0"
                          style={{ backgroundColor: 'var(--brand-primary)' }}
                        >
                          {sub && sub.status !== 'draft' ? 'Resubmit / update' : sub?.status === 'draft' ? 'Continue draft' : 'Start / submit work'}
                        </button>
                      </div>
                      {sub && (
                        <div className="p-3.5 rounded-xl text-xs space-y-1" style={{ backgroundColor: 'var(--brand-surface-alt)' }}>
                          <div>
                            <strong>Latest attempt #{sub.attemptNumber || 1}</strong> · {formatDate(sub.updatedAt || sub.submittedAt)}
                            {typeof sub.score === 'number' ? ` · Score: ${sub.score}/${a.maxScore}` : ''}
                          </div>
                          {sub.feedback && (
                            <p className="break-words">
                              <strong>Teacher feedback:</strong> {sub.feedback}
                            </p>
                          )}
                          {sub.history && sub.history.length > 1 && (
                            <div style={{ color: 'var(--brand-text-muted)' }}>
                              Previous versions preserved: {sub.history.length - 1}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )
          )}

          {/* 6. Personal Notes (Subject-scoped private notebook) */}
          {wsTab === 'notes' && (
            <div className="space-y-4">
              <form
                onSubmit={handleAddSubjectNote}
                className="p-5 rounded-2xl space-y-3"
                style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}
              >
                <div className="text-xs font-bold" style={{ color: 'var(--brand-text)' }}>
                  Quick private note for {workspace.subject.name}
                </div>
                <input
                  required
                  className={inputClassName}
                  style={inputStyle}
                  placeholder="Note title…"
                  value={noteTitle}
                  onChange={(e) => setNoteTitle(e.target.value)}
                />
                <textarea
                  required
                  rows={2}
                  className={inputClassName}
                  style={inputStyle}
                  placeholder="Write your revision note or question…"
                  value={noteBody}
                  onChange={(e) => setNoteBody(e.target.value)}
                />
                <button
                  type="submit"
                  disabled={savingNote}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer disabled:opacity-60"
                  style={{ backgroundColor: 'var(--brand-primary)' }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  Save private note
                </button>
              </form>
              {workspace.notes.length === 0 ? (
                <p className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>
                  No subject-specific notes saved yet.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {workspace.notes.map((n) => (
                    <div key={n.id} className="p-4 rounded-xl text-xs space-y-1" style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}>
                      <div className="font-bold">{n.title}</div>
                      <p className="whitespace-pre-wrap break-words" style={{ color: 'var(--brand-text-muted)' }}>
                        {n.content}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 7. Assessments (Published Only) */}
          {wsTab === 'assessments' && (
            workspace.results.length === 0 ? (
              <EmptyState title="No published assessments yet" description="Only published, teacher-verified assessment results are displayed." />
            ) : (
              <div className="space-y-2.5">
                {workspace.results.map((r) => (
                  <div key={r.id} className="p-4 rounded-xl flex items-center justify-between gap-3 text-sm" style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}>
                    <div className="min-w-0">
                      <div className="font-bold break-words">{r.title}</div>
                      <div className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>
                        {r.termName} · Grade {r.gradeLabel}
                      </div>
                    </div>
                    <span className="font-bold tabular-nums shrink-0" style={{ color: 'var(--brand-primary)' }}>
                      {r.score} / {r.maxScore}
                    </span>
                  </div>
                ))}
              </div>
            )
          )}

          {/* 8. Academic Progress */}
          {wsTab === 'progress' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="p-5 rounded-2xl" style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}>
                <div className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>PACE goals verified</div>
                <div className="text-2xl font-bold tabular-nums mt-1">
                  {workspace.goals.filter((g) => g.completionStatus === 'verified').length} / {workspace.goals.length}
                </div>
              </div>
              <div className="p-5 rounded-2xl" style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}>
                <div className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>Assignments submitted</div>
                <div className="text-2xl font-bold tabular-nums mt-1">
                  {workspace.assignments.filter((a) => a.mySubmission && a.mySubmission.status !== 'draft').length} /{' '}
                  {workspace.assignments.length}
                </div>
              </div>
              <div className="p-5 rounded-2xl" style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}>
                <div className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>Published assessments</div>
                <div className="text-2xl font-bold tabular-nums mt-1">{workspace.results.length}</div>
              </div>
            </div>
          )}

          {/* 9. Ask My Teacher */}
          {wsTab === 'ask' && (
            workspace.teacher ? (
              <form
                onSubmit={handleSendAskTeacher}
                className="p-5 sm:p-6 rounded-2xl space-y-4 max-w-2xl"
                style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}
              >
                <div className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>
                  Recipient locked to your assigned supervisor: <strong style={{ color: 'var(--brand-text)' }}>{workspace.teacher.fullName}</strong>
                </div>
                <div>
                  <FieldLabel>Subject line</FieldLabel>
                  <input
                    className={inputClassName}
                    style={inputStyle}
                    placeholder={`Question in ${workspace.subject.name}`}
                    value={askSubject}
                    onChange={(e) => setAskSubject(e.target.value)}
                  />
                </div>
                <div>
                  <FieldLabel required>Your question</FieldLabel>
                  <textarea
                    required
                    rows={4}
                    className={inputClassName}
                    style={inputStyle}
                    placeholder="Ask about a unit, goal card, or assignment…"
                    value={askBody}
                    onChange={(e) => setAskBody(e.target.value)}
                  />
                </div>
                <button
                  type="submit"
                  disabled={sendingAsk || !askBody.trim()}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg text-sm font-semibold text-white cursor-pointer disabled:opacity-60"
                  style={{ backgroundColor: 'var(--brand-primary)' }}
                >
                  <Send className="w-4 h-4" />
                  {sendingAsk ? 'Sending…' : `Send to ${workspace.teacher.fullName}`}
                </button>
              </form>
            ) : (
              <EmptyState title="No teacher assigned yet" description="Once a supervisor is assigned to this subject, you can message them directly here." />
            )
          )}
        </>
      )}

      {/* Assignment Submission Modal */}
      <ModalDialog
        open={Boolean(submitModal)}
        onClose={() => setSubmitModal(null)}
        title={`Assignment: ${submitModal?.title || ''}`}
        subtitle={submitModal ? `Recipient strictly locked to assigned teacher: ${submitModal.teacherName}` : undefined}
      >
        <div className="space-y-4">
          <FileDropzone
            category="assignment_submission"
            label="Upload assignment files"
            uploadedFiles={subFiles}
            onFilesChange={setSubFiles}
          />
          <div>
            <FieldLabel>Work notes / answer summary</FieldLabel>
            <textarea
              rows={4}
              className={inputClassName}
              style={inputStyle}
              value={subNotes}
              onChange={(e) => setSubNotes(e.target.value)}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleSaveSubmission(true)}
              className="flex-1 py-2.5 rounded-lg text-xs font-semibold border cursor-pointer disabled:opacity-60"
              style={{ borderColor: 'var(--brand-border)', color: 'var(--brand-text)' }}
            >
              Save draft
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleSaveSubmission(false)}
              className="flex-1 py-2.5 rounded-lg text-xs font-semibold text-white cursor-pointer disabled:opacity-60"
              style={{ backgroundColor: 'var(--brand-primary)' }}
            >
              {submitting ? 'Submitting…' : 'Submit to teacher'}
            </button>
          </div>
        </div>
      </ModalDialog>
    </div>
  );
};
