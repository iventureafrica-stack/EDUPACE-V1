import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Bell,
  BookMarked,
  HeartPulse,
  ShieldCheck,
} from 'lucide-react';
import { InlineAlert, MetricTile, SkeletonRows } from '../UiPrimitives';
import { AccordionPanel } from '../guardian/AccordionPanel';
import { apiRequest } from '../../lib/api';
import { formatDate, formatMoney } from '../../lib/format';
import type { Campus, ModuleKey, SchoolClass } from '../../types';

interface CommandCentrePayload {
  generatedAt: string;
  periodLabel: string;
  role: string;
  enabledModules: Partial<Record<ModuleKey, boolean>>;
  metrics: {
    totalEnrolled: number;
    activeStudents: number;
    newAdmissions: number;
    pendingApplications: number;
    attendanceRatePct: number | null;
    avgAcademicPct: number | null;
    meetingPassCriteria: number;
    requiringIntervention: number;
    activeTeachers: number;
    moneyReceivedMinor: number;
    expenditurePaidMinor: number;
    outstandingFeesMinor: number;
    pendingPaymentsCount: number;
    pendingPaymentsMinor: number;
    pendingDecisions: number;
    openDataQualityFlags: number;
    openSafeguardingCount: number;
  };
  academicDistribution: {
    meetsPass: number;
    doesNotMeet: number;
    intervention: number;
    incomplete: number;
    insufficient: number;
    pendingApproval: number;
  };
  nurseSummary: {
    enabled: boolean;
    visitsToday: number;
    visitsPeriod: number;
    pendingFollowUps: number;
    referralsCount: number;
    guardianAttentionCount: number;
    lowSuppliesCount: number;
    emergencyAlertsCount: number;
  } | null;
  librarySummary: {
    enabled: boolean;
    totalTitles: number;
    availableCopies: number;
    issuedCount: number;
    overdueCount: number;
  } | null;
  recentPendingApplications: { id: string; fullName: string; email: string; createdAt: string }[];
}

const PERIODS = [
  { id: 'all', label: 'All periods' },
  { id: 'today', label: 'Today' },
  { id: 'yesterday', label: 'Yesterday' },
  { id: 'week', label: 'This week' },
  { id: 'month', label: 'This month' },
  { id: 'term', label: 'Academic term' },
  { id: 'year', label: 'Academic year' },
  { id: 'custom', label: 'Custom range' },
];

interface ExecCommandDashboardProps {
  currency: string;
  campuses: Campus[];
  classes: SchoolClass[];
  onNavigate: (tab: string) => void;
}

