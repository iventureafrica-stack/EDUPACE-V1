import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  History,
  LayoutDashboard,
  Plus,
  Printer,
  Receipt,
  RotateCcw,
  Wallet,
} from 'lucide-react';
import { PortalShell, type NavItem } from './PortalShell';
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
} from './UiPrimitives';
import { apiRequest } from '../lib/api';
import { downloadCsv, downloadExcelXml, formatDate, formatMoney, parseMajorToMinor } from '../lib/format';
import type {
  AuditEntry,
  FeeStructure,
  FinancialPayment,
  Institution,
  InvoiceWithBalance,
  PortalRole,
  SchoolClass,
  ThemeId,
  UserProfile,
} from '../types';

interface FinanceOverviewData {
  totals: {
    invoicedMinor: number;
    discountsMinor: number;
    verifiedCollectedMinor: number;
    pendingVerificationMinor: number;
    outstandingMinor: number;
  };
  feeStructures: FeeStructure[];
  invoices: (InvoiceWithBalance & { studentName: string; studentNumber: string; className: string })[];
  payments: (FinancialPayment & { studentName: string; invoiceNumber: string })[];
  classSummaries: {
    classId: string;
    className: string;
    invoicesCount: number;
    invoicedMinor: number;
    collectedMinor: number;
    pendingMinor: number;
    outstandingMinor: number;
  }[];
}

interface FinancePortalProps {
  institution: Institution;
  user: UserProfile;
  theme: ThemeId;
  onThemeChange: (t: ThemeId) => void;
  onLogout: () => void;
  onSwitchSandboxPortal?: (role: PortalRole) => void;
}

