import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, ShieldAlert } from 'lucide-react';
import { EmptyState, InlineAlert, SectionHeader, inputClassName, inputStyle } from '../UiPrimitives';
import { AccordionPanel } from '../guardian/AccordionPanel';
import { apiRequest } from '../../lib/api';
import { formatDate } from '../../lib/format';
import type { DataQualityFlag, DataQualityStatus } from '../../types';

const STATUSES: DataQualityStatus[] = [
  'New',
  'Assigned',
  'Under Review',
  'Confirmed Discrepancy',
  'False Positive',
  'Resolved',
];

export const ExecDataQualityTab: React.FC = () => {
  const [flags, setFlags] = useState<DataQualityFlag[]>([]);
  const [scanning, setScanning] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await apiRequest<{ flags: DataQualityFlag[] }>('/api/exec/data-quality');
      setFlags(res.flags);
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Unable to load Data Quality Centre.' });
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const runScan = async () => {
    setScanning(true);
    setFeedback(null);
    try {
      const res = await apiRequest<{ flags: DataQualityFlag[]; scannedCount: number }>(
        '/api/exec/data-quality/scan',
        { method: 'POST' },
      );
      setFlags(res.flags);
      setFeedback({
        type: 'success',
        text: `Verification scan complete. ${res.scannedCount} item(s) identified for neutral review.`,
      });
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Scan failed.' });
    } finally {
      setScanning(false);
    }
  };

  const updateFlag = async (id: string, status: DataQualityStatus) => {
    try {
      await apiRequest(`/api/exec/data-quality/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await load();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Unable to update status.' });
    }
  };

  return (
    <div className="space-y-[34px]">
      <SectionHeader
        title="Data Quality & Verification Centre"
        subtitle="Automatically flags duplicate entries, missing information, and suspected inconsistencies for authorized human verification."
        action={
          <button
            type="button"
            disabled={scanning}
            onClick={() => void runScan()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-white cursor-pointer disabled:opacity-60 min-h-[40px]"
            style={{ backgroundColor: 'var(--brand-primary)' }}
          >
            <RefreshCw className={`w-4 h-4 ${scanning ? 'animate-spin' : ''}`} />
            {scanning ? 'Scanning records…' : 'Run verification scan'}
          </button>
        }
      />

      <InlineAlert
        type="info"
        message="Flags distinguish invalid information, missing fields, and suspected inconsistencies. Automated detection never accuses any student, guardian, or employee of wrongdoing."
      />

      {feedback && <InlineAlert type={feedback.type} message={feedback.text} onDismiss={() => setFeedback(null)} />}

      {flags.length === 0 ? (
        <EmptyState
          title="No data quality flags recorded"
          description="Click Run verification scan to check your institutional records for duplicates, missing guardian links, invalid scores, timetable conflicts, or duplicate payment references."
        />
      ) : (
        <div className="space-y-[13px]">
          {flags.map((f) => (
            <AccordionPanel
              key={f.id}
              title={f.description}
              subtitle={`${f.issueType} · ${f.category} · Affected: ${f.affectedEntity}`}
              meta={`${f.severity} · ${f.status}`}
              icon={<ShieldAlert className="w-4 h-4" />}
            >
              <div className="space-y-4 text-sm">
                <p style={{ color: 'var(--brand-text)' }}><strong>Supporting details:</strong> {f.supportingDetails}</p>
                <p style={{ color: 'var(--brand-text-muted)' }}><strong>Recommended verification action:</strong> {f.recommendedAction}</p>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t" style={{ borderColor: 'var(--brand-border)' }}>
                  <span className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>
                    Detected {formatDate(f.detectedAt)}
                  </span>
                  <select
                    aria-label="Update flag status"
                    value={f.status}
                    onChange={(e) => void updateFlag(f.id, e.target.value as DataQualityStatus)}
                    className={`${inputClassName} sm:w-60`}
                    style={inputStyle}
                  >
                    {STATUSES.map((st) => <option key={st} value={st}>{st}</option>)}
                  </select>
                </div>
              </div>
            </AccordionPanel>
          ))}
        </div>
      )}
    </div>
  );
};
