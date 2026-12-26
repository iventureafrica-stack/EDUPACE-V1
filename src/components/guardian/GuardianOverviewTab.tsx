import React from 'react';
import {
  ArrowRight,
  BookOpen,
  Calendar,
  CreditCard,
  Mail,
  Megaphone,
  UserCheck,
} from 'lucide-react';
import { EmptyState, MetricTile } from '../UiPrimitives';
import { formatDate, formatMoney } from '../../lib/format';
import type { Notice } from '../../types';
import type { GuardianChildOverview, GuardianChildSummary } from './types';

interface GuardianOverviewTabProps {
  currency: string;
  childrenList: GuardianChildSummary[];
  activeChild: GuardianChildOverview | null;
  unreadMessagesCount: number;
  notices: Notice[];
  onNavigate: (tab: string) => void;
}

export const GuardianOverviewTab: React.FC<GuardianOverviewTabProps> = ({
  currency,
  childrenList,
  activeChild,
  unreadMessagesCount,
  notices,
  onNavigate,
}) => {
  if (childrenList.length === 0 || !activeChild) {
    return (
      <div className="space-y-[34px]">
        <EmptyState
          title="No verified children linked yet"
          description="Request a link to your child using a school-issued invitation code or admission reference. A registrar will review and verify the relationship before records appear."
          action={
            <button
              type="button"
              onClick={() => onNavigate('children')}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl text-sm font-semibold text-white cursor-pointer min-h-[44px]"
              style={{ backgroundColor: 'var(--brand-primary)' }}
            >
              Manage child link requests
              <ArrowRight className="w-4 h-4" />
            </button>
          }
        />

        {notices.length > 0 && (
          <section className="space-y-[13px]">
            <h3 className="text-base font-bold" style={{ color: 'var(--brand-text)' }}>
              School announcements
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-[21px]">
              {notices.slice(0, 4).map((n) => (
                <div
                  key={n.id}
                  className="p-[21px] rounded-2xl border"
                  style={{
                    backgroundColor: 'var(--brand-surface)',
                    borderColor: 'var(--brand-border)',
                  }}
                >
                  <div className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>
                    {formatDate(n.createdAt)} · {n.authorName}
                  </div>
                  <div className="text-sm font-bold mt-1" style={{ color: 'var(--brand-text)' }}>
                    {n.title}
                  </div>
                  <p className="text-sm mt-1.5 leading-relaxed" style={{ color: 'var(--brand-text-muted)' }}>
                    {n.body}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    );
  }

  const publishedAvgPct =
    activeChild.results.length > 0
      ? Math.round(
          activeChild.results.reduce(
            (sum, r) => sum + (r.maxScore > 0 ? (r.score / r.maxScore) * 100 : 0),
            0,
          ) / activeChild.results.length,
        )
      : null;

  const upcomingAssignments = activeChild.assignments.slice(0, 4);
  const upcomingEvents = activeChild.calendarEvents.slice(0, 4);

  return (
    <div className="space-y-[34px]">
      {/* Calm Key Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-[21px]">
        <MetricTile
          label="Attendance rate"
          value={
            activeChild.attendanceSummary.ratePct !== null
              ? `${activeChild.attendanceSummary.ratePct}%`
              : '—'
          }
          detail={`${activeChild.attendanceSummary.present} present · ${activeChild.attendanceSummary.absent} absent`}
        />
        <MetricTile
          label="Published average"
          value={publishedAvgPct !== null ? `${publishedAvgPct}%` : '—'}
          detail={`${activeChild.results.length} published result${activeChild.results.length === 1 ? '' : 's'}`}
        />
        <MetricTile
          label="Verified balance due"
          value={formatMoney(activeChild.feeSummary.outstandingMinor, currency)}
          detail={
            activeChild.feeSummary.pendingMinor > 0
              ? `${formatMoney(activeChild.feeSummary.pendingMinor, currency)} pending review`
              : 'All posted payments verified'
          }
        />
        <MetricTile
          label="Unread messages"
          value={unreadMessagesCount}
          detail={unreadMessagesCount > 0 ? 'Waiting in School Inbox' : 'Inbox up to date'}
        />
      </div>

      {/* Golden Ratio 62:38 Primary / Supporting Split */}
      <div className="grid grid-cols-1 xl:grid-cols-[1.618fr_1fr] gap-[34px] items-start">
        {/* Primary Column (62%) */}
        <div className="space-y-[21px] min-w-0">
          <div
            className="p-5 sm:p-[34px] rounded-2xl border space-y-[21px]"
            style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-border)' }}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b" style={{ borderColor: 'var(--brand-border)' }}>
              <div>
                <h2 className="text-lg font-bold" style={{ color: 'var(--brand-text)' }}>
                  {activeChild.child.fullName} — Recent progress
                </h2>
                <p className="text-xs sm:text-sm mt-0.5" style={{ color: 'var(--brand-text-muted)' }}>
                  {activeChild.child.studentNumber || 'Verified learner'} ·{' '}
                  {activeChild.child.classNames.join(', ') || 'Class unassigned'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('academics')}
                className="text-xs sm:text-sm font-semibold underline cursor-pointer self-start sm:self-auto"
                style={{ color: 'var(--brand-primary)' }}
              >
                Open academics
              </button>
            </div>

            {activeChild.results.length === 0 ? (
              <p className="text-sm" style={{ color: 'var(--brand-text-muted)' }}>
                No published assessment results yet for this child.
              </p>
            ) : (
              <ul className="divide-y" style={{ borderColor: 'var(--brand-border)' }}>
                {activeChild.results.slice(0, 5).map((r) => (
                  <li key={r.id} className="py-3.5 flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold break-words" style={{ color: 'var(--brand-text)' }}>
                        {r.subjectName} — {r.title}
                      </div>
                      <div className="text-xs mt-0.5" style={{ color: 'var(--brand-text-muted)' }}>
                        {r.termName}
                        {r.gradeLabel ? ` · ${r.gradeLabel}` : ''}
                      </div>
                    </div>
                    <div className="text-sm font-bold tabular-nums shrink-0" style={{ color: 'var(--brand-primary-deep)' }}>
                      {r.score}/{r.maxScore}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div
            className="p-5 sm:p-[34px] rounded-2xl border space-y-[21px]"
            style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-border)' }}
          >
            <div className="flex items-center justify-between gap-2 pb-4 border-b" style={{ borderColor: 'var(--brand-border)' }}>
              <h2 className="text-lg font-bold" style={{ color: 'var(--brand-text)' }}>
                Assignments &amp; learning deadlines
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('learning')}
                className="text-xs sm:text-sm font-semibold underline cursor-pointer shrink-0"
                style={{ color: 'var(--brand-primary)' }}
              >
                View all
              </button>
            </div>
            {upcomingAssignments.length === 0 ? (
              <p className="text-sm" style={{ color: 'var(--brand-text-muted)' }}>
                No published assignments right now.
              </p>
            ) : (
              <ul className="divide-y" style={{ borderColor: 'var(--brand-border)' }}>
                {upcomingAssignments.map((a) => (
                  <li key={a.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold break-words" style={{ color: 'var(--brand-text)' }}>
                        {a.title}
                      </div>
                      <div className="text-xs mt-0.5" style={{ color: 'var(--brand-text-muted)' }}>
                        {a.subjectName} · Due {formatDate(a.dueDate)}
                      </div>
                    </div>
                    <span
                      className="text-xs font-semibold shrink-0"
                      style={{ color: a.childSubmission ? 'var(--brand-primary)' : 'var(--brand-text-muted)' }}
                    >
                      {a.childSubmission ? a.childSubmission.status : 'Not submitted yet'}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Supporting Column (38%) */}
        <div className="space-y-[21px] min-w-0">
          {/* Quick Actions */}
          <div
            className="p-5 sm:p-[21px] rounded-2xl border space-y-3"
            style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-border)' }}
          >
            <h3 className="text-sm font-bold" style={{ color: 'var(--brand-text)' }}>
              Quick actions
            </h3>
            <div className="divide-y" style={{ borderColor: 'var(--brand-border)' }}>
              {[
                { id: 'attendance', label: 'Submit absence explanation', icon: UserCheck },
                { id: 'fees', label: 'View invoices & receipts', icon: CreditCard },
                { id: 'inbox', label: 'Message child’s teacher', icon: Mail },
                { id: 'appointments', label: 'Book parent-teacher meeting', icon: Calendar },
                { id: 'academics', label: 'Review subject PACE goals', icon: BookOpen },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onNavigate(item.id)}
                    className="w-full py-3 flex items-center justify-between gap-3 text-left text-sm font-medium hover:text-[var(--brand-primary)] transition-colors cursor-pointer min-h-[44px]"
                    style={{ color: 'var(--brand-text)' }}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon className="w-4 h-4 shrink-0" style={{ color: 'var(--brand-primary)' }} />
                      <span className="truncate">{item.label}</span>
                    </span>
                    <ArrowRight className="w-4 h-4 shrink-0" style={{ color: 'var(--brand-text-muted)' }} />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Upcoming Events */}
          <div
            className="p-5 sm:p-[21px] rounded-2xl border space-y-3"
            style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-border)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold" style={{ color: 'var(--brand-text)' }}>
                Upcoming school calendar
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('calendar')}
                className="text-xs font-semibold underline cursor-pointer"
                style={{ color: 'var(--brand-primary)' }}
              >
                Calendar
              </button>
            </div>
            {upcomingEvents.length === 0 ? (
              <p className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>
                No upcoming school events posted.
              </p>
            ) : (
              <ul className="divide-y" style={{ borderColor: 'var(--brand-border)' }}>
                {upcomingEvents.map((ev) => (
                  <li key={ev.id} className="py-2.5">
                    <div className="text-xs font-semibold" style={{ color: 'var(--brand-primary)' }}>
                      {formatDate(ev.date)} · {ev.category}
                    </div>
                    <div className="text-sm font-semibold mt-0.5" style={{ color: 'var(--brand-text)' }}>
                      {ev.title}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* School Notices */}
          <div
            className="p-5 sm:p-[21px] rounded-2xl border space-y-3"
            style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-border)' }}
          >
            <h3 className="text-sm font-bold flex items-center gap-2" style={{ color: 'var(--brand-text)' }}>
              <Megaphone className="w-4 h-4" style={{ color: 'var(--brand-primary)' }} />
              School notices
            </h3>
            {notices.length === 0 ? (
              <p className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>
                No announcements for guardians yet.
              </p>
            ) : (
              <ul className="divide-y" style={{ borderColor: 'var(--brand-border)' }}>
                {notices.slice(0, 3).map((n) => (
                  <li key={n.id} className="py-2.5">
                    <div className="text-sm font-semibold" style={{ color: 'var(--brand-text)' }}>
                      {n.title}
                    </div>
                    <div className="text-xs mt-1 leading-relaxed" style={{ color: 'var(--brand-text-muted)' }}>
                      {n.body}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