export const FinancePortal: React.FC<FinancePortalProps> = ({
  institution,
  user,
  theme,
  onThemeChange,
  onLogout,
  onSwitchSandboxPortal,
}) => {
  const [tab, setTab] = useState('overview');
  const [data, setData] = useState<FinanceOverviewData | null>(null);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [students, setStudents] = useState<UserProfile[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Forms
  const [feeOpen, setFeeOpen] = useState(false);
  const [feeForm, setFeeForm] = useState({ classId: '', termName: 'Term 1', name: '', amount: '', dueDate: '' });
  const [invOpen, setInvOpen] = useState(false);
  const [invForm, setInvForm] = useState({ studentId: '', classId: '', termName: 'Term 1', description: '', amount: '', discount: '0', discountReason: '', dueDate: '' });
  const [payOpen, setPayOpen] = useState(false);
  const [payForm, setPayForm] = useState({ invoiceId: '', amount: '', reference: '', method: 'Bank Transfer', notes: '' });
  const [reversalTarget, setReversalTarget] = useState<FinancialPayment | null>(null);
  const [reversalReason, setReversalReason] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [fin, cls, usr, aud] = await Promise.all([
        apiRequest<FinanceOverviewData>('/api/finance/overview'),
        apiRequest<{ classes: SchoolClass[] }>('/api/classes'),
        apiRequest<{ users: UserProfile[] }>('/api/users?role=student'),
        apiRequest<{ logs: AuditEntry[] }>('/api/audit-logs'),
      ]);
      setData(fin);
      setClasses(cls.classes);
      setStudents(usr.users);
      setAuditLogs(aud.logs);
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Unable to load finance ledger.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const exportCsv = () => {
    if (!data) return;
    downloadCsv(
      `${institution.code}-finance-ledger.csv`,
      ['Receipt/Ref', 'Invoice', 'Student', 'Method', 'Status', 'Amount', 'Date'],
      data.payments.map((p) => [p.receiptNumber || p.reference, p.invoiceNumber, p.studentName, p.method, p.status, p.amountMinor / 100, p.createdAt]),
    );
  };

  const exportExcel = () => {
    if (!data) return;
    downloadExcelXml(
      `${institution.code}-class-finance.xls`,
      'Class Financial Summary',
      ['Class', 'Invoices', 'Invoiced', 'Verified Collected', 'Pending', 'Outstanding'],
      data.classSummaries.map((c) => [c.className, c.invoicesCount, c.invoicedMinor / 100, c.collectedMinor / 100, c.pendingMinor / 100, c.outstandingMinor / 100]),
    );
  };

  const navItems: NavItem[] = [
    { id: 'overview', label: 'Reconciliation', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'structures', label: 'Fee structures', icon: <Wallet className="w-4 h-4" /> },
    { id: 'invoices', label: 'Invoices & discounts', icon: <FileText className="w-4 h-4" /> },
    {
      id: 'payments',
      label: 'Payments & receipts',
      icon: <Receipt className="w-4 h-4" />,
      badge: data?.payments.filter((p) => p.status === 'pending').length || undefined,
    },
    { id: 'audit', label: 'Audit history', icon: <History className="w-4 h-4" /> },
  ];

  return (
    <PortalShell
      institution={institution}
      user={user}
      portalTitle="Finance Portal"
      bannerSubtitle={`Currency: ${institution.currency} · Pending payments never reduce balances until verified.`}
      navItems={navItems}
      activeTab={tab}
      onTabChange={setTab}
      theme={theme}
      onThemeChange={onThemeChange}
      onLogout={onLogout}
      onSwitchSandboxPortal={onSwitchSandboxPortal}
      bannerActions={
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={exportCsv} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-white/15 hover:bg-white/25 cursor-pointer">
            <Download className="w-3.5 h-3.5" /> CSV
          </button>
          <button type="button" onClick={exportExcel} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-white/15 hover:bg-white/25 cursor-pointer">
            <FileSpreadsheet className="w-3.5 h-3.5" /> Excel
          </button>
          <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-white text-slate-900 cursor-pointer">
            <Printer className="w-3.5 h-3.5" /> PDF
          </button>
        </div>
      }
    >
      <div className="space-y-6">
        {feedback && <InlineAlert type={feedback.type} message={feedback.text} onDismiss={() => setFeedback(null)} />}
        {loading || !data ? (
          <SkeletonRows rows={4} />
        ) : (
          <>
            {tab === 'overview' && (
              <div className="space-y-6">
                <SectionHeader
                  title="Financial reconciliation"
                  subtitle="Immutable double-entry ledger reconciled solely against verified transactions."
                  action={
                    <button
                      type="button"
                      onClick={() => setPayOpen(true)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer"
                      style={{ backgroundColor: 'var(--brand-primary)' }}
                    >
                      <Plus className="w-3.5 h-3.5" /> Record payment
                    </button>
                  }
                />
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  <MetricTile label="Net invoiced" value={formatMoney(data.totals.invoicedMinor, institution.currency)} detail={`Discounts: ${formatMoney(data.totals.discountsMinor, institution.currency)}`} />
                  <MetricTile label="Verified collected" value={formatMoney(data.totals.verifiedCollectedMinor, institution.currency)} />
                  <MetricTile label="Pending verification" value={formatMoney(data.totals.pendingVerificationMinor, institution.currency)} detail="Excluded from balance" />
                  <MetricTile label="Outstanding balance" value={formatMoney(data.totals.outstandingMinor, institution.currency)} />
                </div>

                <div className="overflow-hidden rounded-xl border" style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-border)' }}>
                  <div className="hidden md:block">
                    <table className="w-full table-fixed text-sm">
                      <thead>
                        <tr className="text-xs border-b" style={{ color: 'var(--brand-text-muted)', borderColor: 'var(--brand-border)' }}>
                          <th className="px-4 py-3 text-left font-medium w-[24%]">Class</th>
                          <th className="px-4 py-3 text-right font-medium w-[19%]">Invoiced</th>
                          <th className="px-4 py-3 text-right font-medium w-[19%]">Verified</th>
                          <th className="px-4 py-3 text-right font-medium w-[19%]">Pending</th>
                          <th className="px-4 py-3 text-right font-medium w-[19%]">Outstanding</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y" style={{ borderColor: 'var(--brand-border)' }}>
                        {data.classSummaries.map((c) => (
                          <tr key={c.classId}>
                            <td className="px-4 py-3 font-medium break-words">{c.className}</td>
                            <td className="px-4 py-3 text-right tabular-nums break-words">{formatMoney(c.invoicedMinor, institution.currency)}</td>
                            <td className="px-4 py-3 text-right tabular-nums break-words">{formatMoney(c.collectedMinor, institution.currency)}</td>
                            <td className="px-4 py-3 text-right tabular-nums break-words">{formatMoney(c.pendingMinor, institution.currency)}</td>
                            <td className="px-4 py-3 text-right font-bold tabular-nums break-words">{formatMoney(c.outstandingMinor, institution.currency)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="md:hidden divide-y" style={{ borderColor: 'var(--brand-border)' }}>
                    {data.classSummaries.map((c) => (
                      <div key={c.classId} className="p-4 space-y-1.5 text-xs">
                        <div className="font-semibold text-sm break-words">{c.className}</div>
                        <div className="grid grid-cols-2 gap-x-4 gap-y-1">
                          <span style={{ color: 'var(--brand-text-muted)' }}>Invoiced</span>
                          <span className="text-right tabular-nums">{formatMoney(c.invoicedMinor, institution.currency)}</span>
                          <span style={{ color: 'var(--brand-text-muted)' }}>Verified</span>
                          <span className="text-right tabular-nums">{formatMoney(c.collectedMinor, institution.currency)}</span>
                          <span style={{ color: 'var(--brand-text-muted)' }}>Pending</span>
                          <span className="text-right tabular-nums">{formatMoney(c.pendingMinor, institution.currency)}</span>
                          <span className="font-medium">Outstanding</span>
                          <span className="text-right font-bold tabular-nums">{formatMoney(c.outstandingMinor, institution.currency)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {tab === 'structures' && (
              <div className="space-y-6">
                <SectionHeader
                  title="Fee structures"
                  action={
                    <button type="button" onClick={() => setFeeOpen(true)} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer" style={{ backgroundColor: 'var(--brand-primary)' }}>
                      <Plus className="w-3.5 h-3.5" /> New fee structure
                    </button>
                  }
                />
                {data.feeStructures.length === 0 ? (
                  <EmptyState title="No fee structures configured" description="Create fee items tailored to your institution's currency, classes, and terms." />
                ) : (
                  <div className="space-y-2">
                    {data.feeStructures.map((f) => (
                      <div key={f.id} className="p-4 rounded-xl flex justify-between text-sm" style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}>
                        <div>
                          <div className="font-semibold">{f.name}</div>
                          <div className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>
                            {classes.find((c) => c.id === f.classId)?.name || 'Class'} · {f.termName} · Due {formatDate(f.dueDate)}
                          </div>
                        </div>
                        <span className="font-bold tabular-nums">{formatMoney(f.amountMinor, institution.currency)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {tab === 'invoices' && (
              <div className="space-y-6">
                <SectionHeader
                  title="Student invoices & exemptions"
                  action={
                    <button type="button" onClick={() => setInvOpen(true)} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer" style={{ backgroundColor: 'var(--brand-primary)' }}>
                      <Plus className="w-3.5 h-3.5" /> Issue invoice
                    </button>
                  }
                />
                {data.invoices.length === 0 ? (
                  <EmptyState title="No student invoices issued" description="Issue invoices to track verified payments, pending submissions, and outstanding balances." />
                ) : (
                  <div className="overflow-hidden rounded-xl border" style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-border)' }}>
                    <div className="hidden md:block">
                      <table className="w-full table-fixed text-sm">
                        <thead>
                          <tr className="text-xs border-b" style={{ color: 'var(--brand-text-muted)', borderColor: 'var(--brand-border)' }}>
                            <th className="px-4 py-3 text-left font-medium w-[17%]">Invoice</th>
                            <th className="px-4 py-3 text-left font-medium w-[23%]">Student</th>
                            <th className="px-4 py-3 text-right font-medium w-[16%]">Net due</th>
                            <th className="px-4 py-3 text-right font-medium w-[16%]">Verified</th>
                            <th className="px-4 py-3 text-right font-medium w-[16%]">Outstanding</th>
                            <th className="px-4 py-3 text-left font-medium w-[12%]">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y" style={{ borderColor: 'var(--brand-border)' }}>
                          {data.invoices.map((i) => (
                            <tr key={i.id}>
                              <td className="px-4 py-3 font-mono text-xs break-all">{i.invoiceNumber}</td>
                              <td className="px-4 py-3 break-words">{i.studentName}</td>
                              <td className="px-4 py-3 text-right tabular-nums break-words">{formatMoney(i.netDueMinor, institution.currency)}</td>
                              <td className="px-4 py-3 text-right tabular-nums break-words">{formatMoney(i.verifiedPaidMinor, institution.currency)}</td>
                              <td className="px-4 py-3 text-right font-bold tabular-nums break-words">{formatMoney(i.outstandingMinor, institution.currency)}</td>
                              <td className="px-4 py-3 text-xs font-medium break-words">{i.status}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <div className="md:hidden divide-y" style={{ borderColor: 'var(--brand-border)' }}>
                      {data.invoices.map((i) => (
                        <div key={i.id} className="p-4 space-y-1.5 text-xs">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-semibold text-sm break-words">{i.studentName}</div>
                              <div className="font-mono break-all" style={{ color: 'var(--brand-text-muted)' }}>{i.invoiceNumber}</div>
                            </div>
                            <span className="font-semibold shrink-0">{i.status}</span>
                          </div>
                          <div className="flex justify-between gap-2">
                            <span style={{ color: 'var(--brand-text-muted)' }}>Net / Verified</span>
                            <span className="tabular-nums">{formatMoney(i.netDueMinor, institution.currency)} / {formatMoney(i.verifiedPaidMinor, institution.currency)}</span>
                          </div>
                          <div className="flex justify-between gap-2">
                            <span className="font-medium">Outstanding</span>
                            <span className="font-bold tabular-nums">{formatMoney(i.outstandingMinor, institution.currency)}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {tab === 'payments' && (
              <div className="space-y-6">
                <SectionHeader
                  title="Payments, verification & receipts"
                  subtitle="Verify incoming references to issue receipts and reduce balances; reversals create immutable negative entries."
                  action={
                    <button type="button" onClick={() => setPayOpen(true)} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer" style={{ backgroundColor: 'var(--brand-primary)' }}>
                      <Plus className="w-3.5 h-3.5" /> Log payment
                    </button>
                  }
                />
                {data.payments.length === 0 ? (
                  <EmptyState title="No payment transactions yet" description="Logged and guardian-submitted payments appear here for verification." />
                ) : (
                  <div className="space-y-3">
                    {data.payments.map((p) => (
                      <div key={p.id} className="p-5 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4" style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}>
                        <div>
                          <div className="text-xs font-mono" style={{ color: 'var(--brand-text-muted)' }}>
                            {p.receiptNumber || p.reference} · {p.invoiceNumber} · {p.method} · <strong>{p.status}</strong>
                          </div>
                          <div className="font-bold text-sm mt-0.5">{p.studentName}</div>
                          {p.notes && <div className="text-xs mt-1" style={{ color: 'var(--brand-text-muted)' }}>{p.notes}</div>}
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <span className="font-bold tabular-nums">{formatMoney(p.amountMinor, institution.currency)}</span>
                          {p.status === 'pending' && (
                            <>
                              <button
                                type="button"
                                onClick={async () => {
                                  await apiRequest(`/api/finance/payments/${encodeURIComponent(p.id)}/verify`, { method: 'POST' });
                                  setFeedback({ type: 'success', text: `Payment verified and receipt issued.` });
                                  await loadAll();
                                }}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-white cursor-pointer"
                                style={{ backgroundColor: 'var(--brand-primary)' }}
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" /> Verify
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  await apiRequest(`/api/finance/payments/${encodeURIComponent(p.id)}/reject`, { method: 'POST', body: JSON.stringify({ reason: 'Not matched' }) });
                                  await loadAll();
                                }}
                                className="px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer"
                                style={{ borderColor: 'var(--brand-border)' }}
                              >
                                Reject
                              </button>
                            </>
                          )}
                          {p.status === 'verified' && p.amountMinor > 0 && !data.payments.some((r) => r.reversalOfPaymentId === p.id) && (
                            <button
                              type="button"
                              onClick={() => setReversalTarget(p)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer"
                              style={{ borderColor: 'var(--brand-border)' }}
                            >
                              <RotateCcw className="w-3.5 h-3.5" /> Reverse
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {tab === 'audit' && (
              <div className="space-y-4">
                <SectionHeader title="Auditable transaction history" />
                <div className="overflow-hidden rounded-xl border" style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-border)' }}>
                  <div className="hidden md:block">
                    <table className="w-full table-fixed text-xs">
                      <thead>
                        <tr className="border-b" style={{ color: 'var(--brand-text-muted)', borderColor: 'var(--brand-border)' }}>
                          <th className="px-4 py-2.5 text-left font-medium w-[15%]">Date</th>
                          <th className="px-4 py-2.5 text-left font-medium w-[20%]">Actor</th>
                          <th className="px-4 py-2.5 text-left font-medium w-[22%]">Action</th>
                          <th className="px-4 py-2.5 text-left font-medium w-[43%]">Details</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y" style={{ borderColor: 'var(--brand-border)' }}>
                        {auditLogs.map((l) => (
                          <tr key={l.id}>
                            <td className="px-4 py-2.5 tabular-nums break-words">{formatDate(l.createdAt)}</td>
                            <td className="px-4 py-2.5 break-words">{l.actorName}</td>
                            <td className="px-4 py-2.5 font-mono break-all">{l.action}</td>
                            <td className="px-4 py-2.5 break-words">{l.details}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="md:hidden divide-y" style={{ borderColor: 'var(--brand-border)' }}>
                    {auditLogs.map((l) => (
                      <div key={l.id} className="p-4 space-y-1 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold break-words">{l.actorName}</span>
                          <span className="tabular-nums shrink-0" style={{ color: 'var(--brand-text-muted)' }}>{formatDate(l.createdAt)}</span>
                        </div>
                        <div className="font-mono break-all" style={{ color: 'var(--brand-primary)' }}>{l.action}</div>
                        <p className="break-words" style={{ color: 'var(--brand-text-muted)' }}>{l.details}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Modals */}
      <ModalDialog open={feeOpen} onClose={() => setFeeOpen(false)} title="Create fee structure">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await apiRequest('/api/finance/fee-structures', {
                method: 'POST',
                body: JSON.stringify({ ...feeForm, amountMinor: parseMajorToMinor(feeForm.amount) }),
              });
              setFeeOpen(false);
              setFeedback({ type: 'success', text: 'Fee structure saved.' });
              await loadAll();
            } catch (err) {
              setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Failed to save fee structure.' });
            }
          }}
          className="space-y-4"
        >
          <select required className={inputClassName} style={inputStyle} value={feeForm.classId} onChange={(e) => setFeeForm({ ...feeForm, classId: e.target.value })}>
            <option value="">Select class</option>
            {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <input required placeholder="Fee name (e.g. Tuition)" className={inputClassName} style={inputStyle} value={feeForm.name} onChange={(e) => setFeeForm({ ...feeForm, name: e.target.value })} />
          <div className="grid grid-cols-2 gap-3">
            <input required type="number" step="0.01" placeholder={`Amount (${institution.currency})`} className={inputClassName} style={inputStyle} value={feeForm.amount} onChange={(e) => setFeeForm({ ...feeForm, amount: e.target.value })} />
            <input required type="date" className={inputClassName} style={inputStyle} value={feeForm.dueDate} onChange={(e) => setFeeForm({ ...feeForm, dueDate: e.target.value })} />
          </div>
          <button type="submit" className="w-full py-2.5 rounded-lg text-sm font-semibold text-white cursor-pointer" style={{ backgroundColor: 'var(--brand-primary)' }}>
            Save fee structure
          </button>
        </form>
      </ModalDialog>

      <ModalDialog open={invOpen} onClose={() => setInvOpen(false)} title="Issue student invoice">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await apiRequest('/api/finance/invoices', {
                method: 'POST',
                body: JSON.stringify({
                  ...invForm,
                  amountMinor: parseMajorToMinor(invForm.amount),
                  discountMinor: parseMajorToMinor(invForm.discount),
                }),
              });
              setInvOpen(false);
              setFeedback({ type: 'success', text: 'Invoice issued.' });
              await loadAll();
            } catch (err) {
              setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Failed to issue invoice.' });
            }
          }}
          className="space-y-4"
        >
          <select required className={inputClassName} style={inputStyle} value={invForm.studentId} onChange={(e) => setInvForm({ ...invForm, studentId: e.target.value })}>
            <option value="">Select student</option>
            {students.map((s) => <option key={s.id} value={s.id}>{s.fullName}</option>)}
          </select>
          <select required className={inputClassName} style={inputStyle} value={invForm.classId} onChange={(e) => setInvForm({ ...invForm, classId: e.target.value })}>
            <option value="">Select class</option>
            {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <input required placeholder="Description" className={inputClassName} style={inputStyle} value={invForm.description} onChange={(e) => setInvForm({ ...invForm, description: e.target.value })} />
          <div className="grid grid-cols-3 gap-3">
            <input required type="number" step="0.01" placeholder="Amount" className={inputClassName} style={inputStyle} value={invForm.amount} onChange={(e) => setInvForm({ ...invForm, amount: e.target.value })} />
            <input type="number" step="0.01" placeholder="Discount" className={inputClassName} style={inputStyle} value={invForm.discount} onChange={(e) => setInvForm({ ...invForm, discount: e.target.value })} />
            <input required type="date" className={inputClassName} style={inputStyle} value={invForm.dueDate} onChange={(e) => setInvForm({ ...invForm, dueDate: e.target.value })} />
          </div>
          <button type="submit" className="w-full py-2.5 rounded-lg text-sm font-semibold text-white cursor-pointer" style={{ backgroundColor: 'var(--brand-primary)' }}>
            Issue invoice
          </button>
        </form>
      </ModalDialog>

      <ModalDialog open={payOpen} onClose={() => setPayOpen(false)} title="Record payment (pending verification)">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await apiRequest('/api/finance/payments', {
                method: 'POST',
                body: JSON.stringify({
                  ...payForm,
                  amountMinor: parseMajorToMinor(payForm.amount),
                  idempotencyKey: `fin-${payForm.invoiceId}-${payForm.reference}`,
                }),
              });
              setPayOpen(false);
              setFeedback({ type: 'success', text: 'Payment logged as pending. Verify it to issue receipt and reduce balance.' });
              await loadAll();
            } catch (err) {
              setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Failed to log payment.' });
            }
          }}
          className="space-y-4"
        >
          <select required className={inputClassName} style={inputStyle} value={payForm.invoiceId} onChange={(e) => setPayForm({ ...payForm, invoiceId: e.target.value })}>
            <option value="">Select invoice</option>
            {data?.invoices.map((i) => (
              <option key={i.id} value={i.id}>
                {i.invoiceNumber} — {i.studentName} ({formatMoney(i.outstandingMinor, institution.currency)} due)
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-3">
            <input required type="number" step="0.01" placeholder="Amount" className={inputClassName} style={inputStyle} value={payForm.amount} onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })} />
            <input required placeholder="Unique reference" className={inputClassName} style={inputStyle} value={payForm.reference} onChange={(e) => setPayForm({ ...payForm, reference: e.target.value })} />
          </div>
          <select className={inputClassName} style={inputStyle} value={payForm.method} onChange={(e) => setPayForm({ ...payForm, method: e.target.value })}>
            <option>Bank Transfer</option>
            <option>Mobile Money</option>
            <option>Card</option>
            <option>Cash</option>
            <option>Cheque</option>
          </select>
          <button type="submit" className="w-full py-2.5 rounded-lg text-sm font-semibold text-white cursor-pointer" style={{ backgroundColor: 'var(--brand-primary)' }}>
            Log pending payment
          </button>
        </form>
      </ModalDialog>

      <ModalDialog open={Boolean(reversalTarget)} onClose={() => setReversalTarget(null)} title="Record auditable reversal">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!reversalTarget) return;
            try {
              await apiRequest(`/api/finance/payments/${encodeURIComponent(reversalTarget.id)}/reverse`, {
                method: 'POST',
                body: JSON.stringify({ reason: reversalReason }),
              });
              setReversalTarget(null);
              setReversalReason('');
              setFeedback({ type: 'success', text: 'Reversing entry appended without mutating original receipt.' });
              await loadAll();
            } catch (err) {
              setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Failed to reverse payment.' });
            }
          }}
          className="space-y-4"
        >
          <p className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>
            Original receipt <strong>{reversalTarget?.receiptNumber || reversalTarget?.reference}</strong> remains permanently intact. A negative reversing entry will be appended to the ledger.
          </p>
          <input required placeholder="Reason for reversal (required for audit)" className={inputClassName} style={inputStyle} value={reversalReason} onChange={(e) => setReversalReason(e.target.value)} />
          <button type="submit" className="w-full py-2.5 rounded-lg text-sm font-semibold text-white cursor-pointer" style={{ backgroundColor: 'var(--brand-primary)' }}>
            Append reversing entry
          </button>
        </form>
      </ModalDialog>
    </PortalShell>
  );
};
