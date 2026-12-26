import React, { useState } from 'react';
import { CheckCircle2, Plus, ShieldCheck, Users } from 'lucide-react';
import { EmptyState, FieldLabel, InlineAlert, SectionHeader, inputClassName, inputStyle } from '../UiPrimitives';
import { AccordionPanel } from './AccordionPanel';
import { apiRequest } from '../../lib/api';
import { formatDate, formatMoney } from '../../lib/format';
import type { ChildLinkRequest } from '../../types';
import type { GuardianChildSummary } from './types';

interface GuardianChildrenTabProps {
  currency: string;
  childrenList: GuardianChildSummary[];
  activeChildId: string;
  linkRequests: ChildLinkRequest[];
  onSelectChild: (childId: string) => void;
  onRefresh: () => Promise<void>;
}

export const GuardianChildrenTab: React.FC<GuardianChildrenTabProps> = ({
  currency,
  childrenList,
  activeChildId,
  linkRequests,
  onSelectChild,
  onRefresh,
}) => {
  const [form, setForm] = useState({
    invitationCode: '',
    studentReference: '',
    relationship: 'Mother',
    notes: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const handleSubmitLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      await apiRequest('/api/guardian/link-requests', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      setForm({ invitationCode: '', studentReference: '', relationship: 'Mother', notes: '' });
      setFeedback({
        type: 'success',
        text: 'Link request submitted for registrar review. Child records appear only after official verification.',
      });
      await onRefresh();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to submit link request.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-[34px]">
      <SectionHeader
        title="My Children & Verified Links"
        subtitle="Switch between verified learners or request registrar verification for an additional child."
      />

      {feedback && (
        <InlineAlert type={feedback.type} message={feedback.text} onDismiss={() => setFeedback(null)} />
      )}

      <div className="grid grid-cols-1 xl:grid-cols-[1.618fr_1fr] gap-[34px] items-start">
        {/* Verified Children Accordions */}
        <div className="space-y-[21px] min-w-0">
          <h3 className="text-base font-bold" style={{ color: 'var(--brand-text)' }}>
            Verified linked learners ({childrenList.length})
          </h3>
          {childrenList.length === 0 ? (
            <EmptyState
              title="No verified children yet"
              description="Submit an invitation code or student admission reference on the right so the school registrar can verify your relationship."
            />
          ) : (
            <div className="space-y-[13px]">
              {childrenList.map((child) => {
                const isSelected = child.id === activeChildId;
                return (
                  <AccordionPanel
                    key={child.id}
                    defaultOpen={isSelected}
                    title={child.fullName}
                    subtitle={`${child.studentNumber || 'Verified'} · ${child.classNames.join(', ') || 'Class unassigned'}`}
                    meta={isSelected ? 'Currently viewing' : 'Switch child'}
                    icon={<Users className="w-4 h-4" />}
                  >
                    <div className="space-y-[21px]">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-[13px]">
                        <div className="p-4 rounded-xl" style={{ backgroundColor: 'var(--brand-surface-alt)' }}>
                          <div className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>Attendance</div>
                          <div className="text-lg font-bold tabular-nums mt-1">
                            {child.attendanceRatePct !== null ? `${child.attendanceRatePct}%` : '—'}
                          </div>
                        </div>
                        <div className="p-4 rounded-xl" style={{ backgroundColor: 'var(--brand-surface-alt)' }}>
                          <div className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>Verified balance due</div>
                          <div className="text-lg font-bold tabular-nums mt-1">
                            {formatMoney(child.outstandingMinor, currency)}
                          </div>
                        </div>
                        <div className="p-4 rounded-xl" style={{ backgroundColor: 'var(--brand-surface-alt)' }}>
                          <div className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>Pending payments</div>
                          <div className="text-lg font-bold tabular-nums mt-1">
                            {formatMoney(child.pendingMinor, currency)}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onSelectChild(child.id)}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold cursor-pointer min-h-[44px]"
                        style={{
                          backgroundColor: isSelected ? 'var(--brand-primary-soft)' : 'var(--brand-primary)',
                          color: isSelected ? 'var(--brand-primary)' : '#FFFFFF',
                        }}
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        {isSelected ? 'Active learner across portal' : `View ${child.fullName}`}
                      </button>
                    </div>
                  </AccordionPanel>
                );
              })}
            </div>
          )}

          {/* Previous Link Requests */}
          {linkRequests.length > 0 && (
            <div className="pt-4 space-y-[13px]">
              <h3 className="text-base font-bold" style={{ color: 'var(--brand-text)' }}>
                Link request history
              </h3>
              <div
                className="rounded-2xl border divide-y"
                style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-border)' }}
              >
                {linkRequests.map((req) => (
                  <div key={req.id} className="p-4 sm:p-[21px] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold break-words" style={{ color: 'var(--brand-text)' }}>
                        {req.studentReference || req.invitationCode || 'Child link request'}
                      </div>
                      <div className="text-xs mt-0.5" style={{ color: 'var(--brand-text-muted)' }}>
                        {req.relationship} · Submitted {formatDate(req.createdAt)}
                        {req.reviewerNote ? ` · Note: ${req.reviewerNote}` : ''}
                      </div>
                    </div>
                    <span
                      className="text-xs font-bold shrink-0"
                      style={{
                        color:
                          req.status === 'Approved'
                            ? '#166534'
                            : req.status === 'Pending'
                              ? 'var(--brand-primary)'
                              : '#991B1B',
                      }}
                    >
                      {req.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Link Another Child Form */}
        <form
          onSubmit={handleSubmitLink}
          className="p-5 sm:p-[34px] rounded-2xl border space-y-[21px]"
          style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-primary-border)' }}
        >
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="w-5 h-5 shrink-0 mt-0.5" style={{ color: 'var(--brand-primary)' }} />
            <div>
              <h3 className="text-base font-bold" style={{ color: 'var(--brand-text)' }}>
                Request a child link
              </h3>
              <p className="text-xs sm:text-sm mt-1 leading-relaxed" style={{ color: 'var(--brand-text-muted)' }}>
                Every link request enters Pending status until the school registrar verifies your
                guardianship.
              </p>
            </div>
          </div>

          <div>
            <FieldLabel htmlFor="lnk-inv">School-issued invitation code</FieldLabel>
            <input
              id="lnk-inv"
              className={inputClassName}
              style={inputStyle}
              value={form.invitationCode}
              onChange={(e) => setForm({ ...form, invitationCode: e.target.value })}
              placeholder="e.g. INV-2026-..."
            />
          </div>
          <div>
            <FieldLabel htmlFor="lnk-ref">Student admission reference</FieldLabel>
            <input
              id="lnk-ref"
              className={inputClassName}
              style={inputStyle}
              value={form.studentReference}
              onChange={(e) => setForm({ ...form, studentReference: e.target.value })}
              placeholder="e.g. IVA-2026-0103"
            />
          </div>
          <div>
            <FieldLabel htmlFor="lnk-rel" required>
              Relationship
            </FieldLabel>
            <select
              id="lnk-rel"
              className={inputClassName}
              style={inputStyle}
              value={form.relationship}
              onChange={(e) => setForm({ ...form, relationship: e.target.value })}
            >
              <option>Mother</option>
              <option>Father</option>
              <option>Legal Guardian</option>
              <option>Grandparent</option>
              <option>Sponsor / Caregiver</option>
            </select>
          </div>
          <div>
            <FieldLabel htmlFor="lnk-note">Notes for registrar</FieldLabel>
            <textarea
              id="lnk-note"
              rows={3}
              className={inputClassName}
              style={inputStyle}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Optional identifying context"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-sm font-semibold text-white cursor-pointer disabled:opacity-60 min-h-[44px]"
            style={{ backgroundColor: 'var(--brand-primary)' }}
          >
            <Plus className="w-4 h-4" />
            {submitting ? 'Submitting…' : 'Submit link request'}
          </button>
        </form>
      </div>
    </div>
  );
};
