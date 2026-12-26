import React, { useCallback, useEffect, useState } from 'react';
import { Award, Save } from 'lucide-react';
import { EmptyState, FieldLabel, InlineAlert, MetricTile, SectionHeader, inputClassName, inputStyle } from '../UiPrimitives';
import { AccordionPanel } from '../guardian/AccordionPanel';
import { apiRequest } from '../../lib/api';
import type { AcademicPolicyConfig } from '../../types';

interface ClassificationItem {
  studentId: string;
  studentName: string;
  studentNumber: string;
  classNames: string[];
  publishedCount: number;
  unpublishedCount: number;
  averagePct: number | null;
  category: string;
  reason: string;
  masteryReached: boolean;
  evidence: { id: string; title: string; subjectName: string; score: number; maxScore: number; termName: string }[];
}

export const ExecAcademicIntelligenceTab: React.FC = () => {
  const [policy, setPolicy] = useState<AcademicPolicyConfig>({
    passMarkPct: 50,
    masteryThresholdPct: 80,
    interventionThresholdPct: 50,
    minimumAssessmentsRequired: 1,
    aceCurriculumEnabled: false,
    examWeightPct: 60,
    courseworkWeightPct: 40,
    creditsRequiredForPromotion: 0,
    retakeMaxPct: 49,
  });
  const [items, setItems] = useState<ClassificationItem[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [filterCat, setFilterCat] = useState('all');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await apiRequest<{
        policy: AcademicPolicyConfig;
        items: ClassificationItem[];
        counts: Record<string, number>;
      }>('/api/exec/academic-intelligence');
      setPolicy(res.policy);
      setItems(res.items);
      setCounts(res.counts);
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Unable to load academic intelligence.' });
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const savePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      await apiRequest('/api/exec/academic-policy', {
        method: 'PUT',
        body: JSON.stringify(policy),
      });
      setFeedback({ type: 'success', text: 'Academic criteria saved and learner classifications recalculated.' });
      await load();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Unable to save policy.' });
    } finally {
      setSaving(false);
    }
  };

  const filtered = filterCat === 'all' ? items : items.filter((i) => i.category === filterCat);

  return (
    <div className="space-y-[34px]">
      <SectionHeader
        title="Academic Achievement Intelligence"
        subtitle="Automatically classifies learners against approved pass, mastery, and intervention criteria. Missing results never trigger automatic failure."
      />

      {feedback && <InlineAlert type={feedback.type} message={feedback.text} onDismiss={() => setFeedback(null)} />}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-[21px]">
        <MetricTile label="Meets pass criteria" value={counts.meetsPass || 0} />
        <MetricTile label="Requires intervention" value={counts.intervention || 0} />
        <MetricTile label="Incomplete / insufficient" value={(counts.incomplete || 0) + (counts.insufficient || 0)} />
        <MetricTile label="Pending approval" value={counts.pendingApproval || 0} />
      </div>

      <AccordionPanel title="Configure institutional pass, mastery & A.C.E. criteria" subtitle={`Current pass mark: ${policy.passMarkPct}% · Mastery: ${policy.masteryThresholdPct}% · A.C.E.: ${policy.aceCurriculumEnabled ? 'Enabled' : 'Disabled'}`}>
        <form onSubmit={savePolicy} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div><FieldLabel>Pass mark (%)</FieldLabel><input type="number" min={1} max={100} className={inputClassName} style={inputStyle} value={policy.passMarkPct} onChange={(e) => setPolicy({ ...policy, passMarkPct: Number(e.target.value) })} /></div>
            <div><FieldLabel>Mastery threshold (%)</FieldLabel><input type="number" min={1} max={100} className={inputClassName} style={inputStyle} value={policy.masteryThresholdPct} onChange={(e) => setPolicy({ ...policy, masteryThresholdPct: Number(e.target.value) })} /></div>
            <div><FieldLabel>Intervention threshold (%)</FieldLabel><input type="number" min={1} max={100} className={inputClassName} style={inputStyle} value={policy.interventionThresholdPct} onChange={(e) => setPolicy({ ...policy, interventionThresholdPct: Number(e.target.value) })} /></div>
            <div><FieldLabel>Min. published assessments</FieldLabel><input type="number" min={1} max={20} className={inputClassName} style={inputStyle} value={policy.minimumAssessmentsRequired} onChange={(e) => setPolicy({ ...policy, minimumAssessmentsRequired: Number(e.target.value) })} /></div>
            <div><FieldLabel>Exam weighting (%)</FieldLabel><input type="number" min={0} max={100} className={inputClassName} style={inputStyle} value={policy.examWeightPct} onChange={(e) => setPolicy({ ...policy, examWeightPct: Number(e.target.value) })} /></div>
            <div><FieldLabel>Promotion credits</FieldLabel><input type="number" min={0} max={100} className={inputClassName} style={inputStyle} value={policy.creditsRequiredForPromotion} onChange={(e) => setPolicy({ ...policy, creditsRequiredForPromotion: Number(e.target.value) })} /></div>
            <label className="sm:col-span-2 flex items-center gap-2.5 text-sm font-medium pt-5 cursor-pointer">
              <input type="checkbox" checked={policy.aceCurriculumEnabled} onChange={(e) => setPolicy({ ...policy, aceCurriculumEnabled: e.target.checked })} />
              <span>Enable validated A.C.E. curriculum configuration</span>
            </label>
          </div>
          <button type="submit" disabled={saving} className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold text-white cursor-pointer" style={{ backgroundColor: 'var(--brand-primary)' }}>
            <Save className="w-4 h-4" />
            {saving ? 'Saving…' : 'Save criteria & recalculate'}
          </button>
        </form>
      </AccordionPanel>

      <div className="flex flex-wrap gap-2">
        {[
          'all',
          'Meets approved pass criteria',
          'Does not meet approved criteria',
          'Requires academic intervention',
          'Incomplete assessment',
          'Insufficient evidence',
          'Pending supervisor approval',
        ].map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setFilterCat(cat)}
            className="px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer"
            style={{
              backgroundColor: filterCat === cat ? 'var(--brand-primary)' : 'var(--brand-surface)',
              borderColor: filterCat === cat ? 'var(--brand-primary)' : 'var(--brand-border)',
              color: filterCat === cat ? '#FFFFFF' : 'var(--brand-text)',
            }}
          >
            {cat === 'all' ? 'All learners' : cat}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No learner classifications to display"
          description="Once students are enrolled and assessment results are recorded, automated classifications and evidence appear here."
        />
      ) : (
        <div className="space-y-[13px]">
          {filtered.map((item) => (
            <AccordionPanel
              key={item.studentId}
              title={`${item.studentName} (${item.studentNumber})`}
              subtitle={`${item.classNames.join(', ') || 'Unassigned'} · ${item.category}`}
              meta={item.averagePct !== null ? `${item.averagePct}%` : 'No avg'}
              icon={<Award className="w-4 h-4" />}
            >
              <div className="space-y-3">
                <p className="text-sm" style={{ color: 'var(--brand-text)' }}>
                  <strong>Classification evidence:</strong> {item.reason}
                </p>
                {item.evidence.length > 0 && (
                  <ul className="divide-y rounded-xl border px-4 text-xs" style={{ borderColor: 'var(--brand-border)' }}>
                    {item.evidence.map((ev) => (
                      <li key={ev.id} className="py-2.5 flex justify-between gap-2">
                        <span>{ev.subjectName} — {ev.title} ({ev.termName})</span>
                        <span className="font-bold tabular-nums">{ev.score}/{ev.maxScore}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </AccordionPanel>
          ))}
        </div>
      )}
    </div>
  );
};
