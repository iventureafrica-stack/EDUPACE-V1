import React, { useCallback, useEffect, useState } from 'react';
import { LifeBuoy, Lock, Send } from 'lucide-react';
import { EmptyState, FieldLabel, InlineAlert, SectionHeader, inputClassName, inputStyle } from '../UiPrimitives';
import { AccordionPanel } from './AccordionPanel';
import { apiRequest } from '../../lib/api';
import { formatDate } from '../../lib/format';
import type { GuardianSupportRequest, SupportRequestCategory } from '../../types';
import type { GuardianChildSummary } from './types';

const CATEGORIES: SupportRequestCategory[] = [
  'Academic',
  'Attendance',
  'Finance',
  'Transport',
  'Boarding',
  'Record Correction',
  'Welfare',
  'Safeguarding',
];

const PIPELINE = ['Draft', 'Submitted', 'Under Review', 'Resolved'];

interface GuardianSupportTabProps {
  childrenList: GuardianChildSummary[];
  activeChildId: string;
}

export const GuardianSupportTab: React.FC<GuardianSupportTabProps> = ({
  childrenList,
  activeChildId,
}) => {
  const [requests, setRequests] = useState<GuardianSupportRequest[]>([]);
  const [form, setForm] = useState<{
    category: SupportRequestCategory;
    studentId: string;
    urgency: 'Normal' | 'Urgent';
    subject: string;
    message: string;
  }>({
    category: 'Academic',
    studentId: activeChildId || '',
    urgency: 'Normal',
    subject: '',
    message: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadRequests = useCallback(async () => {
    try {
      const res = await apiRequest<{ requests: GuardianSupportRequest[] }>(
        '/api/guardian/support-requests',
      );
      setRequests(res.requests);
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Unable to load support requests.' });
    }
  }, []);

  useEffect(() => {
    void loadRequests();
  }, [loadRequests]);

  useEffect(() => {
    setForm((prev) => ({ ...prev, studentId: activeChildId || prev.studentId }));
  }, [activeChildId]);

  const submitRequest = async (isDraft: boolean) => {
    setSubmitting(true);
    setFeedback(null);
    try {
      await apiRequest('/api/guardian/support-requests', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          studentId: form.studentId || undefined,
          isDraft,
        }),
      });
      setForm((prev) => ({ ...prev, subject: '', message: '' }));
      setFeedback({
        type: 'success',
        text: isDraft
          ? 'Draft saved privately.'
          : form.category === 'Safeguarding'
            ? 'Confidential Safeguarding report routed strictly to designated officers (Head Teacher / Deputy Head Teacher).'
            : 'Request submitted and routed automatically to the responsible school department.',
      });
      await loadRequests();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Submission failed.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-[34px]">
      <SectionHeader
        title="Requests, Support & Student Welfare"
        subtitle="Route inquiries directly to the right department with clear progress tracking."
      />

      {feedback && (
        <InlineAlert type={feedback.type} message={feedback.text} onDismiss={() => setFeedback(null)} />
      )}

      <div className="grid grid-cols-1 xl:grid-cols-[1.618fr_1fr] gap-[34px] items-start">
        {/* Existing Requests */}
        <div className="space-y-[13px] min-w-0">
          <h3 className="text-base font-bold" style={{ color: 'var(--brand-text)' }}>
            Your requests ({requests.length})
          </h3>
          {requests.length === 0 ? (
            <EmptyState
              title="No support requests yet"
              description="Submit an academic, attendance, finance, transport, boarding, welfare, or safeguarding inquiry."
            />
          ) : (
            requests.map((r) => (
              <AccordionPanel
                key={r.id}
                title={r.subject}
                subtitle={`${r.category} → ${r.department}${r.studentName ? ` · ${r.studentName}` : ''}`}
                meta={r.status}
                icon={r.isRestrictedSafeguarding ? <Lock className="w-4 h-4" /> : <LifeBuoy className="w-4 h-4" />}
              >
                <div className="space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-semibold">
                    {PIPELINE.map((stage) => {
                      const active = r.status === stage;
                      const reached =
                        PIPELINE.indexOf(r.status) >= PIPELINE.indexOf(stage) ||
                        (r.status === 'Declined' && stage === 'Resolved');
                      return (
                        <div
                          key={stage}
                          className="px-3 py-2 rounded-lg text-center border"
                          style={{
                            backgroundColor: active
                              ? 'var(--brand-primary)'
                              : reached
                                ? 'var(--brand-primary-soft)'
                                : 'var(--brand-surface-alt)',
                            borderColor: reached ? 'var(--brand-primary-border)' : 'var(--brand-border)',
                            color: active ? '#FFFFFF' : 'var(--brand-text)',
                          }}
                        >
                          {r.status === 'Declined' && stage === 'Resolved' ? 'Declined' : stage}
                        </div>
                      );
                    })}
                  </div>
                  <p className="text-sm leading-relaxed whitespace-pre-line" style={{ color: 'var(--brand-text)' }}>
                    {r.message}
                  </p>
                  <div className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>
                    Submitted {formatDate(r.createdAt)} · Urgency: {r.urgency}
                    {r.staffNote ? ` · Response: ${r.staffNote}` : ''}
                  </div>
                </div>
              </AccordionPanel>
            ))
          )}
        </div>

        {/* New Request Form */}
        <div
          className="p-5 sm:p-[34px] rounded-2xl border space-y-[21px]"
          style={{
            backgroundColor: 'var(--brand-surface)',
            borderColor: form.category === 'Safeguarding' ? '#991B1B' : 'var(--brand-primary-border)',
          }}
        >
          <h3 className="text-base font-bold" style={{ color: 'var(--brand-text)' }}>
            New request or confidential report
          </h3>

          {form.category === 'Safeguarding' && (
            <div
              className="p-4 rounded-xl border text-xs leading-relaxed flex items-start gap-2.5"
              style={{ backgroundColor: '#FEF2F2', borderColor: '#FECACA', color: '#991B1B' }}
            >
              <Lock className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Raw Safeguarding reports are restricted strictly to the Head Teacher and Deputy Head
                Teacher. Executive dashboards display only an anonymized summary.
              </span>
            </div>
          )}

          <div>
            <FieldLabel htmlFor="sup-cat" required>Category</FieldLabel>
            <select
              id="sup-cat"
              className={inputClassName}
              style={inputStyle}
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value as SupportRequestCategory })}
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <FieldLabel htmlFor="sup-child">Related child</FieldLabel>
              <select
                id="sup-child"
                className={inputClassName}
                style={inputStyle}
                value={form.studentId}
                onChange={(e) => setForm({ ...form, studentId: e.target.value })}
              >
                <option value="">General / All children</option>
                {childrenList.map((c) => (
                  <option key={c.id} value={c.id}>{c.fullName}</option>
                ))}
              </select>
            </div>
            <div>
              <FieldLabel htmlFor="sup-urg">Urgency</FieldLabel>
              <select
                id="sup-urg"
                className={inputClassName}
                style={inputStyle}
                value={form.urgency}
                onChange={(e) => setForm({ ...form, urgency: e.target.value === 'Urgent' ? 'Urgent' : 'Normal' })}
              >
                <option value="Normal">Normal</option>
                <option value="Urgent">Urgent</option>
              </select>
            </div>
          </div>

          <div>
            <FieldLabel htmlFor="sup-subj" required>Subject</FieldLabel>
            <input
              id="sup-subj"
              className={inputClassName}
              style={inputStyle}
              value={form.subject}
              onChange={(e) => setForm({ ...form, subject: e.target.value })}
              placeholder="Brief summary of your request"
            />
          </div>

          <div>
            <FieldLabel htmlFor="sup-msg" required>Details</FieldLabel>
            <textarea
              id="sup-msg"
              rows={4}
              className={inputClassName}
              style={inputStyle}
              value={form.message}
              onChange={(e) => setForm({ ...form, message: e.target.value })}
              placeholder="Provide relevant context so the school team can assist promptly…"
            />
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={submitting || !form.subject.trim() || !form.message.trim()}
              onClick={() => void submitRequest(true)}
              className="px-4 py-3 rounded-xl border text-sm font-semibold cursor-pointer disabled:opacity-60 min-h-[44px]"
              style={{ borderColor: 'var(--brand-border)', color: 'var(--brand-text)' }}
            >
              Save draft
            </button>
            <button
              type="button"
              disabled={submitting || !form.subject.trim() || !form.message.trim()}
              onClick={() => void submitRequest(false)}
              className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-sm font-semibold text-white cursor-pointer disabled:opacity-60 min-h-[44px]"
              style={{ backgroundColor: form.category === 'Safeguarding' ? '#991B1B' : 'var(--brand-primary)' }}
            >
              <Send className="w-4 h-4" />
              {submitting ? 'Submitting…' : 'Submit request'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
