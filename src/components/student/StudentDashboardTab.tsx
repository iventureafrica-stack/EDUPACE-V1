import React from 'react';
import {
  ArrowRight,
  BookOpen,
  Calendar,
  CalendarCheck,
  ClipboardList,
  GraduationCap,
  Inbox,
  Megaphone,
  MessageSquare,
  Sparkles,
  Target,
  Wallet,
} from 'lucide-react';
import { EmptyState, MetricTile, SectionHeader } from '../UiPrimitives';
import { formatDate, formatMoney } from '../../lib/format';
import type { Institution, UserProfile } from '../../types';
import type { StudentDashboardData } from './types';

interface StudentDashboardTabProps {
  institution: Institution;
  user: UserProfile;
  data: StudentDashboardData;
  onNavigate: (tab: string) => void;
  onOpenSubject: (subjectId: string) => void;
  onAskTeacher: (teacherId: string, subjectName?: string) => void;
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export const StudentDashboardTab: React.FC<StudentDashboardTabProps> = ({
  institution,
  user,
  data,
  onNavigate,
  onOpenSubject,
  onAskTeacher,
}) => {
  const displayName = user.bioData?.preferredName || user.fullName.split(' ')[0] || 'Learner';
  const todayDay = WEEKDAYS[new Date().getDay()];
  const todaySchedule = data.timetable.filter((t) => t.dayOfWeek === todayDay);
  const displaySchedule = todaySchedule.length > 0 ? todaySchedule : data.timetable.slice(0, 4);

  const outstandingAssignments = data.assignments.filter(
    (a) => !a.mySubmission || a.mySubmission.status === 'draft' || a.mySubmission.status === 'resubmit_requested',
  );
  const activeGoals = data.paceGoals.filter((g) => g.completionStatus !== 'verified');
  const recentResults = data.results.slice(0, 4);

  return (
    <div className="space-y-8 min-w-0">
      <SectionHeader
        title={`Welcome back, ${displayName}`}
        subtitle={
          user.studentNumber
            ? `Student ID ${user.studentNumber} · ${institution.name}. All summaries come solely from your verified academic records.`
            : `${institution.name} · Your personalized learning dashboard from admission to graduation.`
        }
        action={
          <div className="flex flex-wrap items-center gap-2">
            {data.aiTutorEnabled && (
              <button
                type="button"
                onClick={() => onNavigate('tutor')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer"
                style={{ backgroundColor: 'var(--brand-primary)' }}
              >
                <Sparkles className="w-3.5 h-3.5" />
                Guided AI tutor
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('inbox')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border cursor-pointer"
              style={{
                borderColor: 'var(--brand-border)',
                backgroundColor: 'var(--brand-surface)',
                color: 'var(--brand-text)',
              }}
            >
              <Inbox className="w-3.5 h-3.5" />
              Inbox
              {data.unreadMessagesCount > 0 && (
                <span className="font-bold tabular-nums" style={{ color: 'var(--brand-primary)' }}>
                  ({data.unreadMessagesCount})
                </span>
              )}
            </button>
          </div>
        }
      />

      {/* Top KPI summary row (Progress, Attendance, Assignments, Personal Fee Balance) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricTile
          label="Learning progress"
          value={
            data.progressSummary.avgScorePct !== null
              ? `${data.progressSummary.avgScorePct}%`
              : `${data.progressSummary.verifiedGoals}/${data.progressSummary.totalGoals}`
          }
          detail={`${data.progressSummary.verifiedGoals} of ${data.progressSummary.totalGoals} PACE goals verified`}
        />
        <MetricTile
          label="Attendance rate"
          value={data.attendanceSummary.ratePct !== null ? `${data.attendanceSummary.ratePct}%` : '—'}
          detail={
            data.attendanceSummary.total > 0
              ? `${data.attendanceSummary.present} present · ${data.attendanceSummary.late} late · ${data.attendanceSummary.absent} absent`
              : 'No attendance recorded yet'
          }
        />
        <MetricTile
          label="Outstanding work"
          value={outstandingAssignments.length}
          detail={`${data.progressSummary.completedAssignments} submitted or graded`}
        />
        <MetricTile
          label="Personal fee balance"
          value={formatMoney(data.feeSummary.outstandingMinor, institution.currency)}
          detail="Read-only verified statement"
        />
      </div>

      {/* Main Two-Column Asymmetric Dashboard Layout */}
      <div className="grid grid-cols-1 xl:grid-cols-[1.45fr_1fr] gap-6 items-start min-w-0">
        {/* Left Column */}
        <div className="space-y-6 min-w-0">
          {/* 1. Today's Learning Objectives */}
          <section
            className="p-5 sm:p-6 rounded-2xl space-y-4 min-w-0"
            style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Target className="w-4 h-4 shrink-0" style={{ color: 'var(--brand-primary)' }} />
                <h3 className="text-sm font-bold truncate" style={{ color: 'var(--brand-text)' }}>
                  Today’s learning objectives
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('subjects')}
                className="text-xs font-semibold cursor-pointer shrink-0 hover:underline"
                style={{ color: 'var(--brand-primary)' }}
              >
                All subjects
              </button>
            </div>
            {data.todayObjectives.length === 0 ? (
              <p className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>
                Published lesson objectives from your assigned teachers will appear here.
              </p>
            ) : (
              <div className="divide-y" style={{ borderColor: 'var(--brand-border)' }}>
                {data.todayObjectives.slice(0, 3).map((obj) => (
                  <div key={obj.id} className="py-3 first:pt-0 last:pb-0 space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold" style={{ color: 'var(--brand-primary)' }}>
                        {obj.subjectName} · {obj.weekLabel}
                      </span>
                      <button
                        type="button"
                        onClick={() => onOpenSubject(obj.subjectId)}
                        className="text-xs font-medium underline cursor-pointer"
                        style={{ color: 'var(--brand-text-muted)' }}
                      >
                        Open workspace
                      </button>
                    </div>
                    <div className="text-sm font-semibold break-words" style={{ color: 'var(--brand-text)' }}>
                      {obj.title}
                    </div>
                    <ul className="list-disc pl-5 text-xs space-y-1" style={{ color: 'var(--brand-text-muted)' }}>
                      {obj.objectives.slice(0, 3).map((line, i) => (
                        <li key={i} className="break-words">
                          {line}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 2. Enrolled Subjects Grid */}
          <section
            className="p-5 sm:p-6 rounded-2xl space-y-4 min-w-0"
            style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 shrink-0" style={{ color: 'var(--brand-primary)' }} />
                <h3 className="text-sm font-bold" style={{ color: 'var(--brand-text)' }}>
                  My subjects ({data.subjects.length})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('subjects')}
                className="text-xs font-semibold cursor-pointer hover:underline"
                style={{ color: 'var(--brand-primary)' }}
              >
                Open catalogue
              </button>
            </div>
            {data.subjects.length === 0 ? (
              <EmptyState
                title="No subjects allocated yet"
                description="Once your class registrar allocates subjects to your class, each workspace appears here."
              />
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {data.subjects.slice(0, 6).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => onOpenSubject(s.subjectId)}
                    className="p-4 rounded-xl text-left transition-colors cursor-pointer group min-w-0"
                    style={{
                      backgroundColor: 'var(--brand-surface-alt)',
                      border: '1px solid var(--brand-border)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] font-mono" style={{ color: 'var(--brand-text-muted)' }}>
                      <span className="truncate">{s.subjectCode} · {s.academicLevel}</span>
                      <ArrowRight className="w-3.5 h-3.5 shrink-0 transition-transform group-hover:translate-x-0.5" style={{ color: 'var(--brand-primary)' }} />
                    </div>
                    <div className="text-sm font-bold mt-1 break-words" style={{ color: 'var(--brand-text)' }}>
                      {s.subjectName}
                    </div>
                    <div className="text-xs mt-1.5 break-words" style={{ color: 'var(--brand-text-muted)' }}>
                      {s.teacherName} · {s.publishedMaterialsCount} materials · {s.goalsCount} goals
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* 3. Active Digital PACE Goals */}
          <section
            className="p-5 sm:p-6 rounded-2xl space-y-4 min-w-0"
            style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ClipboardList className="w-4 h-4 shrink-0" style={{ color: 'var(--brand-primary)' }} />
                <h3 className="text-sm font-bold" style={{ color: 'var(--brand-text)' }}>
                  Current PACE goal cards
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('pace-goals')}
                className="text-xs font-semibold cursor-pointer hover:underline"
                style={{ color: 'var(--brand-primary)' }}
              >
                Manage goals
              </button>
            </div>
            {activeGoals.length === 0 ? (
              <p className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>
                No active PACE goal cards right now. Create a goal card with your daily target to begin tracking.
              </p>
            ) : (
              <div className="space-y-3">
                {activeGoals.slice(0, 3).map((g) => (
                  <div
                    key={g.id}
                    className="p-4 rounded-xl space-y-1.5 min-w-0"
                    style={{
                      backgroundColor: 'var(--brand-surface-alt)',
                      border: '1px solid var(--brand-border)',
                    }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold break-words" style={{ color: 'var(--brand-primary)' }}>
                        {g.subjectName} · {g.paceIdentifier}
                      </span>
                      <span className="text-[11px] font-semibold capitalize" style={{ color: 'var(--brand-text-muted)' }}>
                        {g.completionStatus.replace(/_/g, ' ')} · {g.workMode}
                      </span>
                    </div>
                    <div className="text-sm font-semibold break-words" style={{ color: 'var(--brand-text)' }}>
                      {g.dailyTarget}
                    </div>
                    <div className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>
                      Current: {g.currentPageOrActivity} · Due {formatDate(g.expectedCompletionDate)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 4. Outstanding Assignments & Upcoming Assessments */}
          <section
            className="p-5 sm:p-6 rounded-2xl space-y-4 min-w-0"
            style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <GraduationCap className="w-4 h-4 shrink-0" style={{ color: 'var(--brand-primary)' }} />
                <h3 className="text-sm font-bold" style={{ color: 'var(--brand-text)' }}>
                  Assignments & upcoming deadlines
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('subjects')}
                className="text-xs font-semibold cursor-pointer hover:underline"
                style={{ color: 'var(--brand-primary)' }}
              >
                Open work
              </button>
            </div>
            {outstandingAssignments.length === 0 ? (
              <p className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>
                You are caught up on all published assignments.
              </p>
            ) : (
              <div className="divide-y" style={{ borderColor: 'var(--brand-border)' }}>
                {outstandingAssignments.slice(0, 4).map((a) => (
                  <div key={a.id} className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2 min-w-0">
                    <div className="min-w-0">
                      <div className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>
                        {a.subjectName} · Supervisor: {a.teacherName}
                      </div>
                      <div className="text-sm font-semibold break-words" style={{ color: 'var(--brand-text)' }}>
                        {a.title}
                      </div>
                    </div>
                    <div className="text-xs font-semibold tabular-nums shrink-0" style={{ color: 'var(--brand-primary)' }}>
                      Due {formatDate(a.dueDate)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right Column */}
        <div className="space-y-6 min-w-0">
          {/* 5. Today's Timetable / Schedule */}
          <section
            className="p-5 sm:p-6 rounded-2xl space-y-4 min-w-0"
            style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 shrink-0" style={{ color: 'var(--brand-primary)' }} />
                <h3 className="text-sm font-bold" style={{ color: 'var(--brand-text)' }}>
                  {todaySchedule.length > 0 ? `Today’s timetable (${todayDay})` : 'Weekly schedule preview'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('calendar')}
                className="text-xs font-semibold cursor-pointer hover:underline"
                style={{ color: 'var(--brand-primary)' }}
              >
                Full view
              </button>
            </div>
            {displaySchedule.length === 0 ? (
              <p className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>
                Your timetable appears once published by the school administration.
              </p>
            ) : (
              <div className="space-y-2">
                {displaySchedule.map((slot) => (
                  <div
                    key={slot.id}
                    className="p-3 rounded-xl flex items-start justify-between gap-3 text-xs"
                    style={{ backgroundColor: 'var(--brand-surface-alt)', border: '1px solid var(--brand-border)' }}
                  >
                    <div className="min-w-0">
                      <div className="font-semibold break-words" style={{ color: 'var(--brand-text)' }}>
                        {slot.subjectName}
                      </div>
                      <div style={{ color: 'var(--brand-text-muted)' }}>
                        {slot.dayOfWeek} · {slot.room || 'Learning Centre'}
                      </div>
                    </div>
                    <span className="font-semibold tabular-nums shrink-0" style={{ color: 'var(--brand-primary)' }}>
                      {slot.startTime}–{slot.endTime}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 6. Recent Published Results */}
          <section
            className="p-5 sm:p-6 rounded-2xl space-y-4 min-w-0"
            style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CalendarCheck className="w-4 h-4 shrink-0" style={{ color: 'var(--brand-primary)' }} />
                <h3 className="text-sm font-bold" style={{ color: 'var(--brand-text)' }}>
                  Recent published results
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('records')}
                className="text-xs font-semibold cursor-pointer hover:underline"
                style={{ color: 'var(--brand-primary)' }}
              >
                Transcript
              </button>
            </div>
            {recentResults.length === 0 ? (
              <p className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>
                Only verified, published assessment results appear here.
              </p>
            ) : (
              <div className="divide-y" style={{ borderColor: 'var(--brand-border)' }}>
                {recentResults.map((r) => (
                  <div key={r.id} className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <div className="font-semibold break-words" style={{ color: 'var(--brand-text)' }}>
                        {r.subjectName}
                      </div>
                      <div className="truncate" style={{ color: 'var(--brand-text-muted)' }}>
                        {r.title} · {r.termName}
                      </div>
                    </div>
                    <div className="text-right font-bold tabular-nums shrink-0" style={{ color: 'var(--brand-primary)' }}>
                      {r.score}/{r.maxScore}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 7. Quick Ask My Teacher / Supervisor */}
          <section
            className="p-5 sm:p-6 rounded-2xl space-y-3 min-w-0"
            style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}
          >
            <div className="flex items-center gap-2">
              <MessageSquare className="w-4 h-4 shrink-0" style={{ color: 'var(--brand-primary)' }} />
              <h3 className="text-sm font-bold" style={{ color: 'var(--brand-text)' }}>
                Ask my teacher or supervisor
              </h3>
            </div>
            {data.supervisors.length === 0 ? (
              <p className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>
                Assigned supervisors appear here once your classes are configured.
              </p>
            ) : (
              <div className="space-y-2">
                {data.supervisors.slice(0, 3).map((sup) => (
                  <div
                    key={sup.id}
                    className="flex items-center justify-between gap-2 p-3 rounded-xl text-xs"
                    style={{ backgroundColor: 'var(--brand-surface-alt)', border: '1px solid var(--brand-border)' }}
                  >
                    <div className="min-w-0">
                      <div className="font-semibold truncate" style={{ color: 'var(--brand-text)' }}>
                        {sup.fullName}
                      </div>
                      <div className="truncate" style={{ color: 'var(--brand-text-muted)' }}>
                        {sup.subjectName}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onAskTeacher(sup.id, sup.subjectName)}
                      className="px-3 py-1.5 rounded-lg font-semibold text-white cursor-pointer shrink-0"
                      style={{ backgroundColor: 'var(--brand-primary)' }}
                    >
                      Message
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 8. School Announcements */}
          <section
            className="p-5 sm:p-6 rounded-2xl space-y-3 min-w-0"
            style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Megaphone className="w-4 h-4 shrink-0" style={{ color: 'var(--brand-primary)' }} />
                <h3 className="text-sm font-bold" style={{ color: 'var(--brand-text)' }}>
                  Announcements
                </h3>
              </div>
            </div>
            {data.notices.length === 0 ? (
              <p className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>
                No school announcements published right now.
              </p>
            ) : (
              <div className="space-y-3">
                {data.notices.slice(0, 3).map((n) => (
                  <div key={n.id} className="text-xs space-y-1">
                    <div className="font-semibold break-words" style={{ color: 'var(--brand-text)' }}>
                      {n.title}
                    </div>
                    <p className="break-words" style={{ color: 'var(--brand-text-muted)' }}>
                      {n.body}
                    </p>
                    <div className="text-[11px]" style={{ color: 'var(--brand-text-muted)' }}>
                      {formatDate(n.createdAt)} · {n.authorName}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 9. Read-only Fee Snapshot Link */}
          <button
            type="button"
            onClick={() => onNavigate('fees')}
            className="w-full p-4 rounded-2xl flex items-center justify-between gap-3 text-left cursor-pointer"
            style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Wallet className="w-4 h-4 shrink-0" style={{ color: 'var(--brand-primary)' }} />
              <div className="min-w-0">
                <div className="text-xs font-bold" style={{ color: 'var(--brand-text)' }}>
                  Personal financial statement
                </div>
                <div className="text-[11px]" style={{ color: 'var(--brand-text-muted)' }}>
                  View verified receipts & due dates (read-only)
                </div>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 shrink-0" style={{ color: 'var(--brand-primary)' }} />
          </button>
        </div>
      </div>
    </div>
  );
};
