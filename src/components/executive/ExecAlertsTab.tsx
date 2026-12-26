import React, { useCallback, useEffect, useState } from 'react';
import { ArrowRight, Bell, CheckCircle2 } from 'lucide-react';
import { EmptyState, InlineAlert, SectionHeader, SkeletonRows } from '../UiPrimitives';
import { AccordionPanel } from '../guardian/AccordionPanel';
import { apiRequest } from '../../lib/api';
import { formatDate } from '../../lib/format';

interface AlertItem {
  id: string;
  category: string;
  severity: 'Low' | 'Medium' | 'High';
  title: string;
  details: string;
  department: string;
  nextAction: string;
  targetTab: string;
}

interface ExecAlertsTabProps {
  onNavigate: (tab: string) => void;
}

export const ExecAlertsTab: React.FC<ExecAlertsTabProps> = ({ onNavigate }) => {
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [generatedAt, setGeneratedAt] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ alerts: AlertItem[]; generatedAt: string }>('/api/exec/alerts');
      setAlerts(res.alerts);
      setGeneratedAt(res.generatedAt);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load executive alerts.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const mapTab = (target: string) => {
    if (target === 'academics') return 'classes';
    if (target === 'welfare') return 'governance';
    return target;
  };

  const grouped = alerts.reduce<Record<string, AlertItem[]>>((acc, a) => {
    acc[a.category] = [...(acc[a.category] || []), a];
    return acc;
  }, {});

  return (
    <div className="space-y-[34px]">
      <SectionHeader
        title="Executive Alerts & Decision Centre"
        subtitle={
          generatedAt
            ? `Live institutional alerts computed from verified records · Updated ${formatDate(generatedAt)}`
            : 'Live institutional alerts computed from verified records.'
        }
        action={
          <button
            type="button"
            onClick={() => void load()}
            className="px-4 py-2 rounded-xl border text-xs font-semibold cursor-pointer"
            style={{ borderColor: 'var(--brand-border)', color: 'var(--brand-primary)' }}
          >
            Refresh alerts
          </button>
        }
      />

      {error && <InlineAlert type="error" message={error} onDismiss={() => setError(null)} />}

      {loading ? (
        <SkeletonRows rows={4} />
      ) : alerts.length === 0 ? (
        <EmptyState
          title="No active executive alerts"
          description="Everything currently recorded in your workspace is balanced with no pending admissions, staffing gaps, overdue work orders, or open discrepancies."
          action={
            <div className="inline-flex items-center gap-2 text-xs font-semibold" style={{ color: 'var(--brand-primary)' }}>
              <CheckCircle2 className="w-4 h-4" /> Workspace clear
            </div>
          }
        />
      ) : (
        <div className="space-y-[13px]">
          {Object.entries(grouped).map(([category, items]) => (
            <AccordionPanel
              key={category}
              title={category}
              subtitle={`${items.length} active alert${items.length === 1 ? '' : 's'} requiring attention`}
              icon={<Bell className="w-4 h-4" />}
              meta={items.some((i) => i.severity === 'High') ? 'High priority' : 'Review'}
              defaultOpen
            >
              <div className="divide-y" style={{ borderColor: 'var(--brand-border)' }}>
                {items.map((alert) => (
                  <div key={alert.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold break-words">{alert.title}</span>
                        <span
                          className={`text-[11px] font-semibold ${
                            alert.severity === 'High'
                              ? 'text-red-700'
                              : alert.severity === 'Medium'
                                ? 'text-amber-700'
                                : 'text-slate-600'
                          }`}
                        >
                          {alert.severity}
                        </span>
                      </div>
                      <p className="text-xs break-words" style={{ color: 'var(--brand-text-muted)' }}>
                        {alert.details} · Department: {alert.department}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate(mapTab(alert.targetTab))}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold shrink-0 cursor-pointer hover:border-[var(--brand-primary)]"
                      style={{ borderColor: 'var(--brand-border)', color: 'var(--brand-primary)' }}
                    >
                      {alert.nextAction} <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </AccordionPanel>
          ))}
        </div>
      )}
    </div>
  );
};
