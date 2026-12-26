import React, { useCallback, useEffect, useState } from 'react';
import { Calendar, Clock, X } from 'lucide-react';
import { EmptyState, FieldLabel, InlineAlert, ModalDialog, SectionHeader, inputClassName, inputStyle } from '../UiPrimitives';
import { apiRequest } from '../../lib/api';
import { formatDate } from '../../lib/format';
import type { GuardianAppointment } from '../../types';
import type { GuardianChildOverview } from './types';

interface GuardianAppointmentsTabProps {
  activeChild: GuardianChildOverview | null;
}

export const GuardianAppointmentsTab: React.FC<GuardianAppointmentsTabProps> = ({ activeChild }) => {
  const [appointments, setAppointments] = useState<GuardianAppointment[]>([]);
  const [teacherId, setTeacherId] = useState('');
  const [date, setDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 2);
    return d.toISOString().slice(0, 10);
  });
  const [slots, setSlots] = useState<{ slot: string; available: boolean }[]>([]);
  const [timeSlot, setTimeSlot] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [rescheduleTarget, setRescheduleTarget] = useState<GuardianAppointment | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduleSlots, setRescheduleSlots] = useState<{ slot: string; available: boolean }[]>([]);
  const [rescheduleSlot, setRescheduleSlot] = useState('');

  const loadAppointments = useCallback(async () => {
    if (!activeChild) return;
    try {
      const res = await apiRequest<{ appointments: GuardianAppointment[] }>(
        `/api/guardian/appointments?studentId=${encodeURIComponent(activeChild.child.id)}`,
      );
      setAppointments(res.appointments);
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Unable to load appointments.' });
    }
  }, [activeChild]);

  useEffect(() => {
    void loadAppointments();
    if (activeChild?.teachers.length) {
      setTeacherId(activeChild.teachers[0].id);
    }
  }, [activeChild, loadAppointments]);

  useEffect(() => {
    if (!teacherId || !date) {
      setSlots([]);
      return;
    }
    apiRequest<{ slots: { slot: string; available: boolean }[] }>(
      `/api/guardian/appointments/slots?teacherId=${encodeURIComponent(teacherId)}&date=${encodeURIComponent(date)}`,
    )
      .then((res) => {
        setSlots(res.slots);
        const firstFree = res.slots.find((s) => s.available)?.slot || '';
        setTimeSlot(firstFree);
      })
      .catch(() => setSlots([]));
  }, [teacherId, date, appointments.length]);

  useEffect(() => {
    if (!rescheduleTarget || !rescheduleDate) return;
    apiRequest<{ slots: { slot: string; available: boolean }[] }>(
      `/api/guardian/appointments/slots?teacherId=${encodeURIComponent(rescheduleTarget.teacherId)}&date=${encodeURIComponent(rescheduleDate)}`,
    )
      .then((res) => {
        setRescheduleSlots(res.slots);
        setRescheduleSlot(res.slots.find((s) => s.available)?.slot || '');
      })
      .catch(() => setRescheduleSlots([]));
  }, [rescheduleTarget, rescheduleDate]);

  if (!activeChild) {
    return (
      <EmptyState
        title="No verified child selected"
        description="Select a verified linked child to schedule meetings with assigned teachers."
      />
    );
  }

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    const teacher = activeChild.teachers.find((t) => t.id === teacherId);
    try {
      await apiRequest('/api/guardian/appointments', {
        method: 'POST',
        body: JSON.stringify({
          studentId: activeChild.child.id,
          teacherId,
          subjectName: teacher?.subjectName,
          date,
          timeSlot,
          reason: reason.trim(),
        }),
      });
      setReason('');
      setFeedback({ type: 'success', text: 'Appointment requested successfully. Already-booked slots are automatically blocked.' });
      await loadAppointments();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Booking failed.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = async (id: string) => {
    try {
      await apiRequest(`/api/guardian/appointments/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ action: 'cancel' }),
      });
      setFeedback({ type: 'success', text: 'Appointment cancelled.' });
      await loadAppointments();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Unable to cancel.' });
    }
  };

  const handleReschedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rescheduleTarget) return;
    setSubmitting(true);
    try {
      await apiRequest(`/api/guardian/appointments/${encodeURIComponent(rescheduleTarget.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ action: 'reschedule', date: rescheduleDate, timeSlot: rescheduleSlot }),
      });
      setRescheduleTarget(null);
      setFeedback({ type: 'success', text: 'Appointment rescheduled.' });
      await loadAppointments();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Unable to reschedule.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-[34px]">
      <SectionHeader
        title={`Parent-Teacher Appointments — ${activeChild.child.fullName}`}
        subtitle="Book approved slots directly with your child’s assigned teachers. Reserved slots are excluded to prevent conflicts."
      />

      {feedback && (
        <InlineAlert type={feedback.type} message={feedback.text} onDismiss={() => setFeedback(null)} />
      )}

      <div className="grid grid-cols-1 xl:grid-cols-[1.618fr_1fr] gap-[34px] items-start">
        {/* Scheduled Appointments */}
        <div className="space-y-[13px] min-w-0">
          <h3 className="text-base font-bold" style={{ color: 'var(--brand-text)' }}>
            Scheduled meetings ({appointments.length})
          </h3>
          {appointments.length === 0 ? (
            <EmptyState
              title="No appointments scheduled"
              description="Choose an assigned teacher and available slot to request a conference."
            />
          ) : (
            appointments.map((apt) => (
              <div
                key={apt.id}
                className="p-5 sm:p-[21px] rounded-2xl border space-y-3"
                style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-border)' }}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold" style={{ color: 'var(--brand-text)' }}>
                      {apt.teacherName}
                      {apt.subjectName ? ` — ${apt.subjectName}` : ''}
                    </div>
                    <div className="text-xs flex flex-wrap items-center gap-3 mt-1 tabular-nums" style={{ color: 'var(--brand-text-muted)' }}>
                      <span className="inline-flex items-center gap-1"><Calendar className="w-3.5 h-3.5" />{formatDate(apt.date)}</span>
                      <span className="inline-flex items-center gap-1"><Clock className="w-3.5 h-3.5" />{apt.timeSlot}</span>
                    </div>
                  </div>
                  <span
                    className="text-xs font-bold shrink-0"
                    style={{
                      color: apt.status === 'Cancelled' ? '#991B1B' : 'var(--brand-primary)',
                    }}
                  >
                    {apt.status}
                  </span>
                </div>
                <p className="text-sm leading-relaxed" style={{ color: 'var(--brand-text-muted)' }}>
                  {apt.reason}
                </p>
                {apt.status !== 'Cancelled' && apt.status !== 'Completed' && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setRescheduleTarget(apt);
                        setRescheduleDate(apt.date);
                      }}
                      className="px-3.5 py-2 rounded-lg border text-xs font-semibold cursor-pointer min-h-[40px]"
                      style={{ borderColor: 'var(--brand-border)', color: 'var(--brand-primary)' }}
                    >
                      Reschedule
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCancel(apt.id)}
                      className="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg border text-xs font-semibold cursor-pointer min-h-[40px]"
                      style={{ borderColor: '#FECACA', color: '#991B1B' }}
                    >
                      <X className="w-3.5 h-3.5" />
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        {/* Booking Form */}
        <form
          onSubmit={handleBook}
          className="p-5 sm:p-[34px] rounded-2xl border space-y-[21px]"
          style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-primary-border)' }}
        >
          <h3 className="text-base font-bold" style={{ color: 'var(--brand-text)' }}>
            Request a meeting
          </h3>
          {activeChild.teachers.length === 0 ? (
            <p className="text-sm" style={{ color: 'var(--brand-text-muted)' }}>
              No assigned teachers found for this child yet.
            </p>
          ) : (
            <>
              <div>
                <FieldLabel htmlFor="apt-teacher" required>Assigned teacher</FieldLabel>
                <select
                  id="apt-teacher"
                  className={inputClassName}
                  style={inputStyle}
                  value={teacherId}
                  onChange={(e) => setTeacherId(e.target.value)}
                >
                  {activeChild.teachers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.fullName} ({t.subjectName})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <FieldLabel htmlFor="apt-date" required>Preferred date</FieldLabel>
                <input
                  id="apt-date"
                  required
                  type="date"
                  className={inputClassName}
                  style={inputStyle}
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
              </div>
              <div>
                <FieldLabel required>Available time slot</FieldLabel>
                <div className="grid grid-cols-2 gap-2">
                  {slots.map((s) => (
                    <button
                      key={s.slot}
                      type="button"
                      disabled={!s.available}
                      onClick={() => setTimeSlot(s.slot)}
                      className="px-3 py-2.5 rounded-lg border text-xs font-semibold tabular-nums cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed min-h-[40px]"
                      style={{
                        backgroundColor:
                          timeSlot === s.slot && s.available ? 'var(--brand-primary)' : 'var(--brand-surface)',
                        borderColor:
                          timeSlot === s.slot && s.available ? 'var(--brand-primary)' : 'var(--brand-border)',
                        color:
                          timeSlot === s.slot && s.available ? '#FFFFFF' : 'var(--brand-text)',
                      }}
                    >
                      {s.slot}
                      {!s.available ? ' (Booked)' : ''}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <FieldLabel htmlFor="apt-reason" required>Reason for meeting</FieldLabel>
                <textarea
                  id="apt-reason"
                  required
                  rows={3}
                  className={inputClassName}
                  style={inputStyle}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Share topics you would like to discuss…"
                />
              </div>
              <button
                type="submit"
                disabled={submitting || !timeSlot}
                className="w-full py-3 rounded-xl text-sm font-semibold text-white cursor-pointer disabled:opacity-60 min-h-[44px]"
                style={{ backgroundColor: 'var(--brand-primary)' }}
              >
                {submitting ? 'Booking…' : 'Confirm appointment request'}
              </button>
            </>
          )}
        </form>
      </div>

      <ModalDialog
        open={Boolean(rescheduleTarget)}
        onClose={() => setRescheduleTarget(null)}
        title="Reschedule appointment"
        subtitle={rescheduleTarget ? `${rescheduleTarget.teacherName} — ${rescheduleTarget.studentName}` : undefined}
      >
        <form onSubmit={handleReschedule} className="space-y-4">
          <div>
            <FieldLabel htmlFor="rs-date" required>New date</FieldLabel>
            <input
              id="rs-date"
              required
              type="date"
              className={inputClassName}
              style={inputStyle}
              value={rescheduleDate}
              onChange={(e) => setRescheduleDate(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            {rescheduleSlots.map((s) => (
              <button
                key={s.slot}
                type="button"
                disabled={!s.available}
                onClick={() => setRescheduleSlot(s.slot)}
                className="px-3 py-2 rounded-lg border text-xs font-semibold tabular-nums cursor-pointer disabled:opacity-40 min-h-[40px]"
                style={{
                  backgroundColor: rescheduleSlot === s.slot ? 'var(--brand-primary)' : 'var(--brand-surface)',
                  borderColor: rescheduleSlot === s.slot ? 'var(--brand-primary)' : 'var(--brand-border)',
                  color: rescheduleSlot === s.slot ? '#FFFFFF' : 'var(--brand-text)',
                }}
              >
                {s.slot}
              </button>
            ))}
          </div>
          <button
            type="submit"
            disabled={submitting || !rescheduleSlot}
            className="w-full py-3 rounded-xl text-sm font-semibold text-white cursor-pointer disabled:opacity-60 min-h-[44px]"
            style={{ backgroundColor: 'var(--brand-primary)' }}
          >
            {submitting ? 'Saving…' : 'Save replacement slot'}
          </button>
        </form>
      </ModalDialog>
    </div>
  );
};
