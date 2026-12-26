import React, { useCallback, useEffect, useState } from 'react';
import { Calendar, CalendarCheck, Send } from 'lucide-react';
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
import type { AttendanceCorrectionRequest, AttendanceRecord } from '../../types';
import type { StudentAssignmentItem, StudentTimetableItem } from './types';

interface StudentCalendarAttendanceTabProps {
  timetable: StudentTimetableItem[];
  assignments: StudentAssignmentItem[];
  attendance: AttendanceRecord[];
  attendanceSummary: {
    total: number;
    present: number;
    absent: number;
    late: number;
    excused: number;
    ratePct: number | null;
  };
  onFeedback: (fb: { type: 'success' | 'error'; text: string }) => void;
}

const DAY_ORDER = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export const StudentCalendarAttendanceTab: React.FC<StudentCalendarAttendanceTabProps> = ({
  timetable,
  assignments,
  attendance,
  attendanceSummary,
  onFeedback,
}) => {
  const [requests, setRequests] = useState<AttendanceCorrectionRequest[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    attendanceRecordId: '',
    date: new Date().toISOString().slice(0, 10),
    requestedStatus: 'Present' as 'Present' | 'Late' | 'Excused',
    reason: '',
  });

  const loadRequests = useCallback(async () => {
    try {
      const res = await apiRequest<{ requests: AttendanceCorrectionRequest[] }>('/api/attendance-corrections');
      setRequests(res.requests);
    } catch {
      // ignore initial failure silently
    }
  }, []);

  useEffect(() => {
    void loadRequests();
  }, [loadRequests]);

  const submitCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.date || !form.reason.trim()) return;
    setSaving(true);
    try {
      await apiRequest('/api/attendance-corrections', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          attendanceRecordId: form.attendanceRecordId || undefined,
        }),
      });
      setModalOpen(false);
      setForm({
        attendanceRecordId: '',
        date: new Date().toISOString().slice(0, 10),
        requestedStatus: 'Present',
        reason: '',
      });
      onFeedback({ type: 'success', text: 'Attendance correction request sent for staff review.' });
      await loadRequests();
    } catch (err) {
      onFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Unable to submit request.' });
    } finally {
      setSaving(false);
    }
  };

  const openCorrectionForRecord = (rec: AttendanceRecord) => {
    setForm({
      attendanceRecordId: rec.id,
      date: rec.date,
      requestedStatus: 'Excused',
      reason: '',
    });
    setModalOpen(true);
  };

  return (
    <div className="space-y-8 min-w-0">
      <SectionHeader
        title="Timetable, deadlines & attendance"
        subtitle="Official attendance records are read-only for students. You may submit a correction request for staff review."
        action={
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer"
            style={{ backgroundColor: 'var(--brand-primary)' }}
          >
            <Send className="w-3.5 h-3.5" />
            Request attendance correction
          </button>
        }
      />

      {/* Weekly Timetable */}
      <section className="space-y-3 min-w-0">
        <div className="flex items-center gap-2 text-sm font-bold" style={{ color: 'var(--brand-text)' }}>
          <Calendar className="w-4 h-4" style={{ color: 'var(--brand-primary)' }} />
          Weekly timetable
        </div>
        {timetable.length === 0 ? (
          <EmptyState
            title="No timetable published yet"
            description="Your weekly periods will appear here once published by your institution."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {DAY_ORDER.map((day) => {
              const slots = timetable
                .filter((t) => t.dayOfWeek === day)
                .sort((a, b) => a.startTime.localeCompare(b.startTime));
              if (slots.length === 0) return null;
              return (
                <div
                  key={day}
                  className="p-4 rounded-2xl space-y-2.5 min-w-0"
                  style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}
                >
                  <div className="text-xs font-bold uppercase tracking-wide" style={{ color: 'var(--brand-primary)' }}>
                    {day}
                  </div>
                  <div className="space-y-2">
                    {slots.map((slot) => (
                      <div
                        key={slot.id}
                        className="p-3 rounded-xl text-xs space-y-0.5"
                        style={{ backgroundColor: 'var(--brand-surface-alt)', border: '1px solid var(--brand-border)' }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold break-words" style={{ color: 'var(--brand-text)' }}>
                            {slot.subjectName}
                          </span>
                          <span className="tabular-nums font-semibold shrink-0" style={{ color: 'var(--brand-primary)' }}>
                            {slot.startTime}–{slot.endTime}
                          </span>
                        </div>
                        <div style={{ color: 'var(--brand-text-muted)' }}>
                          {slot.room || 'Learning Centre'} {slot.teacherName ? `· ${slot.teacherName}` : ''}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Upcoming Assignment Deadlines */}
      <section className="space-y-3 min-w-0">
        <h3 className="text-sm font-bold" style={{ color: 'var(--brand-text)' }}>
          Upcoming assignment deadlines
        </h3>
        {assignments.length === 0 ? (
          <p className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>
            No published assignment deadlines right now.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {assignments.map((a) => (
              <div
                key={a.id}
                className="p-4 rounded-xl flex items-center justify-between gap-3 text-xs"
                style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}
              >
                <div className="min-w-0">
                  <div className="font-bold break-words" style={{ color: 'var(--brand-text)' }}>
                    {a.title}
                  </div>
                  <div style={{ color: 'var(--brand-text-muted)' }}>
                    {a.subjectName} · {a.mySubmission && a.mySubmission.status !== 'draft' ? 'Submitted' : 'Pending'}
                  </div>
                </div>
                <span className="font-semibold tabular-nums shrink-0" style={{ color: 'var(--brand-primary)' }}>
                  Due {formatDate(a.dueDate)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Personal Attendance Record */}
      <section className="space-y-3 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold" style={{ color: 'var(--brand-text)' }}>
            <CalendarCheck className="w-4 h-4" style={{ color: 'var(--brand-primary)' }} />
            Personal attendance history
          </div>
          <span className="text-xs tabular-nums" style={{ color: 'var(--brand-text-muted)' }}>
            {attendanceSummary.ratePct !== null ? `${attendanceSummary.ratePct}% rate · ` : ''}
            {attendanceSummary.present} present · {attendanceSummary.late} late · {attendanceSummary.absent} absent ·{' '}
            {attendanceSummary.excused} excused
          </span>
        </div>

        {attendance.length === 0 ? (
          <EmptyState
            title="No attendance records yet"
            description="Official attendance entries recorded by your teachers appear here."
          />
        ) : (
          <div className="space-y-2">
            {attendance.map((rec) => (
              <div
                key={rec.id}
                className="p-4 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm"
                style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="font-semibold tabular-nums">{formatDate(rec.date)}</div>
                  {rec.note && (
                    <div className="text-xs break-words" style={{ color: 'var(--brand-text-muted)' }}>
                      {rec.note}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-bold text-xs">{rec.status}</span>
                  {rec.status !== 'Present' && (
                    <button
                      type="button"
                      onClick={() => openCorrectionForRecord(rec)}
                      className="text-xs font-semibold underline cursor-pointer"
                      style={{ color: 'var(--brand-primary)' }}
                    >
                      Request review
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Submitted Correction Requests */}
      {requests.length > 0 && (
        <section className="space-y-3 min-w-0">
          <h3 className="text-sm font-bold" style={{ color: 'var(--brand-text)' }}>
            My attendance correction requests
          </h3>
          <div className="space-y-2">
            {requests.map((r) => (
              <div
                key={r.id}
                className="p-4 rounded-xl text-xs space-y-1"
                style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold tabular-nums">
                    {formatDate(r.date)} → Requested: {r.requestedStatus}
                  </span>
                  <span className="font-semibold" style={{ color: r.status === 'Approved' ? '#166534' : 'var(--brand-primary)' }}>
                    {r.status}
                  </span>
                </div>
                <p className="break-words" style={{ color: 'var(--brand-text-muted)' }}>
                  {r.reason}
                </p>
                {r.reviewerNote && (
                  <p className="break-words font-medium" style={{ color: 'var(--brand-text)' }}>
                    Staff note: {r.reviewerNote}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Request attendance correction"
        subtitle="Official attendance can only be adjusted by authorized teachers or administrators after reviewing your explanation."
      >
        <form onSubmit={submitCorrection} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel required>Date</FieldLabel>
              <input
                type="date"
                required
                className={inputClassName}
                style={inputStyle}
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
              />
            </div>
            <div>
              <FieldLabel required>Requested status</FieldLabel>
              <select
                className={inputClassName}
                style={inputStyle}
                value={form.requestedStatus}
                onChange={(e) => setForm({ ...form, requestedStatus: e.target.value as 'Present' | 'Late' | 'Excused' })}
              >
                <option value="Present">Present</option>
                <option value="Late">Late</option>
                <option value="Excused">Excused absence</option>
              </select>
            </div>
          </div>
          <div>
            <FieldLabel required>Explanation</FieldLabel>
            <textarea
              required
              rows={3}
              className={inputClassName}
              style={inputStyle}
              placeholder="Explain why this attendance entry should be reviewed."
              value={form.reason}
              onChange={(e) => setForm({ ...form, reason: e.target.value })}
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="w-full py-2.5 rounded-lg text-sm font-semibold text-white cursor-pointer disabled:opacity-60"
            style={{ backgroundColor: 'var(--brand-primary)' }}
          >
            {saving ? 'Submitting…' : 'Submit correction request'}
          </button>
        </form>
      </ModalDialog>
    </div>
  );
};
