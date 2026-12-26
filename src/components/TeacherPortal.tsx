import React, { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  CalendarCheck,
  ClipboardList,
  FileCheck2,
  GraduationCap,
  Plus,
  Send,
} from 'lucide-react';
import { PortalShell, type NavItem } from './PortalShell';
import {
  EmptyState,
  FieldLabel,
  InlineAlert,
  ModalDialog,
  SectionHeader,
  SkeletonRows,
  inputClassName,
  inputStyle,
} from './UiPrimitives';
import { FileDropzone, type UploadedItem } from './FileDropzone';
import { apiRequest, downloadAuthorizedFile } from '../lib/api';
import { formatDate } from '../lib/format';
import type {
  AssessmentResult,
  Assignment,
  FileRecord,
  Institution,
  LessonPlan,
  PortalRole,
  SchoolClass,
  Subject,
  Submission,
  ThemeId,
  UserProfile,
} from '../types';

interface TeacherPortalProps {
  institution: Institution;
  user: UserProfile;
  theme: ThemeId;
  onThemeChange: (t: ThemeId) => void;
  onLogout: () => void;
  onSwitchSandboxPortal?: (role: PortalRole) => void;
}

export const TeacherPortal: React.FC<TeacherPortalProps> = ({
  institution,
  user,
  theme,
  onThemeChange,
  onLogout,
  onSwitchSandboxPortal,
}) => {
  const [tab, setTab] = useState('plans');
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [lessonPlans, setLessonPlans] = useState<LessonPlan[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [submissions, setSubmissions] = useState<(Submission & { studentName?: string; files?: FileRecord[] })[]>([]);
  const [results, setResults] = useState<AssessmentResult[]>([]);

  // Lesson plan builder modal
  const [planOpen, setPlanOpen] = useState(false);
  const [planFiles, setPlanFiles] = useState<UploadedItem[]>([]);
  const [planForm, setPlanForm] = useState({
    classId: '',
    subjectId: '',
    termName: 'Term 1',
    weekLabel: 'Week 1',
    title: '',
    objectivesText: '',
    activities: '',
    resources: '',
  });

  // Assignment modal
  const [assignOpen, setAssignOpen] = useState(false);
  const [assignFiles, setAssignFiles] = useState<UploadedItem[]>([]);
  const [assignForm, setAssignForm] = useState({
    classId: '',
    subjectId: '',
    title: '',
    instructions: '',
    dueDate: '',
    maxScore: '100',
  });

  // Grade modal
  const [gradingSub, setGradingSub] = useState<(Submission & { studentName?: string }) | null>(null);
  const [gradeForm, setGradeForm] = useState({ score: '', feedback: '' });

  // Attendance state
  const [attClassId, setAttClassId] = useState('');
  const [attDate, setAttDate] = useState(new Date().toISOString().slice(0, 10));
  const [attMembers, setAttMembers] = useState<UserProfile[]>([]);
  const [attMarks, setAttMarks] = useState<Record<string, 'Present' | 'Absent' | 'Late' | 'Excused'>>({});

  // Assessment form
  const [resForm, setResForm] = useState({
    classId: '',
    subjectId: '',
    studentId: '',
    termName: 'Term 1',
    title: '',
    score: '',
    maxScore: '100',
    gradeLabel: '',
    published: false,
  });
  const [resStudents, setResStudents] = useState<UserProfile[]>([]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [cls, sbj, lp, asn, sub, res] = await Promise.all([
        apiRequest<{ classes: SchoolClass[] }>('/api/classes'),
        apiRequest<{ subjects: Subject[] }>('/api/subjects'),
        apiRequest<{ lessonPlans: LessonPlan[] }>('/api/lesson-plans'),
        apiRequest<{ assignments: Assignment[] }>('/api/assignments'),
        apiRequest<{ submissions: (Submission & { studentName?: string; files?: FileRecord[] })[] }>('/api/submissions'),
        apiRequest<{ results: AssessmentResult[] }>('/api/results'),
      ]);
      setClasses(cls.classes);
      setSubjects(sbj.subjects);
      setLessonPlans(lp.lessonPlans);
      setAssignments(asn.assignments);
      setSubmissions(sub.submissions);
      setResults(res.results);
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Unable to load teaching workspace.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const loadClassMembers = async (classId: string, target: 'att' | 'res') => {
    if (!classId) return;
    try {
      const ws = await apiRequest<{ members: UserProfile[] }>(`/api/classes/${encodeURIComponent(classId)}/workspace`);
      if (target === 'att') {
        setAttMembers(ws.members);
        const init: Record<string, 'Present' | 'Absent' | 'Late' | 'Excused'> = {};
        ws.members.forEach((m) => {
          init[m.id] = 'Present';
        });
        setAttMarks(init);
      } else {
        setResStudents(ws.members);
      }
    } catch {
      // Class may have no access or no members yet
    }
  };

  const handleCreatePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/lesson-plans', {
        method: 'POST',
        body: JSON.stringify({
          classId: planForm.classId,
          subjectId: planForm.subjectId,
          termName: planForm.termName,
          weekLabel: planForm.weekLabel,
          title: planForm.title,
          learningObjectives: planForm.objectivesText.split('\n').map((s) => s.trim()).filter(Boolean),
          activities: planForm.activities,
          resources: planForm.resources,
          attachmentFileIds: planFiles.map((f) => f.id),
        }),
      });
      setPlanOpen(false);
      setPlanFiles([]);
      setPlanForm({ classId: '', subjectId: '', termName: 'Term 1', weekLabel: 'Week 1', title: '', objectivesText: '', activities: '', resources: '' });
      setFeedback({ type: 'success', text: 'Lesson plan saved as Draft.' });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Unable to save lesson plan.' });
    }
  };

  const submitPlanForReview = async (planId: string) => {
    try {
      await apiRequest(`/api/lesson-plans/${encodeURIComponent(planId)}/transition`, {
        method: 'POST',
        body: JSON.stringify({ status: 'Submitted' }),
      });
      setFeedback({ type: 'success', text: 'Lesson plan submitted for academic review.' });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Could not submit lesson plan.' });
    }
  };

  const handleCreateAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/assignments', {
        method: 'POST',
        body: JSON.stringify({
          ...assignForm,
          maxScore: Number(assignForm.maxScore) || 100,
          attachmentFileIds: assignFiles.map((f) => f.id),
          published: true,
        }),
      });
      setAssignOpen(false);
      setAssignFiles([]);
      setAssignForm({ classId: '', subjectId: '', title: '', instructions: '', dueDate: '', maxScore: '100' });
      setFeedback({ type: 'success', text: 'Assignment published to your class.' });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Could not create assignment.' });
    }
  };

  const handleGradeSubmission = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gradingSub) return;
    try {
      await apiRequest(`/api/submissions/${encodeURIComponent(gradingSub.id)}/grade`, {
        method: 'PATCH',
        body: JSON.stringify({ score: Number(gradeForm.score), feedback: gradeForm.feedback }),
      });
      setGradingSub(null);
      setFeedback({ type: 'success', text: 'Grade and feedback saved.' });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Unable to grade submission.' });
    }
  };

  const navItems: NavItem[] = [
    { id: 'plans', label: 'My Lesson Plans', icon: <BookOpen className="w-4 h-4" />, badge: lessonPlans.length || undefined },
    { id: 'assignments', label: 'Assignments', icon: <ClipboardList className="w-4 h-4" /> },
    { id: 'submissions', label: 'Student submissions', icon: <FileCheck2 className="w-4 h-4" />, badge: submissions.filter((s) => typeof s.score !== 'number').length || undefined },
    { id: 'attendance', label: 'Attendance', icon: <CalendarCheck className="w-4 h-4" /> },
    { id: 'assessments', label: 'Assessments', icon: <GraduationCap className="w-4 h-4" /> },
  ];

  return (
    <PortalShell
      institution={institution}
      user={user}
      portalTitle="Teacher Portal"
      bannerSubtitle="My Lesson Plans, assigned classes, student submissions, and authorized academic reporting."
      navItems={navItems}
      activeTab={tab}
      onTabChange={setTab}
      theme={theme}
      onThemeChange={onThemeChange}
      onLogout={onLogout}
      onSwitchSandboxPortal={onSwitchSandboxPortal}
      bannerActions={
        <button
          type="button"
          onClick={() => setPlanOpen(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-white text-slate-900 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" /> New lesson plan
        </button>
      }
    >
      <div className="space-y-6">
        {feedback && (
          <InlineAlert type={feedback.type} message={feedback.text} onDismiss={() => setFeedback(null)} />
        )}

        {loading ? (
          <SkeletonRows rows={4} />
        ) : (
          <>
            {/* PRIMARY DESTINATION: MY LESSON PLANS */}
            {tab === 'plans' && (
              <div className="space-y-6">
                <SectionHeader
                  title="My Lesson Plans"
                  subtitle="Lifecycle: Draft → Submitted → Reviewed → Approved → Published → Archived."
                  action={
                    <button
                      type="button"
                      onClick={() => setPlanOpen(true)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer"
                      style={{ backgroundColor: 'var(--brand-primary)' }}
                    >
                      <Plus className="w-3.5 h-3.5" /> Build lesson plan
                    </button>
                  }
                />
                {lessonPlans.length === 0 ? (
                  <EmptyState
                    title="No lesson plans yet"
                    description={
                      classes.length === 0
                        ? 'Once an administrator assigns you to a class and subject, you can build lesson plans here.'
                        : 'Create your first structured lesson plan with learning objectives, resources, and attachments.'
                    }
                    action={
                      classes.length > 0 ? (
                        <button
                          type="button"
                          onClick={() => setPlanOpen(true)}
                          className="px-5 py-2.5 rounded-lg text-sm font-semibold text-white cursor-pointer"
                          style={{ backgroundColor: 'var(--brand-primary)' }}
                        >
                          Create first lesson plan
                        </button>
                      ) : undefined
                    }
                  />
                ) : (
                  <div className="space-y-3">
                    {lessonPlans.map((lp) => (
                      <div
                        key={lp.id}
                        className="p-5 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                        style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}
                      >
                        <div className="space-y-1">
                          <div className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>
                            {classes.find((c) => c.id === lp.classId)?.name || 'Class'} ·{' '}
                            {subjects.find((s) => s.id === lp.subjectId)?.name || 'Subject'} ·{' '}
                            {lp.termName} ({lp.weekLabel}) · <strong>{lp.status}</strong>
                          </div>
                          <h3 className="text-base font-bold">{lp.title}</h3>
                          {lp.learningObjectives.length > 0 && (
                            <p className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>
                              Objectives: {lp.learningObjectives.join(' · ')}
                            </p>
                          )}
                        </div>
                        {lp.status === 'Draft' && (
                          <button
                            type="button"
                            onClick={() => submitPlanForReview(lp.id)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer shrink-0"
                            style={{ backgroundColor: 'var(--brand-primary)' }}
                          >
                            <Send className="w-3.5 h-3.5" /> Submit for review
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* ASSIGNMENTS */}
            {tab === 'assignments' && (
              <div className="space-y-6">
                <SectionHeader
                  title="Class assignments"
                  subtitle="Publish coursework to your assigned classes and subjects."
                  action={
                    <button
                      type="button"
                      onClick={() => setAssignOpen(true)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer"
                      style={{ backgroundColor: 'var(--brand-primary)' }}
                    >
                      <Plus className="w-3.5 h-3.5" /> New assignment
                    </button>
                  }
                />
                {assignments.length === 0 ? (
                  <EmptyState title="No assignments published" description="Create an assignment so enrolled students can submit their work directly to you." />
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {assignments.map((a) => (
                      <div key={a.id} className="p-5 rounded-xl space-y-2" style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}>
                        <div className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>
                          {classes.find((c) => c.id === a.classId)?.name} · Due {formatDate(a.dueDate)} · {a.maxScore} pts
                        </div>
                        <h3 className="text-base font-bold">{a.title}</h3>
                        <p className="text-xs leading-relaxed" style={{ color: 'var(--brand-text-muted)' }}>{a.instructions}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* SUBMISSIONS */}
            {tab === 'submissions' && (
              <div className="space-y-6">
                <SectionHeader title="Student submissions" subtitle="Review uploaded work and provide scores and feedback." />
                {submissions.length === 0 ? (
                  <EmptyState title="No submissions received yet" description="When students upload work for your assignments, it appears securely here." />
                ) : (
                  <div className="space-y-3">
                    {submissions.map((s) => (
                      <div key={s.id} className="p-5 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4" style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}>
                        <div className="space-y-1">
                          <div className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>
                            {s.studentName} · Submitted {formatDate(s.submittedAt)}
                            {typeof s.score === 'number' ? ` · Score: ${s.score}` : ' · Pending grading'}
                          </div>
                          <div className="text-sm font-medium">{s.notes || 'File submission'}</div>
                          <div className="flex flex-wrap gap-3 pt-1">
                            {(s.files || []).map((f) => (
                              <button
                                key={f.id}
                                type="button"
                                onClick={() => downloadAuthorizedFile(f.id, f.originalName)}
                                className="text-xs underline cursor-pointer"
                                style={{ color: 'var(--brand-primary)' }}
                              >
                                {f.originalName}
                              </button>
                            ))}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setGradingSub(s);
                            setGradeForm({ score: typeof s.score === 'number' ? String(s.score) : '', feedback: s.feedback || '' });
                          }}
                          className="px-4 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer shrink-0"
                          style={{ backgroundColor: 'var(--brand-primary)' }}
                        >
                          {typeof s.score === 'number' ? 'Update grade' : 'Grade & feedback'}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* ATTENDANCE */}
            {tab === 'attendance' && (
              <div className="space-y-6">
                <SectionHeader title="Attendance register" subtitle="Record daily attendance for your assigned classes." />
                <div className="p-5 rounded-xl space-y-4" style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <FieldLabel>Class</FieldLabel>
                      <select
                        className={inputClassName}
                        style={inputStyle}
                        value={attClassId}
                        onChange={(e) => {
                          setAttClassId(e.target.value);
                          void loadClassMembers(e.target.value, 'att');
                        }}
                      >
                        <option value="">Select assigned class</option>
                        {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                      </select>
                    </div>
                    <div>
                      <FieldLabel>Date</FieldLabel>
                      <input type="date" className={inputClassName} style={inputStyle} value={attDate} onChange={(e) => setAttDate(e.target.value)} />
                    </div>
                  </div>
                  {attMembers.length > 0 && (
                    <>
                      <div className="divide-y" style={{ borderColor: 'var(--brand-border)' }}>
                        {attMembers.map((m) => (
                          <div key={m.id} className="py-3 flex items-center justify-between gap-4">
                            <span className="text-sm font-medium">{m.fullName}</span>
                            <select
                              className="px-3 py-1.5 rounded-lg border text-xs"
                              style={inputStyle}
                              value={attMarks[m.id] || 'Present'}
                              onChange={(e) => setAttMarks({ ...attMarks, [m.id]: e.target.value as 'Present' | 'Absent' | 'Late' | 'Excused' })}
                            >
                              <option value="Present">Present</option>
                              <option value="Absent">Absent</option>
                              <option value="Late">Late</option>
                              <option value="Excused">Excused</option>
                            </select>
                          </div>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await apiRequest('/api/attendance', {
                            method: 'POST',
                            body: JSON.stringify({
                              classId: attClassId,
                              date: attDate,
                              entries: attMembers.map((m) => ({ studentId: m.id, status: attMarks[m.id] || 'Present' })),
                            }),
                          });
                          setFeedback({ type: 'success', text: 'Attendance register saved.' });
                        }}
                        className="px-5 py-2.5 rounded-lg text-xs font-semibold text-white cursor-pointer"
                        style={{ backgroundColor: 'var(--brand-primary)' }}
                      >
                        Save attendance
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}

            {/* ASSESSMENTS */}
            {tab === 'assessments' && (
              <div className="space-y-6">
                <SectionHeader title="Assessments & reporting" subtitle="Record student scores; unpublished results stay hidden from students and guardians." />
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    try {
                      await apiRequest('/api/results', {
                        method: 'POST',
                        body: JSON.stringify({
                          ...resForm,
                          score: Number(resForm.score),
                          maxScore: Number(resForm.maxScore) || 100,
                        }),
                      });
                      setResForm({ ...resForm, title: '', score: '', gradeLabel: '' });
                      setFeedback({ type: 'success', text: 'Assessment result recorded.' });
                      await loadData();
                    } catch (err) {
                      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Unable to save result.' });
                    }
                  }}
                  className="p-5 rounded-xl space-y-4"
                  style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}
                >
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <select required className={inputClassName} style={inputStyle} value={resForm.classId} onChange={(e) => { setResForm({ ...resForm, classId: e.target.value }); void loadClassMembers(e.target.value, 'res'); }}>
                      <option value="">Class</option>
                      {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                    <select required className={inputClassName} style={inputStyle} value={resForm.subjectId} onChange={(e) => setResForm({ ...resForm, subjectId: e.target.value })}>
                      <option value="">Subject</option>
                      {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                    </select>
                    <select required className={inputClassName} style={inputStyle} value={resForm.studentId} onChange={(e) => setResForm({ ...resForm, studentId: e.target.value })}>
                      <option value="">Student</option>
                      {resStudents.map((s) => <option key={s.id} value={s.id}>{s.fullName}</option>)}
                    </select>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input required placeholder="Assessment title" className={inputClassName} style={inputStyle} value={resForm.title} onChange={(e) => setResForm({ ...resForm, title: e.target.value })} />
                    <input required type="number" step="0.01" placeholder="Score" className={inputClassName} style={inputStyle} value={resForm.score} onChange={(e) => setResForm({ ...resForm, score: e.target.value })} />
                    <input required type="number" placeholder="Max score" className={inputClassName} style={inputStyle} value={resForm.maxScore} onChange={(e) => setResForm({ ...resForm, maxScore: e.target.value })} />
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
                    <input type="checkbox" checked={resForm.published} onChange={(e) => setResForm({ ...resForm, published: e.target.checked })} />
                    Publish immediately to student &amp; linked guardian
                  </label>
                  <div>
                    <button type="submit" className="px-4 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer" style={{ backgroundColor: 'var(--brand-primary)' }}>
                      Save assessment result
                    </button>
                  </div>
                </form>

                <div className="space-y-2">
                  {results.map((r) => (
                    <div key={r.id} className="p-4 rounded-xl flex items-center justify-between text-sm" style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}>
                      <div>
                        <span className="font-semibold">{r.title}</span>
                        <span className="text-xs ml-2" style={{ color: 'var(--brand-text-muted)' }}>
                          {r.termName} · {r.published ? 'Published' : 'Draft'}
                        </span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-bold tabular-nums">{r.score} / {r.maxScore}</span>
                        {!r.published && (
                          <button
                            type="button"
                            onClick={async () => {
                              await apiRequest(`/api/results/${encodeURIComponent(r.id)}/publish`, { method: 'PATCH', body: JSON.stringify({ published: true }) });
                              await loadData();
                            }}
                            className="text-xs font-semibold underline cursor-pointer"
                            style={{ color: 'var(--brand-primary)' }}
                          >
                            Publish
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Lesson Plan Builder Modal */}
      <ModalDialog open={planOpen} onClose={() => setPlanOpen(false)} title="Lesson plan builder" maxWidth="max-w-2xl">
        <form onSubmit={handleCreatePlan} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <FieldLabel required>Class</FieldLabel>
              <select required className={inputClassName} style={inputStyle} value={planForm.classId} onChange={(e) => setPlanForm({ ...planForm, classId: e.target.value })}>
                <option value="">Select class</option>
                {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <FieldLabel required>Subject</FieldLabel>
              <select required className={inputClassName} style={inputStyle} value={planForm.subjectId} onChange={(e) => setPlanForm({ ...planForm, subjectId: e.target.value })}>
                <option value="">Select subject</option>
                {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <FieldLabel required>Lesson title</FieldLabel>
              <input required className={inputClassName} style={inputStyle} value={planForm.title} onChange={(e) => setPlanForm({ ...planForm, title: e.target.value })} />
            </div>
            <div>
              <FieldLabel>Week</FieldLabel>
              <input className={inputClassName} style={inputStyle} value={planForm.weekLabel} onChange={(e) => setPlanForm({ ...planForm, weekLabel: e.target.value })} />
            </div>
          </div>
          <div>
            <FieldLabel>Learning objectives (one per line)</FieldLabel>
            <textarea rows={3} className={inputClassName} style={inputStyle} value={planForm.objectivesText} onChange={(e) => setPlanForm({ ...planForm, objectivesText: e.target.value })} />
          </div>
          <div>
            <FieldLabel>Teaching activities &amp; resources</FieldLabel>
            <textarea rows={3} className={inputClassName} style={inputStyle} value={planForm.activities} onChange={(e) => setPlanForm({ ...planForm, activities: e.target.value })} />
          </div>
          <FileDropzone category="lesson_attachment" label="Teaching attachments" uploadedFiles={planFiles} onFilesChange={setPlanFiles} />
          <button type="submit" className="w-full py-2.5 rounded-lg text-sm font-semibold text-white cursor-pointer" style={{ backgroundColor: 'var(--brand-primary)' }}>
            Save Draft lesson plan
          </button>
        </form>
      </ModalDialog>

      {/* Assignment Modal */}
      <ModalDialog open={assignOpen} onClose={() => setAssignOpen(false)} title="Create assignment">
        <form onSubmit={handleCreateAssignment} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <select required className={inputClassName} style={inputStyle} value={assignForm.classId} onChange={(e) => setAssignForm({ ...assignForm, classId: e.target.value })}>
              <option value="">Class</option>
              {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <select required className={inputClassName} style={inputStyle} value={assignForm.subjectId} onChange={(e) => setAssignForm({ ...assignForm, subjectId: e.target.value })}>
              <option value="">Subject</option>
              {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          <input required placeholder="Assignment title" className={inputClassName} style={inputStyle} value={assignForm.title} onChange={(e) => setAssignForm({ ...assignForm, title: e.target.value })} />
          <textarea rows={3} placeholder="Instructions for students" className={inputClassName} style={inputStyle} value={assignForm.instructions} onChange={(e) => setAssignForm({ ...assignForm, instructions: e.target.value })} />
          <div className="grid grid-cols-2 gap-3">
            <input required type="date" className={inputClassName} style={inputStyle} value={assignForm.dueDate} onChange={(e) => setAssignForm({ ...assignForm, dueDate: e.target.value })} />
            <input required type="number" placeholder="Max score" className={inputClassName} style={inputStyle} value={assignForm.maxScore} onChange={(e) => setAssignForm({ ...assignForm, maxScore: e.target.value })} />
          </div>
          <FileDropzone category="lesson_attachment" label="Reference files" uploadedFiles={assignFiles} onFilesChange={setAssignFiles} />
          <button type="submit" className="w-full py-2.5 rounded-lg text-sm font-semibold text-white cursor-pointer" style={{ backgroundColor: 'var(--brand-primary)' }}>
            Publish assignment
          </button>
        </form>
      </ModalDialog>

      {/* Grade Modal */}
      <ModalDialog open={Boolean(gradingSub)} onClose={() => setGradingSub(null)} title={`Grade submission: ${gradingSub?.studentName || ''}`}>
        <form onSubmit={handleGradeSubmission} className="space-y-4">
          <div>
            <FieldLabel required>Score</FieldLabel>
            <input required type="number" step="0.01" className={inputClassName} style={inputStyle} value={gradeForm.score} onChange={(e) => setGradeForm({ ...gradeForm, score: e.target.value })} />
          </div>
          <div>
            <FieldLabel>Feedback</FieldLabel>
            <textarea rows={3} className={inputClassName} style={inputStyle} value={gradeForm.feedback} onChange={(e) => setGradeForm({ ...gradeForm, feedback: e.target.value })} />
          </div>
          <button type="submit" className="w-full py-2.5 rounded-lg text-sm font-semibold text-white cursor-pointer" style={{ backgroundColor: 'var(--brand-primary)' }}>
            Save grade &amp; feedback
          </button>
        </form>
      </ModalDialog>
    </PortalShell>
  );
};
