import React, { useCallback, useEffect, useState } from 'react';
import { Lock, Plus } from 'lucide-react';
import {
  EmptyState,
  FieldLabel,
  InlineAlert,
  ModalDialog,
  SectionHeader,
  SkeletonRows,
  inputClassName,
  inputStyle,
} from '../UiPrimitives';
import { apiRequest } from '../../lib/api';
import { formatDate, formatMoney } from '../../lib/format';
import type { ModuleKey, OperationsRecord } from '../../types';

const OPS_LIST: { key: Extract<ModuleKey, 'boarding' | 'transport' | 'catering' | 'maintenance' | 'procurement' | 'inventory'>; label: string; desc: string }[] = [
  { key: 'boarding', label: 'Boarding', desc: 'Dormitories, occupancy, and pastoral checks.' },
  { key: 'transport', label: 'Transport', desc: 'Routes, vehicles, schedules, and safety checks.' },
  { key: 'catering', label: 'Catering', desc: 'Meal plans, dining schedules, and kitchen inventory.' },
  { key: 'maintenance', label: 'Maintenance', desc: 'Work orders, repairs, and facilities inspections.' },
  { key: 'procurement', label: 'Procurement', desc: 'Vendor quotes, purchase requests, and deliveries.' },
  { key: 'inventory', label: 'Inventory', desc: 'School assets, equipment, and stock tracking.' },
];

const STATUSES: OperationsRecord['status'][] = ['Active', 'Pending', 'In Progress', 'Completed', 'Overdue', 'Low Stock'];

interface ExecOperationsModuleTabProps {
  currency: string;
  onNavigateSettings: () => void;
}

