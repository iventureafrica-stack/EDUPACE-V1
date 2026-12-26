import React, { useState } from 'react';
import { Calendar, Clock, Plus } from 'lucide-react';
import {
  EmptyState,
  FieldLabel,
  InlineAlert,
  MetricTile,
  ModalDialog,
  SectionHeader,
  inputClassName,
  inputStyle,
} from '../UiPrimitives';
import { apiRequest } from '../../lib/api';
import { formatDate } from '../../lib/format';
import type { GuardianChildOverview } from './types';

interface GuardianAttendanceCalendarTabProps {
  mode: 'attendance' | 'calendar';
  activeChild: GuardianChildOverview | null;
  onRefresh: () => Promise<void>;
}

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];

export const GuardianAttendanceCalendarTab: React.FC<GuardianAttendanceCalendarTabProps> = ({
  mode,
  activeChild,
  onRefresh,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [form, setForm] = useState({
    date: new Date().toISOString().slice(0, 10),
    type: 'Absence Explanation' as 'Absence Explanation' | 'Correction Request',
    requestedStatus: 'Excused' as 'Present' | 'Late' | 'Excused',
    reason: '',
  });

  if (!activeChild) {
    return (
      <EmptyState
        title="No verified child selected"
        description="Select a verified linked child to inspect attendance history, timetable, and school calendar events."
      />
    );
  }

  const handleSubmitExplanation = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      await apiRequest('/api/guardian/attendance-explanations', {
        method: 'POST',
        body: JSON.stringify({
          studentId: activeChild.child.id,
          ...form,
        }),
      });
      setModalOpen(false);
      setForm({
        date: new Date().toISOString().slice(0, 10),
        type: 'Absence Explanation',
        requestedStatus: 'Excused',
        reason: '',
      });
      setFeedback({
        type: 'success',
        text: 'Submitted for staff review. Official attendance records change only after school approval.',
      });
      await onRefresh();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to submit request.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (mode === 'attendance') {
    const s = activeChild.attendanceSummary;
    return (
      <div className="space-y-[34px]">
        <SectionHeader
          title={`Attendance — ${activeChild.child.fullName}`}
          subtitle="Daily attendance history, percentages, and absence explanation requests."
          action={
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-white cursor-pointer min-h-[40px]"
              style={{ backgroundColor: 'var(--brand-primary)' }}
            >
              <Plus className="w-4 h-4" />
              Explain absence / request review
            </button>
          }
        />

        {feedback && (
          <InlineAlert type={feedback.type} message={feedback.text} onDismiss={() => setFeedback(null)} />
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-[21px]">
          <MetricTile label="Attendance rate" value={s.ratePct !== null ? `${s.ratePct}%` : '—'} detail={`${s.total} recorded days`} />
          <MetricTile label="Present" value={s.present} />
          <MetricTile label="Late" value={s.late} />
          <MetricTile label="Absent / Excused" value={`${s.absent} / ${s.excused}`} />
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-[1.618fr_1fr] gap-[34px] items-start">
          {/* Daily History */}
          <div
            className="rounded-2xl border p-5 sm:p-[34px] space-y-4"
            style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-border)' }}
          >
            <h3 className="text-base font-bold" style={{ color: 'var(--brand-text)' }}>
              Daily attendance log
            </h3>
            {activeChild.attendance.length === 0 ? (
              <p className="text-sm" style={{ color: 'var(--brand-text-muted)' }}>
                No attendance entries recorded yet.
              </p>
            ) : (
              <ul className="divide-y" style={{ borderColor: 'var(--brand-border)' }}>
                {activeChild.attendance.map((a) => (
                  <li key={a.id} className="py-3 flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold tabular-nums" style={{ color: 'var(--brand-text)' }}>
                        {formatDate(a.date)}
                      </div>
                      {a.note && (
                        <div className="text-xs mt-0.5 break-words" style={{ color: 'var(--brand-text-muted)' }}>
                          {a.note}
                        </div>
                      )}
                    </div>
                    <span
                      className="text-xs font-bold shrink-0"
                      style={{
                        color:
                          a.status === 'Present'
                            ? '#166534'
                            : a.status === 'Absent'
                              ? '#991B1B'
                              : 'var(--brand-primary)',
                      }}
                    >
                      {a.status}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Submitted Explanations */}
          <div
            className="rounded-2xl border p-5 sm:p-[21px] space-y-4"
            style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-border)' }}
          >
            <h3 className="text-base font-bold" style={{ color: 'var(--brand-text)' }}>
              Your submitted explanations
            </h3>
            {activeChild.attendanceExplanations.length === 0 ? (
              <p className="text-xs leading-relaxed" style={{ color: 'var(--brand-text-muted)' }}>
                No absence explanations or correction requests submitted yet.
              </p>
            ) : (
              <ul className="divide-y" style={{ borderColor: 'var(--brand-border)' }}>
                {activeChild.attendanceExplanations.map((ex) => (
                  <li key={ex.id} className="py-3 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold tabular-nums">{formatDate(ex.date)}</span>
                      <span className="text-xs font-semibold" style={{ color: 'var(--brand-primary)' }}>
                        {ex.status}
                      </span>
                    </div>
                    <div className="text-xs font-medium" style={{ color: 'var(--brand-text-muted)' }}>
                      {ex.type} · Requested: {ex.requestedStatus}
                    </div>
                    <p className="text-xs leading-relaxed" style={{ color: 'var(--brand-text)' }}>
                      {ex.reason}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <ModalDialog
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          title="Absence explanation / correction request"
          subtitle="Staff must review every submission before official attendance records change."
        >
          <form onSubmit={handleSubmitExplanation} className="space-y-4">
            <div>
              <FieldLabel htmlFor="att-date" required>Date</FieldLabel>
              <input
                id="att-date"
                required
                type="date"
                className={inputClassName}
                style={inputStyle}
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <FieldLabel htmlFor="att-type">Request type</FieldLabel>
                <select
                  id="att-type"
                  className={inputClassName}
                  style={inputStyle}
                  value={form.type}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      type: e.target.value as 'Absence Explanation' | 'Correction Request',
                    })
                  }
                >
                  <option>Absence Explanation</option>
                  <option>Correction Request</option>
                </select>
              </div>
              <div>
                <FieldLabel htmlFor="att-status">Requested status</FieldLabel>
                <select
                  id="att-status"
                  className={inputClassName}
                  style={inputStyle}
                  value={form.requestedStatus}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      requestedStatus: e.target.value as 'Present' | 'Late' | 'Excused',
                    })
                  }
                >
                  <option>Excused</option>
                  <option>Present</option>
                  <option>Late</option>
                </select>
              </div>
            </div>
            <div>
              <FieldLabel htmlFor="att-reason" required>Explanation / supporting details</FieldLabel>
              <textarea
                id="att-reason"
                required
                rows={4}
                className={inputClassName}
                style={inputStyle}
                value={form.reason}
                onChange={(e) => setForm({ ...form, reason: e.target.value })}
                placeholder="Explain the absence or attendance discrepancy clearly…"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-xl text-sm font-semibold text-white cursor-pointer disabled:opacity-60 min-h-[44px]"
              style={{ backgroundColor: 'var(--brand-primary)' }}
            >
              {submitting ? 'Submitting…' : 'Submit for staff review'}
            </button>
          </form>
        </ModalDialog>
      </div>
    );
  }

  // Timetable & Calendar View
  return (
    <div className="space-y-[34px]">
      <SectionHeader
        title={`Timetable & School Calendar — ${activeChild.child.fullName}`}
        subtitle="Weekly lessons, upcoming assessments, school events, and holidays."
      />

      <div className="grid grid-cols-1 xl:grid-cols-[1.618fr_1fr] gap-[34px] items-start">
        <div className="space-y-[13px] min-w-0">
          <h3 className="text-base font-bold flex items-center gap-2" style={{ color: 'var(--brand-text)' }}>
            <Clock className="w-4 h-4" style={{ color: 'var(--brand-primary)' }} />
            Weekly lesson timetable
          </h3>
          {activeChild.timetable.length === 0 ? (
            <EmptyState
              title="No timetable entries yet"
              description="Class timetable slots will appear here once published by the school."
            />
          ) : (
            <div className="space-y-[13px]">
              {DAYS.map((day) => {
                const slots = activeChild.timetable
                  .filter((t) => t.dayOfWeek.toLowerCase().startsWith(day.slice(0, 3).toLowerCase()))
                  .sort((a, b) => a.startTime.localeCompare(b.startTime));
                if (slots.length === 0) return null;
                return (
                  <div
                    key={day}
                    className="rounded-2xl border p-5 space-y-3"
                    style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-border)' }}
                  >
                    <h4 className="text-sm font-bold" style={{ color: 'var(--brand-primary-deep)' }}>
                      {day}
                    </h4>
                    <ul className="divide-y" style={{ borderColor: 'var(--brand-border)' }}>
                      {slots.map((slot) => (
                        <li key={slot.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                          <div className="text-sm font-semibold">{slot.subjectName}</div>
                          <div className="text-xs tabular-nums" style={{ color: 'var(--brand-text-muted)' }}>
                            {slot.startTime}–{slot.endTime}
                            {slot.room ? ` · ${slot.room}` : ''}
                            {slot.teacherName ? ` · ${slot.teacherName}` : ''}
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="space-y-[13px] min-w-0">
          <h3 className="text-base font-bold flex items-center gap-2" style={{ color: 'var(--brand-text)' }}>
            <Calendar className="w-4 h-4" style={{ color: 'var(--brand-primary)' }} />
            School events &amp; holidays
          </h3>
          {activeChild.calendarEvents.length === 0 ? (
            <EmptyState
              title="No calendar events posted"
              description="Term dates, assessments, and holidays will appear here."
            />
          ) : (
            <div className="space-y-[13px]">
              {activeChild.calendarEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="p-5 rounded-2xl border space-y-1.5"
                  style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-border)' }}
                >
                  <div className="text-xs font-bold" style={{ color: 'var(--brand-primary)' }}>
                    {formatDate(ev.date)}
                    {ev.endDate ? ` – ${formatDate(ev.endDate)}` : ''} · {ev.category}
                  </div>
                  <div className="text-sm font-bold" style={{ color: 'var(--brand-text)' }}>
                    {ev.title}
                  </div>
                  <p className="text-xs leading-relaxed" style={{ color: 'var(--brand-text-muted)' }}>
                    {ev.description}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
