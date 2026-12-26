import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Droplets, Plus, Zap } from 'lucide-react';
import {
  EmptyState,
  FieldLabel,
  InlineAlert,
  MetricTile,
  ModalDialog,
  SectionHeader,
  SkeletonRows,
  inputClassName,
  inputStyle,
} from '../UiPrimitives';
import { apiRequest } from '../../lib/api';
import { formatDate, formatMoney, parseMajorToMinor } from '../../lib/format';
import type { Campus, UtilityBillRecord, UtilityCategory } from '../../types';

const UTILITY_CATEGORIES: UtilityCategory[] = [
  'Water',
  'Electricity',
  'Gas',
  'Internet',
  'Waste Collection',
  'Generator Fuel',
  'Security Services',
  'Rent',
  'Other',
];

interface UtilitiesPayload {
  bills: UtilityBillRecord[];
  summary: {
    outstandingMinor: number;
    outstandingCount: number;
    overdueCount: number;
    upcomingDueCount: number;
    paidTodayMinor: number;
    paidWeekMinor: number;
    paidMonthMinor: number;
    paidYearMinor: number;
    budgetAllocatedMinor: number;
    duplicateFlagsCount: number;
    unusualConsumptionCount: number;
  };
  byCategory: { category: UtilityCategory; count: number; paidMinor: number; outstandingMinor: number }[];
  capabilities: {
    canApprove: boolean;
    canPay: boolean;
    scopedToCampus: boolean;
  };
}

interface ExecUtilitiesTabProps {
  currency: string;
  campuses: Campus[];
}