export const ExecOperationsModuleTab: React.FC<ExecOperationsModuleTabProps> = ({
  currency,
  onNavigateSettings,
}) => {
  const [selected, setSelected] = useState(OPS_LIST[0].key);
  const [enabled, setEnabled] = useState(false);
  const [records, setRecords] = useState<OperationsRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [restrictedError, setRestrictedError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const [form, setForm] = useState({
    title: '',
    category: 'General',
    assignee: '',
    locationOrRoute: '',
    quantity: '',
    estimatedCost: '',
    dueDate: '',
    status: 'Pending' as OperationsRecord['status'],
    notes: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    setRestrictedError(null);
    try {
      const res = await apiRequest<{ module: string; enabled: boolean; records: OperationsRecord[] }>(
        `/api/exec/operations/${selected}`,
      );
      setEnabled(res.enabled);
      setRecords(res.records);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to load operations module.';
      if (msg.toLowerCase().includes('authorization')) {
        setRestrictedError(msg);
      } else {
        setFeedback({ type: 'error', text: msg });
      }
    } finally {
      setLoading(false);
    }
  }, [selected]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest(`/api/exec/operations/${selected}`, {
        method: 'POST',
        body: JSON.stringify({
          title: form.title,
          category: form.category,
          assignee: form.assignee || undefined,
          locationOrRoute: form.locationOrRoute || undefined,
          quantity: form.quantity ? Number(form.quantity) : undefined,
          estimatedCostMinor: form.estimatedCost ? Math.round(Number(form.estimatedCost) * 100) : undefined,
          dueDate: form.dueDate || undefined,
          status: form.status,
          notes: form.notes || undefined,
        }),
      });
      setModalOpen(false);
      setForm({ title: '', category: 'General', assignee: '', locationOrRoute: '', quantity: '', estimatedCost: '', dueDate: '', status: 'Pending', notes: '' });
      setFeedback({ type: 'success', text: 'Operations record created.' });
      await load();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Failed to create record.' });
    }
  };

  const handleStatusChange = async (id: string, status: OperationsRecord['status']) => {
    try {
      await apiRequest(`/api/exec/operations/${selected}/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await load();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Failed to update status.' });
    }
  };

  const currentMeta = OPS_LIST.find((m) => m.key === selected)!;

  return (
    <div className="space-y-[34px]">
      <SectionHeader
        title="Campus Operations"
        subtitle="Optional operational modules. Disabled modules show zero fabricated metrics."
        action={
          enabled && !restrictedError ? (
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer"
              style={{ backgroundColor: 'var(--brand-primary)' }}
            >
              <Plus className="w-3.5 h-3.5" /> Add {currentMeta.label.toLowerCase()} record
            </button>
          ) : undefined
        }
      />

      {/* Module Selector */}
      <div className="flex flex-wrap gap-2">
        {OPS_LIST.map((m) => (
          <button
            key={m.key}
            type="button"
            onClick={() => setSelected(m.key)}
            className="px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer transition-colors"
            style={{
              backgroundColor: selected === m.key ? 'var(--brand-primary)' : 'var(--brand-surface)',
              borderColor: selected === m.key ? 'var(--brand-primary)' : 'var(--brand-border)',
              color: selected === m.key ? '#FFFFFF' : 'var(--brand-text)',
            }}
          >
            {m.label}
          </button>
        ))}
      </div>

      {feedback && <InlineAlert type={feedback.type} message={feedback.text} onDismiss={() => setFeedback(null)} />}

      {loading ? (
        <SkeletonRows rows={4} />
      ) : restrictedError ? (
        <div
          className="p-6 rounded-2xl border flex items-start gap-3"
          style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-border)' }}
        >
          <Lock className="w-5 h-5 shrink-0 mt-0.5" style={{ color: 'var(--brand-primary)' }} />
          <div>
            <h3 className="text-sm font-bold">Authorized operations access required</h3>
            <p className="text-xs mt-1" style={{ color: 'var(--brand-text-muted)' }}>{restrictedError}</p>
          </div>
        </div>
      ) : !enabled ? (
        <EmptyState
          title={`${currentMeta.label} module is currently disabled`}
          description={`${currentMeta.desc} Enable this module in Settings → Modules to track live institutional records. Historical entries are preserved when disabled.`}
          action={
            <button
              type="button"
              onClick={onNavigateSettings}
              className="px-4 py-2.5 rounded-xl text-sm font-semibold text-white cursor-pointer"
              style={{ backgroundColor: 'var(--brand-primary)' }}
            >
              Open Settings &amp; Modules
            </button>
          }
        />
      ) : records.length === 0 ? (
        <EmptyState
          title={`No ${currentMeta.label.toLowerCase()} records yet`}
          description={currentMeta.desc}
          action={
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="px-4 py-2.5 rounded-xl text-sm font-semibold text-white cursor-pointer"
              style={{ backgroundColor: 'var(--brand-primary)' }}
            >
              Create first record
            </button>
          }
        />
      ) : (
        <div
          className="p-5 sm:p-[28px] rounded-2xl border divide-y"
          style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-border)' }}
        >
          {records.map((r) => (
            <div key={r.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm">
              <div className="min-w-0 space-y-1">
                <div className="font-bold break-words">{r.title}</div>
                <div className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>
                  {r.category}
                  {r.locationOrRoute ? ` · ${r.locationOrRoute}` : ''}
                  {r.assignee ? ` · ${r.assignee}` : ''}
                  {r.dueDate ? ` · Due ${formatDate(r.dueDate)}` : ''}
                  {typeof r.estimatedCostMinor === 'number' ? ` · ${formatMoney(r.estimatedCostMinor, currency)}` : ''}
                </div>
                {r.notes && <div className="text-xs break-words" style={{ color: 'var(--brand-text-muted)' }}>{r.notes}</div>}
              </div>
              <select
                aria-label="Update status"
                value={r.status}
                onChange={(e) => void handleStatusChange(r.id, e.target.value as OperationsRecord['status'])}
                className="px-3 py-1.5 rounded-lg border text-xs font-semibold shrink-0"
                style={{ borderColor: 'var(--brand-border)', backgroundColor: 'var(--brand-surface-alt)' }}
              >
                {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
          ))}
        </div>
      )}

      <ModalDialog open={modalOpen} onClose={() => setModalOpen(false)} title={`Add ${currentMeta.label} record`}>
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <FieldLabel required>Title</FieldLabel>
            <input required className={inputClassName} style={inputStyle} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <FieldLabel>Category</FieldLabel>
              <input className={inputClassName} style={inputStyle} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} />
            </div>
            <div>
              <FieldLabel>Status</FieldLabel>
              <select className={inputClassName} style={inputStyle} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as OperationsRecord['status'] })}>
                {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div>
              <FieldLabel>Location / route</FieldLabel>
              <input className={inputClassName} style={inputStyle} value={form.locationOrRoute} onChange={(e) => setForm({ ...form, locationOrRoute: e.target.value })} />
            </div>
            <div>
              <FieldLabel>Assignee / vendor</FieldLabel>
              <input className={inputClassName} style={inputStyle} value={form.assignee} onChange={(e) => setForm({ ...form, assignee: e.target.value })} />
            </div>
            <div>
              <FieldLabel>Due date</FieldLabel>
              <input type="date" className={inputClassName} style={inputStyle} value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} />
            </div>
            <div>
              <FieldLabel>Est. cost ({currency})</FieldLabel>
              <input type="number" min={0} step="0.01" className={inputClassName} style={inputStyle} value={form.estimatedCost} onChange={(e) => setForm({ ...form, estimatedCost: e.target.value })} />
            </div>
          </div>
          <div>
            <FieldLabel>Notes</FieldLabel>
            <textarea rows={2} className={inputClassName} style={inputStyle} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </div>
          <button type="submit" className="w-full py-2.5 rounded-xl text-sm font-semibold text-white cursor-pointer" style={{ backgroundColor: 'var(--brand-primary)' }}>
            Save record
          </button>
        </form>
      </ModalDialog>
    </div>
  );
};
