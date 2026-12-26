import React, { useState } from 'react';
import { CreditCard, MessageSquare, Printer, Receipt } from 'lucide-react';
import { FileDropzone, type UploadedItem } from '../FileDropzone';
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
import { formatDate, formatMoney, parseMajorToMinor } from '../../lib/format';
import type { InvoiceWithBalance } from '../../types';
import type { GuardianChildOverview } from './types';

interface GuardianFeesTabProps {
  currency: string;
  activeChild: GuardianChildOverview | null;
  onRefresh: () => Promise<void>;
}

export const GuardianFeesTab: React.FC<GuardianFeesTabProps> = ({
  currency,
  activeChild,
  onRefresh,
}) => {
  const [payInvoice, setPayInvoice] = useState<InvoiceWithBalance | null>(null);
  const [evidenceFiles, setEvidenceFiles] = useState<UploadedItem[]>([]);
  const [payForm, setPayForm] = useState({
    amount: '',
    reference: '',
    method: 'Bank Transfer',
    notes: '',
  });
  const [enquiryOpen, setEnquiryOpen] = useState(false);
  const [enquiryForm, setEnquiryForm] = useState({ subject: '', message: '' });
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  if (!activeChild) {
    return (
      <EmptyState
        title="No verified child selected"
        description="Select a verified linked child to inspect invoices, approved discounts, instalment schedules, and verified receipts."
      />
    );
  }

  const handleSubmitEvidence = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payInvoice) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      await apiRequest('/api/guardian/payments/evidence', {
        method: 'POST',
        body: JSON.stringify({
          invoiceId: payInvoice.id,
          amountMinor: parseMajorToMinor(payForm.amount),
          reference: payForm.reference.trim(),
          method: payForm.method,
          notes: payForm.notes.trim() || undefined,
          evidenceFileId: evidenceFiles[0]?.id || undefined,
        }),
      });
      setPayInvoice(null);
      setEvidenceFiles([]);
      setPayForm({ amount: '', reference: '', method: 'Bank Transfer', notes: '' });
      setFeedback({
        type: 'success',
        text: 'Payment evidence submitted as Pending. Your child’s balance updates only after Finance verification.',
      });
      await onRefresh();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to submit payment evidence.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitEnquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      await apiRequest('/api/guardian/support-requests', {
        method: 'POST',
        body: JSON.stringify({
          category: 'Finance',
          studentId: activeChild.child.id,
          urgency: 'Normal',
          subject: enquiryForm.subject.trim(),
          message: enquiryForm.message.trim(),
          isDraft: false,
        }),
      });
      setEnquiryOpen(false);
      setEnquiryForm({ subject: '', message: '' });
      setFeedback({
        type: 'success',
        text: 'Fee enquiry routed to the Finance & Accounts Department. Track status inside Requests & Support.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to submit fee enquiry.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const s = activeChild.feeSummary;

  return (
    <div className="space-y-[34px]">
      <SectionHeader
        title={`Fees & Receipts — ${activeChild.child.fullName}`}
        subtitle="Personal fee summary strictly for this verified child. Pending submissions never reduce balances before Finance verification."
        action={
          <div className="no-print flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setEnquiryOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border text-xs sm:text-sm font-semibold cursor-pointer min-h-[40px]"
              style={{ borderColor: 'var(--brand-border)', color: 'var(--brand-primary)' }}
            >
              <MessageSquare className="w-4 h-4" />
              Fee / instalment enquiry
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border text-xs sm:text-sm font-semibold cursor-pointer min-h-[40px]"
              style={{ borderColor: 'var(--brand-border)', color: 'var(--brand-text)' }}
            >
              <Printer className="w-4 h-4" />
              Print summary
            </button>
          </div>
        }
      />

      {feedback && (
        <InlineAlert type={feedback.type} message={feedback.text} onDismiss={() => setFeedback(null)} />
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-[21px]">
        <MetricTile label="Net fees invoiced" value={formatMoney(s.netDueMinor, currency)} detail={s.totalDiscountsMinor > 0 ? `Includes ${formatMoney(s.totalDiscountsMinor, currency)} discount` : undefined} />
        <MetricTile label="Verified paid" value={formatMoney(s.verifiedPaidMinor, currency)} />
        <MetricTile label="Pending verification" value={formatMoney(s.pendingMinor, currency)} detail="Awaiting Finance review" />
        <MetricTile label="Outstanding balance" value={formatMoney(s.outstandingMinor, currency)} />
      </div>

      {/* Invoices */}
      <section className="space-y-[13px]">
        <h3 className="text-base font-bold flex items-center gap-2" style={{ color: 'var(--brand-text)' }}>
          <CreditCard className="w-4 h-4" style={{ color: 'var(--brand-primary)' }} />
          Invoices
        </h3>
        {activeChild.invoices.length === 0 ? (
          <EmptyState
            title="No invoices issued yet"
            description="Tuition and school fee invoices for this child will appear here once issued by Finance."
          />
        ) : (
          <div className="space-y-[13px]">
            {activeChild.invoices.map((inv) => (
              <div
                key={inv.id}
                className="p-5 sm:p-[21px] rounded-2xl border flex flex-col md:flex-row md:items-center justify-between gap-4"
                style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-border)' }}
              >
                <div className="space-y-1 min-w-0">
                  <div className="text-xs font-semibold" style={{ color: 'var(--brand-text-muted)' }}>
                    {inv.invoiceNumber} · Due {formatDate(inv.dueDate)} · {inv.status}
                  </div>
                  <div className="text-sm sm:text-base font-bold break-words" style={{ color: 'var(--brand-text)' }}>
                    {inv.description}
                  </div>
                  <div className="text-xs tabular-nums" style={{ color: 'var(--brand-text-muted)' }}>
                    Charged {formatMoney(inv.amountMinor, currency)}
                    {inv.discountMinor > 0 ? ` · Discount ${formatMoney(inv.discountMinor, currency)}` : ''}
                    {` · Verified paid ${formatMoney(inv.verifiedPaidMinor, currency)}`}
                    {inv.pendingMinor > 0 ? ` · Pending ${formatMoney(inv.pendingMinor, currency)}` : ''}
                  </div>
                </div>
                <div className="flex flex-col sm:flex-row sm:items-center gap-3 shrink-0">
                  <div className="text-left sm:text-right">
                    <div className="text-[11px]" style={{ color: 'var(--brand-text-muted)' }}>Balance due</div>
                    <div className="text-lg font-bold tabular-nums" style={{ color: 'var(--brand-text)' }}>
                      {formatMoney(inv.outstandingMinor, currency)}
                    </div>
                  </div>
                  {inv.outstandingMinor > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setPayInvoice(inv);
                        setEvidenceFiles([]);
                        setPayForm({
                          amount: (inv.outstandingMinor / 100).toFixed(2),
                          reference: '',
                          method: 'Bank Transfer',
                          notes: '',
                        });
                      }}
                      className="no-print px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-white cursor-pointer min-h-[40px]"
                      style={{ backgroundColor: 'var(--brand-primary)' }}
                    >
                      Upload payment evidence
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Instalment Schedule + Verified Receipts */}
      <div className="grid grid-cols-1 xl:grid-cols-[1fr_1.618fr] gap-[34px] items-start">
        <section
          className="p-5 sm:p-[21px] rounded-2xl border space-y-3"
          style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-border)' }}
        >
          <h3 className="text-base font-bold" style={{ color: 'var(--brand-text)' }}>
            Instalment schedule
          </h3>
          {activeChild.instalments.length === 0 ? (
            <p className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>
              No instalment plan configured for this child.
            </p>
          ) : (
            <ul className="divide-y" style={{ borderColor: 'var(--brand-border)' }}>
              {activeChild.instalments.map((plan) => (
                <li key={plan.id} className="py-3 flex items-start justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold">{plan.label}</div>
                    <div className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>
                      Due {formatDate(plan.dueDate)} · {plan.status}
                    </div>
                  </div>
                  <div className="text-sm font-bold tabular-nums shrink-0">
                    {formatMoney(plan.amountMinor, currency)}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section
          className="p-5 sm:p-[21px] rounded-2xl border space-y-3"
          style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-border)' }}
        >
          <h3 className="text-base font-bold flex items-center gap-2" style={{ color: 'var(--brand-text)' }}>
            <Receipt className="w-4 h-4" style={{ color: 'var(--brand-primary)' }} />
            Payment history &amp; authorized receipts
          </h3>
          {activeChild.payments.length === 0 ? (
            <p className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>
              No payment entries recorded for this child yet.
            </p>
          ) : (
            <ul className="divide-y" style={{ borderColor: 'var(--brand-border)' }}>
              {activeChild.payments.map((p) => (
                <li key={p.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold break-words">
                      {p.receiptNumber ? `Receipt ${p.receiptNumber}` : `Ref ${p.reference}`} · {p.method}
                    </div>
                    <div className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>
                      {formatDate(p.verifiedAt || p.createdAt)} ·{' '}
                      <span
                        className="font-semibold capitalize"
                        style={{
                          color:
                            p.status === 'verified'
                              ? '#166534'
                              : p.status === 'pending'
                                ? 'var(--brand-primary)'
                                : '#991B1B',
                        }}
                      >
                        {p.status}
                      </span>
                    </div>
                  </div>
                  <div className="text-sm font-bold tabular-nums shrink-0">
                    {formatMoney(p.amountMinor, currency)}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Upload Payment Evidence Modal */}
      <ModalDialog
        open={Boolean(payInvoice)}
        onClose={() => setPayInvoice(null)}
        title="Upload payment evidence"
        subtitle="Submissions enter Pending status strictly for Finance Officer verification."
      >
        <form onSubmit={handleSubmitEvidence} className="space-y-4">
          <div>
            <FieldLabel htmlFor="pay-amt" required>Amount ({currency})</FieldLabel>
            <input
              id="pay-amt"
              required
              type="number"
              step="0.01"
              min="0.01"
              className={inputClassName}
              style={inputStyle}
              value={payForm.amount}
              onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel htmlFor="pay-ref" required>Bank / mobile money reference</FieldLabel>
              <input
                id="pay-ref"
                required
                className={inputClassName}
                style={inputStyle}
                value={payForm.reference}
                onChange={(e) => setPayForm({ ...payForm, reference: e.target.value })}
              />
            </div>
            <div>
              <FieldLabel htmlFor="pay-method">Payment method</FieldLabel>
              <select
                id="pay-method"
                className={inputClassName}
                style={inputStyle}
                value={payForm.method}
                onChange={(e) => setPayForm({ ...payForm, method: e.target.value })}
              >
                <option>Bank Transfer</option>
                <option>Mobile Money</option>
                <option>Card</option>
                <option>Cheque</option>
              </select>
            </div>
          </div>
          <FileDropzone
            category="payment_evidence"
            label="Proof of payment slip (optional)"
            multiple={false}
            uploadedFiles={evidenceFiles}
            onFilesChange={setEvidenceFiles}
          />
          <div>
            <FieldLabel htmlFor="pay-notes">Notes for Finance</FieldLabel>
            <textarea
              id="pay-notes"
              rows={2}
              className={inputClassName}
              style={inputStyle}
              value={payForm.notes}
              onChange={(e) => setPayForm({ ...payForm, notes: e.target.value })}
              placeholder="Optional payer name or bank branch"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 rounded-xl text-sm font-semibold text-white cursor-pointer disabled:opacity-60 min-h-[44px]"
            style={{ backgroundColor: 'var(--brand-primary)' }}
          >
            {submitting ? 'Submitting…' : 'Submit payment evidence (Pending)'}
          </button>
        </form>
      </ModalDialog>

      {/* Fee / Instalment Enquiry Modal */}
      <ModalDialog
        open={enquiryOpen}
        onClose={() => setEnquiryOpen(false)}
        title="Fee or instalment enquiry"
        subtitle={`Routes securely to Finance & Accounts for ${activeChild.child.fullName}.`}
      >
        <form onSubmit={handleSubmitEnquiry} className="space-y-4">
          <div>
            <FieldLabel htmlFor="enq-subj" required>Subject</FieldLabel>
            <input
              id="enq-subj"
              required
              className={inputClassName}
              style={inputStyle}
              value={enquiryForm.subject}
              onChange={(e) => setEnquiryForm({ ...enquiryForm, subject: e.target.value })}
              placeholder="e.g. Request for updated instalment date"
            />
          </div>
          <div>
            <FieldLabel htmlFor="enq-msg" required>Details</FieldLabel>
            <textarea
              id="enq-msg"
              required
              rows={4}
              className={inputClassName}
              style={inputStyle}
              value={enquiryForm.message}
              onChange={(e) => setEnquiryForm({ ...enquiryForm, message: e.target.value })}
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 rounded-xl text-sm font-semibold text-white cursor-pointer disabled:opacity-60 min-h-[44px]"
            style={{ backgroundColor: 'var(--brand-primary)' }}
          >
            {submitting ? 'Sending…' : 'Send enquiry to Finance'}
          </button>
        </form>
      </ModalDialog>
    </div>
  );
};
