import React from 'react';
import { Award, CheckCircle2, Printer, Receipt } from 'lucide-react';
import { EmptyState, MetricTile, SectionHeader } from '../UiPrimitives';
import { formatDate, formatMoney } from '../../lib/format';
import type { Institution, InvoiceWithBalance, UserProfile } from '../../types';
import type { StudentPaceGoalItem, StudentReceiptItem, StudentResultItem } from './types';

interface StudentRecordsTabProps {
  institution: Institution;
  user: UserProfile;
  results: StudentResultItem[];
  paceGoals: StudentPaceGoalItem[];
}

export const StudentRecordsTab: React.FC<StudentRecordsTabProps> = ({
  institution,
  user,
  results,
  paceGoals,
}) => {
  const verifiedPaces = paceGoals.filter((g) => g.completionStatus === 'verified');
  const termGroups = Array.from(new Set(results.map((r) => r.termName)));

  return (
    <div className="space-y-6 min-w-0">
      <SectionHeader
        title="Academic records & certificates"
        subtitle="Published term assessments, verified PACE completions, and a printable academic transcript."
        action={
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer print:hidden"
            style={{ backgroundColor: 'var(--brand-primary)' }}
          >
            <Printer className="w-4 h-4" />
            Print transcript / certificate
          </button>
        }
      />

      <div
        className="print-container p-6 sm:p-8 rounded-2xl space-y-6"
        style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b pb-4" style={{ borderColor: 'var(--brand-border)' }}>
          <div className="space-y-1">
            <div className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--brand-primary)' }}>
              {institution.name}
            </div>
            <h3 className="text-xl font-bold" style={{ color: 'var(--brand-text)' }}>
              Official Student Academic Summary
            </h3>
            <div className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>
              Student: <strong>{user.fullName}</strong> · ID: {user.studentNumber || 'Pending assignment'} · Generated{' '}
              {formatDate(new Date().toISOString())}
            </div>
          </div>
          <Award className="w-10 h-10 shrink-0" style={{ color: 'var(--brand-primary)' }} />
        </div>

        {/* Published Results */}
        <section className="space-y-3">
          <h4 className="text-sm font-bold" style={{ color: 'var(--brand-text)' }}>
            Published assessment results
          </h4>
          {results.length === 0 ? (
            <EmptyState
              title="No published results yet"
              description="Verified term results and supervisor reports will appear here once published."
            />
          ) : (
            termGroups.map((term) => (
              <div key={term} className="space-y-2">
                <div className="text-xs font-bold uppercase tracking-wide" style={{ color: 'var(--brand-primary)' }}>
                  {term}
                </div>
                <div className="hidden sm:block rounded-xl border overflow-hidden" style={{ borderColor: 'var(--brand-border)' }}>
                  <table className="w-full table-fixed text-sm">
                    <thead>
                      <tr className="text-xs border-b" style={{ color: 'var(--brand-text-muted)', borderColor: 'var(--brand-border)' }}>
                        <th className="px-4 py-2.5 text-left font-medium w-[30%]">Subject</th>
                        <th className="px-4 py-2.5 text-left font-medium w-[36%]">Assessment</th>
                        <th className="px-4 py-2.5 text-left font-medium w-[14%]">Grade</th>
                        <th className="px-4 py-2.5 text-right font-medium w-[20%]">Score</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y" style={{ borderColor: 'var(--brand-border)' }}>
                      {results
                        .filter((r) => r.termName === term)
                        .map((r) => (
                          <tr key={r.id}>
                            <td className="px-4 py-2.5 font-semibold break-words">{r.subjectName}</td>
                            <td className="px-4 py-2.5 break-words">{r.title}</td>
                            <td className="px-4 py-2.5">{r.gradeLabel}</td>
                            <td className="px-4 py-2.5 text-right font-bold tabular-nums">
                              {r.score} / {r.maxScore}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
                <div className="sm:hidden space-y-2">
                  {results
                    .filter((r) => r.termName === term)
                    .map((r) => (
                      <div
                        key={r.id}
                        className="p-3.5 rounded-xl flex items-center justify-between gap-3 text-xs"
                        style={{ backgroundColor: 'var(--brand-surface-alt)', border: '1px solid var(--brand-border)' }}
                      >
                        <div className="min-w-0">
                          <div className="font-bold break-words">{r.subjectName}</div>
                          <div className="break-words" style={{ color: 'var(--brand-text-muted)' }}>
                            {r.title} · {r.gradeLabel}
                          </div>
                        </div>
                        <span className="font-bold tabular-nums shrink-0">
                          {r.score} / {r.maxScore}
                        </span>
                      </div>
                    ))}
                </div>
              </div>
            ))
          )}
        </section>

        {/* Verified Completed PACE Records */}
        <section className="space-y-3 pt-4 border-t" style={{ borderColor: 'var(--brand-border)' }}>
          <h4 className="text-sm font-bold" style={{ color: 'var(--brand-text)' }}>
            Supervisor-verified PACE completions
          </h4>
          {verifiedPaces.length === 0 ? (
            <p className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>
              Verified PACE mastery records appear here once approved by your learning supervisor.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {verifiedPaces.map((g) => (
                <div
                  key={g.id}
                  className="p-4 rounded-xl text-xs space-y-1"
                  style={{ backgroundColor: 'var(--brand-surface-alt)', border: '1px solid var(--brand-border)' }}
                >
                  <div className="flex items-center gap-1.5 font-bold text-emerald-800">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {g.subjectName} · {g.paceIdentifier}
                  </div>
                  <div style={{ color: 'var(--brand-text-muted)' }}>
                    Verified {g.verifiedAt ? formatDate(g.verifiedAt) : 'by supervisor'}
                  </div>
                  {g.supervisorFeedback && (
                    <p className="break-words pt-1" style={{ color: 'var(--brand-text)' }}>
                      Supervisor comment: {g.supervisorFeedback}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

interface StudentFeesTabProps {
  institution: Institution;
  feeSummary: {
    netDueMinor: number;
    totalChargedMinor: number;
    totalDiscountsMinor: number;
    verifiedPaidMinor: number;
    pendingMinor: number;
    outstandingMinor: number;
  };
  invoices: InvoiceWithBalance[];
  receipts: StudentReceiptItem[];
}

export const StudentFeesTab: React.FC<StudentFeesTabProps> = ({
  institution,
  feeSummary,
  invoices,
  receipts,
}) => {
  return (
    <div className="space-y-6 min-w-0">
      <SectionHeader
        title="My personal financial statement"
        subtitle="Read-only view of your personal school fee charges, approved discounts, verified payments, due dates, and receipts. Contact Finance for any payment adjustments."
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricTile
          label="Total fees billed"
          value={formatMoney(feeSummary.totalChargedMinor, institution.currency)}
          detail={
            feeSummary.totalDiscountsMinor > 0
              ? `Includes ${formatMoney(feeSummary.totalDiscountsMinor, institution.currency)} discount`
              : undefined
          }
        />
        <MetricTile
          label="Net due"
          value={formatMoney(feeSummary.netDueMinor, institution.currency)}
        />
        <MetricTile
          label="Verified payments"
          value={formatMoney(feeSummary.verifiedPaidMinor, institution.currency)}
          detail={
            feeSummary.pendingMinor > 0
              ? `${formatMoney(feeSummary.pendingMinor, institution.currency)} awaiting Finance verification`
              : undefined
          }
        />
        <MetricTile
          label="Outstanding balance"
          value={formatMoney(feeSummary.outstandingMinor, institution.currency)}
        />
      </div>

      {/* Invoices */}
      <section className="space-y-3 min-w-0">
        <h3 className="text-sm font-bold" style={{ color: 'var(--brand-text)' }}>
          Personal invoices & due dates
        </h3>
        {invoices.length === 0 ? (
          <EmptyState
            title="No invoices issued"
            description="Your personal fee statements will appear here once issued by Finance."
          />
        ) : (
          <div className="space-y-2.5">
            {invoices.map((inv) => (
              <div
                key={inv.id}
                className="p-4 sm:p-5 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm"
                style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="font-bold break-words">{inv.description}</div>
                  <div className="text-xs break-words" style={{ color: 'var(--brand-text-muted)' }}>
                    {inv.invoiceNumber} · {inv.termName} · Due {formatDate(inv.dueDate)} · {inv.status}
                  </div>
                  {inv.discountMinor > 0 && (
                    <div className="text-xs text-emerald-800">
                      Adjustment/discount: −{formatMoney(inv.discountMinor, institution.currency)}
                      {inv.discountReason ? ` (${inv.discountReason})` : ''}
                    </div>
                  )}
                </div>
                <div className="sm:text-right tabular-nums shrink-0">
                  <div className="font-bold">{formatMoney(inv.outstandingMinor, institution.currency)}</div>
                  <div className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>
                    outstanding of {formatMoney(inv.netDueMinor, institution.currency)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Verified Receipts */}
      <section className="space-y-3 min-w-0">
        <div className="flex items-center gap-2 text-sm font-bold" style={{ color: 'var(--brand-text)' }}>
          <Receipt className="w-4 h-4" style={{ color: 'var(--brand-primary)' }} />
          Verified payment receipts
        </div>
        {receipts.length === 0 ? (
          <p className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>
            No verified payment receipts recorded yet.
          </p>
        ) : (
          <div className="space-y-2">
            {receipts.map((rc) => (
              <div
                key={rc.id}
                className="p-4 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}
              >
                <div className="min-w-0">
                  <div className="font-bold break-words">
                    Receipt {rc.receiptNumber || rc.reference}
                  </div>
                  <div style={{ color: 'var(--brand-text-muted)' }}>
                    {rc.method} · Ref: {rc.reference} · Verified {rc.verifiedAt ? formatDate(rc.verifiedAt) : 'by Finance'}
                  </div>
                </div>
                <span className="font-bold text-sm tabular-nums text-emerald-800 shrink-0">
                  {formatMoney(rc.amountMinor, institution.currency)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
