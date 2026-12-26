import React, { useEffect, useState } from 'react';
import { ArrowRight, Database, Lock, Search, ShieldCheck } from 'lucide-react';
import { InlineAlert, SectionHeader } from '../UiPrimitives';
import { apiRequest } from '../../lib/api';
import { formatDate } from '../../lib/format';
import type { GatewayQueryResult } from '../../types';

interface ExecRequestGatewayTabProps {
  onNavigate: (tab: string) => void;
  onDraftNotice?: (draft: { subject?: string; body?: string }) => void;
}

export const ExecRequestGatewayTab: React.FC<ExecRequestGatewayTabProps> = ({
  onNavigate,
  onDraftNotice,
}) => {
  const [query, setQuery] = useState('');
  const [prompts, setPrompts] = useState<string[]>([]);
  const [policyNote, setPolicyNote] = useState('');
  const [result, setResult] = useState<GatewayQueryResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void apiRequest<{ supportedPrompts: string[]; reason: string }>('/api/gateway/status')
      .then((res) => {
        setPrompts(res.supportedPrompts);
        setPolicyNote(res.reason);
      })
      .catch(() => {});
  }, []);

  const runQuery = async (text: string) => {
    const clean = text.trim();
    if (!clean) return;
    setLoading(true);
    setError(null);
    setQuery(clean);
    try {
      const res = await apiRequest<{ result: GatewayQueryResult }>('/api/gateway/query', {
        method: 'POST',
        body: JSON.stringify({ query: clean }),
      });
      setResult(res.result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Request gateway query failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-[34px]">
      <SectionHeader
        title="Central Intelligent Request Gateway"
        subtitle="Ask natural-language operational questions answered directly from your isolated institutional database—with zero external AI dependency or unexpected API fees."
      />

      {/* Explicit AI Governance & Gemini Policy Card */}
      <div
        className="p-5 rounded-2xl border flex items-start gap-3 text-xs leading-relaxed"
        style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-primary-border)' }}
      >
        <Lock className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--brand-primary)' }} />
        <div className="space-y-1">
          <div className="font-bold text-sm" style={{ color: 'var(--brand-text)' }}>
            External Gemini Developer API: Disabled · Paid AI Upgrades: Locked Off
          </div>
          <p style={{ color: 'var(--brand-text-muted)' }}>
            {policyNote ||
              'Under Google’s current free-tier Gemini API restrictions concerning applications accessed by minors and confidential records, EduPACE routes all queries locally through your authenticated database engine. No student, medical, payroll, or private communication data leaves your institution.'}
          </p>
        </div>
      </div>

      {error && <InlineAlert type="error" message={error} onDismiss={() => setError(null)} />}

      {/* Search Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void runQuery(query);
        }}
        className="p-5 sm:p-[28px] rounded-2xl border space-y-4"
        style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-border)' }}
      >
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2" style={{ color: 'var(--brand-text-muted)' }} />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Ask e.g. How much money did the school receive today?"
              className="w-full pl-10 pr-4 py-3 rounded-xl border text-sm bg-white"
              style={{ borderColor: 'var(--brand-border)', color: 'var(--brand-text)' }}
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="px-6 py-3 rounded-xl text-sm font-semibold text-white cursor-pointer disabled:opacity-60 shrink-0"
            style={{ backgroundColor: 'var(--brand-primary)' }}
          >
            {loading ? 'Querying...' : 'Run Gateway Query'}
          </button>
        </div>

        <div className="flex flex-wrap gap-2 pt-1">
          {prompts.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => void runQuery(p)}
              className="px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer hover:border-[var(--brand-primary)] transition-colors"
              style={{ backgroundColor: 'var(--brand-surface-alt)', borderColor: 'var(--brand-border)', color: 'var(--brand-text)' }}
            >
              {p}
            </button>
          ))}
        </div>
      </form>

      {/* Deterministic Structured Result */}
      {result && (
        <div
          className="p-5 sm:p-[34px] rounded-2xl border space-y-5"
          style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-border)' }}
        >
          <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b" style={{ borderColor: 'var(--brand-border)' }}>
            <div>
              <div className="text-xs font-semibold flex items-center gap-1.5" style={{ color: 'var(--brand-primary)' }}>
                <Database className="w-3.5 h-3.5" /> Deterministic database engine · External AI: Not used
              </div>
              <h3 className="text-lg font-bold mt-1">{result.title}</h3>
            </div>
            <span className="text-xs tabular-nums" style={{ color: 'var(--brand-text-muted)' }}>
              Scope: {result.authorizedScope} · {formatDate(result.timestamp)}
            </span>
          </div>

          <p className="text-sm leading-relaxed" style={{ color: 'var(--brand-text-muted)' }}>
            {result.summary}
          </p>

          {result.metrics && result.metrics.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {result.metrics.map((m) => (
                <div key={m.label} className="p-4 rounded-xl border" style={{ backgroundColor: 'var(--brand-surface-alt)', borderColor: 'var(--brand-border)' }}>
                  <div className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>{m.label}</div>
                  <div className="text-lg font-bold tabular-nums mt-1">{m.value}</div>
                </div>
              ))}
            </div>
          )}

          {result.rows && result.rows.length > 0 && (
            <div className="divide-y text-sm" style={{ borderColor: 'var(--brand-border)' }}>
              {result.rows.map((r, i) => (
                <div key={i} className="py-2.5 flex flex-wrap justify-between gap-2">
                  <div>
                    <div className="font-semibold">{r.label}</div>
                    <div className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>{r.detail}</div>
                  </div>
                  {r.status && <span className="text-xs font-semibold self-center" style={{ color: 'var(--brand-primary)' }}>{r.status}</span>}
                </div>
              ))}
            </div>
          )}

          {result.draftProposal && (
            <div
              className="p-4 rounded-xl border space-y-3"
              style={{ backgroundColor: 'var(--brand-primary-light)', borderColor: 'var(--brand-primary-border)' }}
            >
              <div className="text-xs font-bold flex items-center gap-1.5" style={{ color: 'var(--brand-primary)' }}>
                <ShieldCheck className="w-4 h-4" /> Human confirmation required — no action executed automatically
              </div>
              {result.draftProposal.subject && <div className="text-sm font-bold">{result.draftProposal.subject}</div>}
              {result.draftProposal.body && (
                <p className="text-xs whitespace-pre-line leading-relaxed">{result.draftProposal.body}</p>
              )}
              <button
                type="button"
                onClick={() => {
                  if (result.draftProposal?.targetTab === 'communications' && onDraftNotice) {
                    onDraftNotice({ subject: result.draftProposal.subject, body: result.draftProposal.body });
                  } else if (result.draftProposal?.targetTab) {
                    onNavigate(result.draftProposal.targetTab);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer"
                style={{ backgroundColor: 'var(--brand-primary)' }}
              >
                {result.draftProposal.actionLabel} <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