export const ExecUtilitiesTab: React.FC<ExecUtilitiesTabProps> = ({ currency, campuses }) => {
  const [data, setData] = useState<UtilitiesPayload | null>(null);
  const [campusFilter, setCampusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [form, setForm] = useState({
    category: 'Electricity' as UtilityCategory,
    campusId: '',
    supplier: '',
    invoiceNumber: '',
    billingPeriod: '',
    consumptionQty: '',
    consumptionUnit: 'kWh',
    amount: '',
    dueDate: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
    notes: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const q = campusFilter ? `?campusId=${encodeURIComponent(campusFilter)}` : '';
      const res = await apiRequest<UtilitiesPayload>(`/api/utilities${q}`);
      setData(res);
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Unable to load utilities.' });
    } finally {
      setLoading(false);
    }
  }, [campusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSubmitBill = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const amountMinor = parseMajorToMinor(form.amount);
      if (!amountMinor || amountMinor <= 0) {
        setFeedback({ type: 'error', text: 'Enter a valid positive bill amount.' });
        return;
      }
      const res = await apiRequest<{ bill: UtilityBillRecord }>('/api/utilities', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          amountMinor,
          consumptionQty: form.consumptionQty ? Number(form.consumptionQty) : undefined,
        }),
      });
      setModalOpen(false);
      setForm({
        category: 'Electricity', campusId: '', supplier: '', invoiceNumber: '', billingPeriod: '',
        consumptionQty: '', consumptionUnit: 'kWh', amount: '', dueDate: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10), notes: '',
      });
      setFeedback({
        type: 'success',
        text: res.bill.duplicateFlag
          ? 'Bill logged — flagged as a potential duplicate invoice for review.'
          : res.bill.unusualConsumptionFlag
            ? 'Bill logged — flagged for unusual consumption (>40% above average).'
            : 'Utility bill submitted for verification.',
      });
      await load();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Failed to submit utility bill.' });
    }
  };

  const handleAction = async (id: string, action: 'verify' | 'approve' | 'pay' | 'reject') => {
    try {
      await apiRequest(`/api/utilities/${encodeURIComponent(id)}/action`, {
        method: 'PATCH',
        body: JSON.stringify({ action }),
      });
      setFeedback({
        type: 'success',
        text:
          action === 'pay'
            ? 'Utility bill settled and reconciled into Finance (single linked expense, zero double-counting).'
            : `Utility bill marked as ${action}.`,
      });
      await load();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Action failed.' });
    }
  };

  if (loading || !data) return <SkeletonRows rows={4} />;

  const todayStr = new Date().toISOString().slice(0, 10);

  return (
    <div className="space-y-[34px]">
      <SectionHeader
        title="Utilities & Campus Operations"
        subtitle="Track water, electricity, gas, internet, fuel, security, and rent. Bills follow Submitted → Verified → Approved → Paid (reconciled once in Finance)."
        action={
          <div className="flex flex-wrap items-center gap-2">
            {!data.capabilities.scopedToCampus && campuses.length > 0 && (
              <select
                aria-label="Filter by campus"
                value={campusFilter}
                onChange={(e) => setCampusFilter(e.target.value)}
                className="px-3 py-2 rounded-xl border text-xs font-medium bg-white"
                style={{ borderColor: 'var(--brand-border)' }}
              >
                <option value="">All campuses</option>
                {campuses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            )}
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer"
              style={{ backgroundColor: 'var(--brand-primary)' }}
            >
              <Plus className="w-3.5 h-3.5" /> Record utility bill
            </button>
          </div>
        }
      />

      {feedback && <InlineAlert type={feedback.type} message={feedback.text} onDismiss={() => setFeedback(null)} />}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-[21px]">
        <MetricTile label="Outstanding utility bills" value={formatMoney(data.summary.outstandingMinor, currency)} detail={`${data.summary.outstandingCount} bill(s) · ${data.summary.overdueCount} overdue`} />
        <MetricTile label="Paid this month" value={formatMoney(data.summary.paidMonthMinor, currency)} detail={`Today: ${formatMoney(data.summary.paidTodayMinor, currency)}`} />
        <MetricTile label="Paid this year" value={formatMoney(data.summary.paidYearMinor, currency)} detail={data.summary.budgetAllocatedMinor > 0 ? `Budget: ${formatMoney(data.summary.budgetAllocatedMinor, currency)}` : 'No budget set yet'} />
        <MetricTile label="Alerts & flags" value={data.summary.overdueCount + data.summary.duplicateFlagsCount + data.summary.unusualConsumptionCount} detail={`${data.summary.upcomingDueCount} due within 7 days`} />
      </div>

      {data.byCategory.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {data.byCategory.map((c) => (
            <div key={c.category} className="p-4 rounded-xl border text-xs space-y-1" style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-border)' }}>
              <div className="font-bold flex items-center gap-1.5">
                {c.category === 'Water' ? <Droplets className="w-3.5 h-3.5 text-teal-700" /> : <Zap className="w-3.5 h-3.5 text-teal-700" />}
                {c.category} ({c.count})
              </div>
              <div className="flex justify-between"><span>Paid</span><span className="font-semibold tabular-nums">{formatMoney(c.paidMinor, currency)}</span></div>
              <div className="flex justify-between"><span>Outstanding</span><span className="font-semibold tabular-nums">{formatMoney(c.outstandingMinor, currency)}</span></div>
            </div>
          ))}
        </div>
      )}

      {data.bills.length === 0 ? (
        <EmptyState
          title="No utility bills recorded yet"
          description="Submit water, electricity, gas, internet, fuel, security, or rent invoices to track consumption, detect duplicates, and reconcile payments with Finance."
        />
      ) : (
        <div className="p-5 sm:p-[28px] rounded-2xl border divide-y" style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-border)' }}>
          {data.bills.map((b) => {
            const isOverdue = b.status !== 'Paid' && b.status !== 'Rejected' && b.dueDate < todayStr;
            return (
              <div key={b.id} className="py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-sm">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold">{b.category} — {b.supplier}</span>
                    <span className="text-xs font-mono" style={{ color: 'var(--brand-text-muted)' }}>Inv: {b.invoiceNumber}</span>
                    {isOverdue && <span className="text-xs font-semibold text-red-700">Overdue</span>}
                    {b.duplicateFlag && <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800"><AlertTriangle className="w-3 h-3" /> Potential duplicate</span>}
                    {b.unusualConsumptionFlag && <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800"><AlertTriangle className="w-3 h-3" /> High consumption</span>}
                  </div>
                  <div className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>
                    Period: {b.billingPeriod} · Due {formatDate(b.dueDate)} · Officer: {b.responsibleOfficer}
                    {typeof b.consumptionQty === 'number' ? ` · ${b.consumptionQty} ${b.consumptionUnit || 'units'}` : ''}
                    {b.linkedExpenseId ? ' · Reconciled in Finance' : ''}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <span className="font-bold tabular-nums mr-2">{formatMoney(b.amountMinor, currency)}</span>
                  <span className="text-xs font-semibold" style={{ color: 'var(--brand-primary)' }}>{b.status}</span>
                  {b.status === 'Submitted' && (
                    <button type="button" onClick={() => void handleAction(b.id, 'verify')} className="px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer" style={{ borderColor: 'var(--brand-border)' }}>
                      Verify
                    </button>
                  )}
                  {b.status === 'Verified' && data.capabilities.canApprove && (
                    <button type="button" onClick={() => void handleAction(b.id, 'approve')} className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white cursor-pointer" style={{ backgroundColor: 'var(--brand-primary)' }}>
                      Approve
                    </button>
                  )}
                  {b.status === 'Approved' && data.capabilities.canPay && (
                    <button type="button" onClick={() => void handleAction(b.id, 'pay')} className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white cursor-pointer" style={{ backgroundColor: '#134E4A' }}>
                      Mark Paid
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ModalDialog open={modalOpen} onClose={() => setModalOpen(false)} title="Record campus utility bill">
        <form onSubmit={handleSubmitBill} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <FieldLabel required>Category</FieldLabel>
              <select className={inputClassName} style={inputStyle} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as UtilityCategory })}>
                {UTILITY_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <FieldLabel>Campus</FieldLabel>
              <select className={inputClassName} style={inputStyle} value={form.campusId} onChange={(e) => setForm({ ...form, campusId: e.target.value })}>
                <option value="">Default / Main campus</option>
                {campuses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <FieldLabel required>Supplier / Utility provider</FieldLabel>
              <input required className={inputClassName} style={inputStyle} value={form.supplier} onChange={(e) => setForm({ ...form, supplier: e.target.value })} placeholder="e.g. Umeme, NWSC" />
            </div>
            <div>
              <FieldLabel required>Invoice number</FieldLabel>
              <input required className={inputClassName} style={inputStyle} value={form.invoiceNumber} onChange={(e) => setForm({ ...form, invoiceNumber: e.target.value })} />
            </div>
            <div>
              <FieldLabel required>Billing period</FieldLabel>
              <input required className={inputClassName} style={inputStyle} value={form.billingPeriod} onChange={(e) => setForm({ ...form, billingPeriod: e.target.value })} placeholder="e.g. Dec 2026" />
            </div>
            <div>
              <FieldLabel required>Amount due ({currency})</FieldLabel>
              <input type="number" min="0.01" step="0.01" required className={inputClassName} style={inputStyle} value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
            </div>
            <div>
              <FieldLabel>Consumption qty</FieldLabel>
              <input type="number" min="0" step="0.1" className={inputClassName} style={inputStyle} value={form.consumptionQty} onChange={(e) => setForm({ ...form, consumptionQty: e.target.value })} />
            </div>
            <div>
              <FieldLabel>Unit (kWh, m³, L, mo)</FieldLabel>
              <input className={inputClassName} style={inputStyle} value={form.consumptionUnit} onChange={(e) => setForm({ ...form, consumptionUnit: e.target.value })} />
            </div>
          </div>
          <div>
            <FieldLabel required>Due date</FieldLabel>
            <input type="date" required className={inputClassName} style={inputStyle} value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} />
          </div>
          <div>
            <FieldLabel>Notes</FieldLabel>
            <textarea rows={2} className={inputClassName} style={inputStyle} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </div>
          <button type="submit" className="w-full py-2.5 rounded-xl text-sm font-semibold text-white cursor-pointer" style={{ backgroundColor: 'var(--brand-primary)' }}>
            Submit utility bill
          </button>
        </form>
      </ModalDialog>
    </div>
  );
};
