import React, { useCallback, useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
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
import type { ExpenseCategory, ExpenseRecord } from '../../types';

const CATEGORIES: ExpenseCategory[] = [
  'Salaries & Staff Costs',
  'Utilities',
  'Academic Materials',
  'Feeding',
  'Transport',
  'Maintenance',
  'Procurement',
  'School Activities',
  'Other',
];

interface FinanceOversightPayload {
  periodLabel: string;
  canMutateFinance: boolean;
  canSeeSalaryDetail: boolean;
  summary: {
    verifiedReceivedMinor: number;
    pendingReceiptsMinor: number;
    pendingReceiptsCount: number;
    paidExpenditureMinor: number;
    pendingCommitmentsMinor: number;
    pendingCommitmentsCount: number;
    netCashMovementMinor: number;
    outstandingFeesMinor: number;
  };
  receiptsByMethod: { method: string; amountMinor: number }[];
  expenditureByCategory: {
    category: string;
    restricted: boolean;
    paidMinor: number;
    committedMinor: number;
    budgetMinor: number;
  }[];
  classCollectionRates: {
    classId: string;
    className: string;
    invoicedMinor: number;
    collectedMinor: number;
    outstandingMinor: number;
    collectionRatePct: number | null;
  }[];
  expenses: ExpenseRecord[];
}

export const ExecFinanceOversightTab: React.FC<{ currency: string }> = ({ currency }) => {
  const [period, setPeriod] = useState('all');
  const [data, setData] = useState<FinanceOversightPayload | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    category: 'Utilities' as ExpenseCategory,
    vendor: '',
    description: '',
    amount: '',
    paymentMethod: 'Bank Transfer',
    date: new Date().toISOString().slice(0, 10),
  });
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await apiRequest<FinanceOversightPayload>(
        `/api/exec/finance-oversight?period=${encodeURIComponent(period)}`,
      );
      setData(res);
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Unable to load financial oversight.' });
    }
  }, [period]);

  useEffect(() => {
    void load();
  }, [load]);

  const submitExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/exec/expenses', {
        method: 'POST',
        body: JSON.stringify({
          category: form.category,
          vendor: form.vendor,
          description: form.description,
          amountMinor: parseMajorToMinor(form.amount),
          paymentMethod: form.paymentMethod,
          date: form.date,
        }),
      });
      setModalOpen(false);
      setForm({ category: 'Utilities', vendor: '', description: '', amount: '', paymentMethod: 'Bank Transfer', date: new Date().toISOString().slice(0, 10) });
      setFeedback({ type: 'success', text: 'Expenditure commitment submitted as Pending.' });
      await load();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Submission failed.' });
    }
  };

  const transitionExpense = async (id: string, action: 'approve' | 'pay' | 'reject') => {
    try {
      await apiRequest(`/api/exec/expenses/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ action }),
      });
      await load();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Action denied.' });
    }
  };

  return (
    <div className="space-y-[34px]">
      <SectionHeader
        title="Executive Financial Monitoring"
        subtitle="Verified receipts and paid expenditure are strictly separated from pending verification and commitments."
        action={
          <div className="flex flex-wrap gap-2">
            <select aria-label="Finance period" value={period} onChange={(e) => setPeriod(e.target.value)} className="px-3 py-2 text-xs sm:text-sm rounded-xl border bg-white" style={{ borderColor: 'var(--brand-border)' }}>
              <option value="all">All periods</option>
              <option value="today">Today</option>
              <option value="yesterday">Yesterday</option>
              <option value="week">This week</option>
              <option value="month">This month</option>
              <option value="term">Academic term</option>
              <option value="year">Financial year</option>
            </select>
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-white cursor-pointer min-h-[40px]"
              style={{ backgroundColor: 'var(--brand-primary)' }}
            >
              <Plus className="w-4 h-4" />
              Record expenditure request
            </button>
          </div>
        }
      />

      {feedback && <InlineAlert type={feedback.type} message={feedback.text} onDismiss={() => setFeedback(null)} />}

      {data && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-[21px]">
            <MetricTile label="Verified received" value={formatMoney(data.summary.verifiedReceivedMinor, currency)} detail={`Pending: ${formatMoney(data.summary.pendingReceiptsMinor, currency)}`} />
            <MetricTile label="Paid expenditure" value={formatMoney(data.summary.paidExpenditureMinor, currency)} detail={`Committed: ${formatMoney(data.summary.pendingCommitmentsMinor, currency)}`} />
            <MetricTile label="Net cash movement" value={formatMoney(data.summary.netCashMovementMinor, currency)} detail="Verified minus paid" />
            <MetricTile label="Outstanding fees" value={formatMoney(data.summary.outstandingFeesMinor, currency)} />
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-[1.618fr_1fr] gap-[34px] items-start">
            <section className="p-5 sm:p-[21px] rounded-2xl border space-y-4" style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-border)' }}>
              <h3 className="text-base font-bold">Expenditure by category</h3>
              <ul className="divide-y text-sm" style={{ borderColor: 'var(--brand-border)' }}>
                {data.expenditureByCategory.map((c) => (
                  <li key={c.category} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold">{c.category}</div>
                      <div className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>
                        {c.restricted ? 'Restricted salary details' : `Committed: ${formatMoney(c.committedMinor, currency)}`}
                      </div>
                    </div>
                    <div className="font-bold tabular-nums">
                      {c.restricted ? 'Restricted' : formatMoney(c.paidMinor, currency)}
                    </div>
                  </li>
                ))}
              </ul>
            </section>

            <section className="p-5 sm:p-[21px] rounded-2xl border space-y-4" style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-border)' }}>
              <h3 className="text-base font-bold">Receipts by payment method</h3>
              {data.receiptsByMethod.length === 0 ? (
                <p className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>No verified receipts in this period yet.</p>
              ) : (
                <ul className="divide-y text-sm" style={{ borderColor: 'var(--brand-border)' }}>
                  {data.receiptsByMethod.map((r) => (
                    <li key={r.method} className="py-2.5 flex justify-between">
                      <span>{r.method}</span>
                      <span className="font-bold tabular-nums">{formatMoney(r.amountMinor, currency)}</span>
                    </li>
                  ))}
                </ul>
              )}

              <h3 className="text-base font-bold pt-4 border-t" style={{ borderColor: 'var(--brand-border)' }}>
                Class fee collection rates
              </h3>
              {data.classCollectionRates.length === 0 ? (
                <p className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>No classes configured yet.</p>
              ) : (
                <ul className="divide-y text-xs" style={{ borderColor: 'var(--brand-border)' }}>
                  {data.classCollectionRates.map((cr) => (
                    <li key={cr.classId} className="py-2.5 flex justify-between gap-2">
                      <span className="font-semibold">{cr.className}</span>
                      <span className="tabular-nums">{cr.collectionRatePct !== null ? `${cr.collectionRatePct}%` : '—'}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <section className="space-y-3">
            <h3 className="text-base font-bold">Expenditure requests &amp; paid ledger</h3>
            {data.expenses.length === 0 ? (
              <EmptyState title="No expenditure records yet" description="Record an expenditure request above to track commitments separately from paid expenses." />
            ) : (
              <div className="rounded-2xl border divide-y" style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-border)' }}>
                {data.expenses.map((exp) => (
                  <div key={exp.id} className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-bold">{exp.vendor} — {exp.description}</div>
                      <div className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>
                        {exp.category} · {formatDate(exp.date)} · {exp.paymentMethod} · Status: <strong className="capitalize">{exp.status}</strong>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 shrink-0">
                      <span className="text-sm font-bold tabular-nums">{formatMoney(exp.amountMinor, currency)}</span>
                      {exp.status === 'pending' && (
                        <>
                          <button type="button" onClick={() => void transitionExpense(exp.id, 'approve')} className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white cursor-pointer" style={{ backgroundColor: 'var(--brand-primary)' }}>
                            Approve
                          </button>
                          <button type="button" onClick={() => void transitionExpense(exp.id, 'reject')} className="px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer" style={{ borderColor: 'var(--brand-border)' }}>
                            Reject
                          </button>
                        </>
                      )}
                      {exp.status === 'approved' && data.canMutateFinance && (
                        <button type="button" onClick={() => void transitionExpense(exp.id, 'pay')} className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white cursor-pointer" style={{ backgroundColor: 'var(--brand-primary)' }}>
                          Mark paid
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      <ModalDialog open={modalOpen} onClose={() => setModalOpen(false)} title="Record expenditure request" subtitle="Enters Pending commitment status until approved and settled by Finance.">
        <form onSubmit={submitExpense} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <FieldLabel required>Category</FieldLabel>
              <select className={inputClassName} style={inputStyle} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as ExpenseCategory })}>
                {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div><FieldLabel required>Date</FieldLabel><input required type="date" className={inputClassName} style={inputStyle} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></div>
          </div>
          <div><FieldLabel required>Vendor / Payee</FieldLabel><input required className={inputClassName} style={inputStyle} value={form.vendor} onChange={(e) => setForm({ ...form, vendor: e.target.value })} /></div>
          <div><FieldLabel required>Description</FieldLabel><input required className={inputClassName} style={inputStyle} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div><FieldLabel required>Amount ({currency})</FieldLabel><input required type="number" step="0.01" min="0.01" className={inputClassName} style={inputStyle} value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></div>
            <div>
              <FieldLabel>Payment method</FieldLabel>
              <select className={inputClassName} style={inputStyle} value={form.paymentMethod} onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })}>
                <option>Bank Transfer</option><option>Cash</option><option>Mobile Money</option><option>Cheque</option><option>Card</option>
              </select>
            </div>
          </div>
          <button type="submit" className="w-full py-3 rounded-xl text-sm font-semibold text-white cursor-pointer" style={{ backgroundColor: 'var(--brand-primary)' }}>
            Submit commitment request
          </button>
        </form>
      </ModalDialog>
    </div>
  );
};