export const ExecCommandDashboard: React.FC<ExecCommandDashboardProps> = ({
  currency,
  campuses,
  classes,
  onNavigate,
}) => {
  const [period, setPeriod] = useState('all');
  const [campusId, setCampusId] = useState('');
  const [classId, setClassId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [data, setData] = useState<CommandCentrePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams();
    params.set('period', period);
    if (campusId) params.set('campusId', campusId);
    if (classId) params.set('classId', classId);
    if (period === 'custom' && startDate && endDate) {
      params.set('startDate', startDate);
      params.set('endDate', endDate);
    }
    try {
      const res = await apiRequest<CommandCentrePayload>(`/api/exec/command-centre?${params.toString()}`);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load command centre.');
    } finally {
      setLoading(false);
    }
  }, [period, campusId, classId, startDate, endDate]);

  useEffect(() => {
    void load();
  }, [load]);

  const inputCls = 'px-3 py-2 text-xs sm:text-sm rounded-xl border bg-white';

  return (
    <div className="space-y-[34px]">
      {/* Calm Filter Bar */}
      <div
        className="p-4 sm:p-[21px] rounded-2xl border flex flex-col lg:flex-row lg:items-center justify-between gap-4"
        style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-border)' }}
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Reporting period"
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
            className={inputCls}
            style={{ borderColor: 'var(--brand-border)', color: 'var(--brand-text)' }}
          >
            {PERIODS.map((p) => (
              <option key={p.id} value={p.id}>{p.label}</option>
            ))}
          </select>
          {period === 'custom' && (
            <>
              <input type="date" aria-label="Start date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className={inputCls} style={{ borderColor: 'var(--brand-border)' }} />
              <input type="date" aria-label="End date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className={inputCls} style={{ borderColor: 'var(--brand-border)' }} />
            </>
          )}
          <select
            aria-label="Campus filter"
            value={campusId}
            onChange={(e) => setCampusId(e.target.value)}
            className={inputCls}
            style={{ borderColor: 'var(--brand-border)', color: 'var(--brand-text)' }}
          >
            <option value="">All campuses</option>
            {campuses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <select
            aria-label="Class filter"
            value={classId}
            onChange={(e) => setClassId(e.target.value)}
            className={inputCls}
            style={{ borderColor: 'var(--brand-border)', color: 'var(--brand-text)' }}
          >
            <option value="">All classes</option>
            {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        {data && (
          <div className="text-xs shrink-0" style={{ color: 'var(--brand-text-muted)' }}>
            {data.periodLabel} · Updated {formatDate(data.generatedAt)}
          </div>
        )}
      </div>

      {error && <InlineAlert type="error" message={error} onDismiss={() => setError(null)} />}

      {loading || !data ? (
        <SkeletonRows rows={5} />
      ) : (
        <>
          {/* STRICTLY 4 MAJOR EXECUTIVE KPIs — calm, spacious, click to drill down */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-[21px]">
            <button type="button" onClick={() => onNavigate('students')} className="text-left cursor-pointer rounded-xl focus:outline-none">
              <MetricTile
                label="Active students"
                value={data.metrics.activeStudents}
                detail={`${data.metrics.totalEnrolled} total · ${data.metrics.pendingApplications} pending application${data.metrics.pendingApplications === 1 ? '' : 's'}`}
              />
            </button>
            <button type="button" onClick={() => onNavigate('intelligence')} className="text-left cursor-pointer rounded-xl focus:outline-none">
              <MetricTile
                label="Attendance & performance"
                value={data.metrics.attendanceRatePct !== null ? `${data.metrics.attendanceRatePct}%` : '—'}
                detail={
                  data.metrics.avgAcademicPct !== null
                    ? `Avg score ${data.metrics.avgAcademicPct}% · ${data.metrics.meetingPassCriteria} meeting pass`
                    : 'No published results yet'
                }
              />
            </button>
            <button type="button" onClick={() => onNavigate('finance')} className="text-left cursor-pointer rounded-xl focus:outline-none">
              <MetricTile
                label="Verified money received"
                value={formatMoney(data.metrics.moneyReceivedMinor, currency)}
                detail={`Outstanding ${formatMoney(data.metrics.outstandingFeesMinor, currency)}`}
              />
            </button>
            <button type="button" onClick={() => onNavigate('alerts')} className="text-left cursor-pointer rounded-xl focus:outline-none">
              <MetricTile
                label="Pending decisions"
                value={data.metrics.pendingDecisions}
                detail={`${data.metrics.openDataQualityFlags} data quality flag${data.metrics.openDataQualityFlags === 1 ? '' : 's'}`}
              />
            </button>
          </div>

          {/* Empty clean workspace welcome helper when brand new */}
          {data.metrics.totalEnrolled === 0 && data.metrics.activeTeachers === 0 && (
            <div
              className="p-5 sm:p-[34px] rounded-2xl border space-y-4"
              style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-primary-border)' }}
            >
              <h2 className="text-lg font-bold" style={{ color: 'var(--brand-text)' }}>
                Your clean institutional workspace is ready
              </h2>
              <p className="text-sm leading-relaxed max-w-3xl" style={{ color: 'var(--brand-text-muted)' }}>
                No fictional students, classes, fees, or operational metrics are preloaded. Begin by
                adding campuses, academic periods, classes, subjects, staff, and students—every
                executive statistic updates automatically from real records.
              </p>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate('structure')}
                  className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-white cursor-pointer min-h-[40px]"
                  style={{ backgroundColor: 'var(--brand-primary)' }}
                >
                  Set up campuses &amp; classes
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('students')}
                  className="px-4 py-2.5 rounded-xl border text-xs sm:text-sm font-semibold cursor-pointer min-h-[40px]"
                  style={{ borderColor: 'var(--brand-border)', color: 'var(--brand-primary)' }}
                >
                  Add first student
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('settings')}
                  className="px-4 py-2.5 rounded-xl border text-xs sm:text-sm font-semibold cursor-pointer min-h-[40px]"
                  style={{ borderColor: 'var(--brand-border)', color: 'var(--brand-text)' }}
                >
                  Configure modules
                </button>
              </div>
            </div>
          )}

          {/* Golden Ratio 62:38 Focused Panels */}
          <div className="grid grid-cols-1 xl:grid-cols-[1.618fr_1fr] gap-[34px] items-start">
            {/* Primary Column: Performance & Financial Snapshot */}
            <div className="space-y-[21px] min-w-0">
              <div
                className="p-5 sm:p-[34px] rounded-2xl border space-y-[21px]"
                style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-border)' }}
              >
                <div className="flex items-center justify-between gap-2 pb-3 border-b" style={{ borderColor: 'var(--brand-border)' }}>
                  <h3 className="text-base font-bold flex items-center gap-2" style={{ color: 'var(--brand-text)' }}>
                    <Activity className="w-4 h-4" style={{ color: 'var(--brand-primary)' }} />
                    Academic &amp; financial pulse
                  </h3>
                  <button type="button" onClick={() => onNavigate('reports')} className="text-xs font-semibold underline cursor-pointer" style={{ color: 'var(--brand-primary)' }}>
                    Open reports
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-[13px] text-sm">
                  {[
                    { label: 'New admissions in period', value: data.metrics.newAdmissions, tab: 'students' },
                    { label: 'Active teachers', value: data.metrics.activeTeachers, tab: 'people' },
                    { label: 'Learners meeting pass criteria', value: data.metrics.meetingPassCriteria, tab: 'intelligence' },
                    { label: 'Learners needing intervention', value: data.metrics.requiringIntervention, tab: 'intelligence' },
                    { label: 'Paid expenditure in period', value: formatMoney(data.metrics.expenditurePaidMinor, currency), tab: 'finance' },
                    { label: 'Pending payment verification', value: `${data.metrics.pendingPaymentsCount} (${formatMoney(data.metrics.pendingPaymentsMinor, currency)})`, tab: 'finance' },
                  ].map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => onNavigate(item.tab)}
                      className="p-4 rounded-xl text-left border hover:border-[var(--brand-primary)] transition-colors cursor-pointer"
                      style={{ backgroundColor: 'var(--brand-surface-alt)', borderColor: 'var(--brand-border)' }}
                    >
                      <div className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>{item.label}</div>
                      <div className="text-base font-bold tabular-nums mt-1" style={{ color: 'var(--brand-text)' }}>{item.value}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Expandable Departmental Summaries (ONLY enabled optional modules render!) */}
              <div className="space-y-[13px]">
                <AccordionPanel
                  title="Academic achievement distribution"
                  subtitle="Automatically calculated from published assessment results and institutional policy."
                  icon={<ShieldCheck className="w-4 h-4" />}
                >
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <div className="p-3 rounded-xl" style={{ backgroundColor: 'var(--brand-surface-alt)' }}>
                      <div style={{ color: 'var(--brand-text-muted)' }}>Meets pass criteria</div>
                      <div className="text-lg font-bold tabular-nums mt-1">{data.academicDistribution.meetsPass}</div>
                    </div>
                    <div className="p-3 rounded-xl" style={{ backgroundColor: 'var(--brand-surface-alt)' }}>
                      <div style={{ color: 'var(--brand-text-muted)' }}>Intervention recommended</div>
                      <div className="text-lg font-bold tabular-nums mt-1">{data.academicDistribution.intervention}</div>
                    </div>
                    <div className="p-3 rounded-xl" style={{ backgroundColor: 'var(--brand-surface-alt)' }}>
                      <div style={{ color: 'var(--brand-text-muted)' }}>Incomplete / insufficient</div>
                      <div className="text-lg font-bold tabular-nums mt-1">
                        {data.academicDistribution.incomplete + data.academicDistribution.insufficient}
                      </div>
                    </div>
                  </div>
                </AccordionPanel>

                {data.nurseSummary && (
                  <AccordionPanel
                    title="Nurse’s office activity summary"
                    subtitle="Aggregate non-clinical counts only. Confidential medical records remain restricted."
                    icon={<HeartPulse className="w-4 h-4" />}
                    meta={`${data.nurseSummary.visitsToday} today`}
                  >
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                      <div className="p-3 rounded-xl" style={{ backgroundColor: 'var(--brand-surface-alt)' }}>
                        <div>Today</div><div className="text-base font-bold tabular-nums mt-1">{data.nurseSummary.visitsToday}</div>
                      </div>
                      <div className="p-3 rounded-xl" style={{ backgroundColor: 'var(--brand-surface-alt)' }}>
                        <div>Period visits</div><div className="text-base font-bold tabular-nums mt-1">{data.nurseSummary.visitsPeriod}</div>
                      </div>
                      <div className="p-3 rounded-xl" style={{ backgroundColor: 'var(--brand-surface-alt)' }}>
                        <div>Follow-ups</div><div className="text-base font-bold tabular-nums mt-1">{data.nurseSummary.pendingFollowUps}</div>
                      </div>
                      <div className="p-3 rounded-xl" style={{ backgroundColor: 'var(--brand-surface-alt)' }}>
                        <div>Low supplies</div><div className="text-base font-bold tabular-nums mt-1">{data.nurseSummary.lowSuppliesCount}</div>
                      </div>
                    </div>
                  </AccordionPanel>
                )}

                {data.librarySummary && (
                  <AccordionPanel
                    title="Library utilization summary"
                    subtitle="Aggregate holdings, active loans, and overdue copies."
                    icon={<BookMarked className="w-4 h-4" />}
                    meta={`${data.librarySummary.totalTitles} titles`}
                  >
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                      <div className="p-3 rounded-xl" style={{ backgroundColor: 'var(--brand-surface-alt)' }}>
                        <div>Titles</div><div className="text-base font-bold tabular-nums mt-1">{data.librarySummary.totalTitles}</div>
                      </div>
                      <div className="p-3 rounded-xl" style={{ backgroundColor: 'var(--brand-surface-alt)' }}>
                        <div>Available</div><div className="text-base font-bold tabular-nums mt-1">{data.librarySummary.availableCopies}</div>
                      </div>
                      <div className="p-3 rounded-xl" style={{ backgroundColor: 'var(--brand-surface-alt)' }}>
                        <div>Issued</div><div className="text-base font-bold tabular-nums mt-1">{data.librarySummary.issuedCount}</div>
                      </div>
                      <div className="p-3 rounded-xl" style={{ backgroundColor: 'var(--brand-surface-alt)' }}>
                        <div>Overdue</div><div className="text-base font-bold tabular-nums mt-1">{data.librarySummary.overdueCount}</div>
                      </div>
                    </div>
                  </AccordionPanel>
                )}
              </div>
            </div>

            {/* Supporting Column: Action Centre Shortcuts */}
            <div className="space-y-[21px] min-w-0">
              <div
                className="p-5 sm:p-[21px] rounded-2xl border space-y-3"
                style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-border)' }}
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold flex items-center gap-2" style={{ color: 'var(--brand-text)' }}>
                    <Bell className="w-4 h-4" style={{ color: 'var(--brand-primary)' }} />
                    Executive Action Centre
                  </h3>
                  <button type="button" onClick={() => onNavigate('alerts')} className="text-xs font-semibold underline cursor-pointer" style={{ color: 'var(--brand-primary)' }}>
                    View alerts
                  </button>
                </div>
                <div className="divide-y" style={{ borderColor: 'var(--brand-border)' }}>
                  {[
                    { label: 'Review admissions & applications', count: data.metrics.pendingApplications, tab: 'students' },
                    { label: 'Data Quality discrepancy queue', count: data.metrics.openDataQualityFlags, tab: 'data-quality' },
                    { label: 'Academic achievement classifications', count: data.metrics.requiringIntervention, tab: 'intelligence' },
                    { label: 'Finance oversight & approvals', count: data.metrics.pendingPaymentsCount, tab: 'finance' },
                    { label: 'Generate executive reports', count: null, tab: 'reports' },
                  ].map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => onNavigate(item.tab)}
                      className="w-full py-3 flex items-center justify-between gap-3 text-left text-sm font-medium hover:text-[var(--brand-primary)] transition-colors cursor-pointer min-h-[44px]"
                    >
                      <span className="truncate">{item.label}</span>
                      <span className="flex items-center gap-2 shrink-0">
                        {typeof item.count === 'number' && item.count > 0 && (
                          <span className="text-xs font-bold tabular-nums" style={{ color: 'var(--brand-primary)' }}>
                            {item.count}
                          </span>
                        )}
                        <ArrowRight className="w-4 h-4" style={{ color: 'var(--brand-text-muted)' }} />
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {data.recentPendingApplications.length > 0 && (
                <div
                  className="p-5 sm:p-[21px] rounded-2xl border space-y-3"
                  style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-border)' }}
                >
                  <h3 className="text-sm font-bold" style={{ color: 'var(--brand-text)' }}>
                    Recent pending applications
                  </h3>
                  <ul className="divide-y text-xs" style={{ borderColor: 'var(--brand-border)' }}>
                    {data.recentPendingApplications.map((app) => (
                      <li key={app.id} className="py-2.5 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold truncate">{app.fullName}</div>
                          <div className="truncate" style={{ color: 'var(--brand-text-muted)' }}>{app.email}</div>
                        </div>
                        <span className="tabular-nums shrink-0" style={{ color: 'var(--brand-text-muted)' }}>
                          {formatDate(app.createdAt)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
