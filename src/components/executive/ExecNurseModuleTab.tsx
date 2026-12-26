import React, { useCallback, useEffect, useState } from 'react';
import { HeartPulse, Lock, Plus, ShieldAlert } from 'lucide-react';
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
import { formatDate } from '../../lib/format';
import type { ClinicSupplyItem, ClinicVisitRecord, UserProfile } from '../../types';

interface NurseSummaryPayload {
  enabled: boolean;
  canAccessClinicalRecords: boolean;
  summary: {
    visitsToday: number;
    visitsThisWeek: number;
    visitsThisMonth: number;
    pendingFollowUps: number;
    referrals: number;
    guardianNotificationsPending: number;
    emergencyEscalations: number;
    lowStockSupplies: number;
  } | null;
  supplies?: ClinicSupplyItem[];
}

interface ExecNurseModuleTabProps {
  students: UserProfile[];
  onNavigateSettings: () => void;
}

export const ExecNurseModuleTab: React.FC<ExecNurseModuleTabProps> = ({
  students,
  onNavigateSettings,
}) => {
  const [data, setData] = useState<NurseSummaryPayload | null>(null);
  const [visits, setVisits] = useState<ClinicVisitRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [visitModalOpen, setVisitModalOpen] = useState(false);
  const [supplyModalOpen, setSupplyModalOpen] = useState(false);

  const [visitForm, setVisitForm] = useState({
    studentId: '',
    visitDate: new Date().toISOString().slice(0, 10),
    symptoms: '',
    observations: '',
    injuryOrIncident: '',
    authorizedCare: '',
    referralStatus: 'None',
    guardianNotificationStatus: 'Not Needed',
    followUpRequired: false,
    followUpDate: '',
    emergencyEscalation: false,
    carePlanNote: '',
  });

  const [supplyForm, setSupplyForm] = useState({
    name: '',
    quantity: '10',
    reorderLevel: '5',
    unit: 'units',
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<NurseSummaryPayload>('/api/exec/nurse/summary');
      setData(res);
      if (res.enabled && res.canAccessClinicalRecords) {
        const visitsRes = await apiRequest<{ visits: ClinicVisitRecord[] }>('/api/exec/nurse/visits');
        setVisits(visitsRes.visits);
      } else {
        setVisits([]);
      }
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Unable to load Nurse’s Office.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleRecordVisit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/exec/nurse/visits', {
        method: 'POST',
        body: JSON.stringify({
          ...visitForm,
          guardianContacted:
            visitForm.guardianNotificationStatus === 'Contacted' ||
            visitForm.guardianNotificationStatus === 'Reached',
        }),
      });
      setVisitModalOpen(false);
      setVisitForm({
        studentId: '',
        visitDate: new Date().toISOString().slice(0, 10),
        symptoms: '',
        observations: '',
        injuryOrIncident: '',
        authorizedCare: '',
        referralStatus: 'None',
        guardianNotificationStatus: 'Not Needed',
        followUpRequired: false,
        followUpDate: '',
        emergencyEscalation: false,
        carePlanNote: '',
      });
      setFeedback({ type: 'success', text: 'Confidential clinic visit recorded.' });
      await load();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Unable to record clinic visit.' });
    }
  };

  const handleAddSupply = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/exec/nurse/supplies', {
        method: 'POST',
        body: JSON.stringify({
          name: supplyForm.name,
          quantity: Number(supplyForm.quantity),
          reorderLevel: Number(supplyForm.reorderLevel),
          unit: supplyForm.unit,
        }),
      });
      setSupplyModalOpen(false);
      setSupplyForm({ name: '', quantity: '10', reorderLevel: '5', unit: 'units' });
      setFeedback({ type: 'success', text: 'Clinic supply item updated.' });
      await load();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Unable to add supply.' });
    }
  };

  if (loading) return <SkeletonRows rows={4} />;

  if (!data?.enabled) {
    return (
      <div className="space-y-6">
        <SectionHeader
          title="Nurse’s Office & Student Health"
          subtitle="Optional institutional health module with strict clinical confidentiality boundaries."
        />
        <EmptyState
          title="Nurse’s Office module is currently disabled"
          description="Enable this optional module in Settings → Modules to track aggregate clinic visits, follow-ups, referrals, and medical supplies. Historical data is preserved whenever disabled."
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
      </div>
    );
  }

  return (
    <div className="space-y-[34px]">
      <SectionHeader
        title="Nurse’s Office & Student Health"
        subtitle="Non-clinical executive summaries are visible to leadership. Individual clinical notes are restricted solely to the Nurse / Health Officer."
        action={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setSupplyModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold cursor-pointer"
              style={{ borderColor: 'var(--brand-border)', color: 'var(--brand-text)' }}
            >
              <Plus className="w-3.5 h-3.5" /> Add supply
            </button>
            {data.canAccessClinicalRecords && (
              <button
                type="button"
                onClick={() => setVisitModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer"
                style={{ backgroundColor: 'var(--brand-primary)' }}
              >
                <Plus className="w-3.5 h-3.5" /> Record clinic visit
              </button>
            )}
          </div>
        }
      />

      {feedback && <InlineAlert type={feedback.type} message={feedback.text} onDismiss={() => setFeedback(null)} />}

      <div
        className="p-4 rounded-xl border flex items-start gap-3 text-xs leading-relaxed"
        style={{ backgroundColor: 'var(--brand-surface-alt)', borderColor: 'var(--brand-border)', color: 'var(--brand-text-muted)' }}
      >
        <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--brand-primary)' }} />
        <span>
          This workspace records school first-aid visits, observations, and authorized care coordination only.
          It does not provide medical diagnoses or replace licensed clinical advice.
        </span>
      </div>

      {data.summary && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-[21px]">
          <MetricTile label="Visits today" value={data.summary.visitsToday} detail={`${data.summary.visitsThisWeek} this week`} />
          <MetricTile label="Visits this month" value={data.summary.visitsThisMonth} detail={`${data.summary.referrals} referred`} />
          <MetricTile label="Pending follow-ups" value={data.summary.pendingFollowUps} detail={`${data.summary.guardianNotificationsPending} guardian pending`} />
          <MetricTile label="Low-stock supplies" value={data.summary.lowStockSupplies} detail={`${data.summary.emergencyEscalations} active escalation${data.summary.emergencyEscalations === 1 ? '' : 's'}`} />
        </div>
      )}

      {/* Clinic Supplies Inventory */}
      <div
        className="p-5 sm:p-[28px] rounded-2xl border space-y-4"
        style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-border)' }}
      >
        <h3 className="text-base font-bold flex items-center gap-2">
          <HeartPulse className="w-4 h-4" style={{ color: 'var(--brand-primary)' }} />
          Clinic supplies inventory
        </h3>
        {(!data.supplies || data.supplies.length === 0) ? (
          <p className="text-sm" style={{ color: 'var(--brand-text-muted)' }}>
            No clinic supplies recorded yet. Add first-aid consumables and reorder levels to receive stock alerts.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {data.supplies.map((s) => {
              const isLow = s.quantity <= s.reorderLevel;
              return (
                <div
                  key={s.id}
                  className="p-4 rounded-xl border"
                  style={{
                    backgroundColor: 'var(--brand-surface-alt)',
                    borderColor: isLow ? '#DC2626' : 'var(--brand-border)',
                  }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-sm font-semibold break-words">{s.name}</span>
                    {isLow && <span className="text-[11px] font-bold text-red-700 shrink-0">Low</span>}
                  </div>
                  <div className="text-lg font-bold tabular-nums mt-1">
                    {s.quantity} <span className="text-xs font-normal" style={{ color: 'var(--brand-text-muted)' }}>{s.unit}</span>
                  </div>
                  <div className="text-xs mt-1" style={{ color: 'var(--brand-text-muted)' }}>
                    Reorder at {s.reorderLevel} {s.unit}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Restricted Clinical Visits Register */}
      {data.canAccessClinicalRecords ? (
        <div
          className="p-5 sm:p-[28px] rounded-2xl border space-y-4"
          style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-border)' }}
        >
          <h3 className="text-base font-bold">Confidential clinical visit log</h3>
          {visits.length === 0 ? (
            <p className="text-sm" style={{ color: 'var(--brand-text-muted)' }}>
              No clinic visits logged yet.
            </p>
          ) : (
            <div className="divide-y" style={{ borderColor: 'var(--brand-border)' }}>
              {visits.map((v) => (
                <div key={v.id} className="py-4 space-y-1.5 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold">{v.studentName}</span>
                    <span className="text-xs tabular-nums" style={{ color: 'var(--brand-text-muted)' }}>
                      {formatDate(v.visitDate)} · {v.visitTime} · Logged by {v.recordedBy}
                    </span>
                  </div>
                  <div className="text-xs"><strong>Symptoms / reason:</strong> {v.symptoms}</div>
                  {v.observations && <div className="text-xs" style={{ color: 'var(--brand-text-muted)' }}><strong>Observations:</strong> {v.observations}</div>}
                  {v.authorizedCare && <div className="text-xs"><strong>Authorized care:</strong> {v.authorizedCare}</div>}
                  <div className="flex flex-wrap gap-3 text-xs pt-1" style={{ color: 'var(--brand-text-muted)' }}>
                    <span>Referral: {v.referralStatus}</span>
                    <span>Guardian: {v.guardianNotificationStatus}</span>
                    {v.followUpRequired && <span>Follow-up: {v.followUpDate || 'Pending'}</span>}
                    {v.emergencyEscalation && <span className="font-semibold text-red-700">Emergency escalation</span>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div
          className="p-6 rounded-2xl border flex items-start gap-3"
          style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-border)' }}
        >
          <Lock className="w-5 h-5 shrink-0 mt-0.5" style={{ color: 'var(--brand-primary)' }} />
          <div className="space-y-1">
            <h3 className="text-sm font-bold">Confidential clinical records restricted</h3>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--brand-text-muted)' }}>
              Individual student visit logs, observations, symptoms, and care plans are strictly limited to
              verified Nurse / Health Officer personnel. Executive leadership views aggregate counts only.
            </p>
          </div>
        </div>
      )}

      {/* Record Clinic Visit Modal */}
      <ModalDialog open={visitModalOpen} onClose={() => setVisitModalOpen(false)} title="Record confidential clinic visit">
        <form onSubmit={handleRecordVisit} className="space-y-4">
          <div>
            <FieldLabel required>Student</FieldLabel>
            <select required className={inputClassName} style={inputStyle} value={visitForm.studentId} onChange={(e) => setVisitForm({ ...visitForm, studentId: e.target.value })}>
              <option value="">Select enrolled student</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>{s.fullName} ({s.studentNumber || s.email})</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <FieldLabel required>Visit date</FieldLabel>
              <input type="date" required className={inputClassName} style={inputStyle} value={visitForm.visitDate} onChange={(e) => setVisitForm({ ...visitForm, visitDate: e.target.value })} />
            </div>
            <div>
              <FieldLabel>Referral status</FieldLabel>
              <select className={inputClassName} style={inputStyle} value={visitForm.referralStatus} onChange={(e) => setVisitForm({ ...visitForm, referralStatus: e.target.value })}>
                <option value="None">None</option>
                <option value="Pending Referral">Pending Referral</option>
                <option value="Referred to Clinic/Hospital">Referred to Clinic/Hospital</option>
              </select>
            </div>
          </div>
          <div>
            <FieldLabel required>Reported symptoms or reason</FieldLabel>
            <input required className={inputClassName} style={inputStyle} value={visitForm.symptoms} onChange={(e) => setVisitForm({ ...visitForm, symptoms: e.target.value })} />
          </div>
          <div>
            <FieldLabel>Observations</FieldLabel>
            <textarea rows={2} className={inputClassName} style={inputStyle} value={visitForm.observations} onChange={(e) => setVisitForm({ ...visitForm, observations: e.target.value })} />
          </div>
          <div>
            <FieldLabel>Authorized care provided</FieldLabel>
            <input className={inputClassName} style={inputStyle} value={visitForm.authorizedCare} onChange={(e) => setVisitForm({ ...visitForm, authorizedCare: e.target.value })} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <FieldLabel>Guardian notification</FieldLabel>
              <select className={inputClassName} style={inputStyle} value={visitForm.guardianNotificationStatus} onChange={(e) => setVisitForm({ ...visitForm, guardianNotificationStatus: e.target.value })}>
                <option value="Not Needed">Not Needed</option>
                <option value="Pending">Pending</option>
                <option value="Contacted">Contacted</option>
                <option value="Reached">Reached</option>
              </select>
            </div>
            <div>
              <FieldLabel>Follow-up date</FieldLabel>
              <input type="date" className={inputClassName} style={inputStyle} value={visitForm.followUpDate} onChange={(e) => setVisitForm({ ...visitForm, followUpDate: e.target.value })} />
            </div>
          </div>
          <div className="flex flex-wrap gap-4 text-xs">
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={visitForm.followUpRequired} onChange={(e) => setVisitForm({ ...visitForm, followUpRequired: e.target.checked })} />
              Follow-up required
            </label>
            <label className="flex items-center gap-2 cursor-pointer text-red-700">
              <input type="checkbox" checked={visitForm.emergencyEscalation} onChange={(e) => setVisitForm({ ...visitForm, emergencyEscalation: e.target.checked })} />
              Emergency escalation
            </label>
          </div>
          <button type="submit" className="w-full py-2.5 rounded-xl text-sm font-semibold text-white cursor-pointer" style={{ backgroundColor: 'var(--brand-primary)' }}>
            Save confidential visit
          </button>
        </form>
      </ModalDialog>

      {/* Add Clinic Supply Modal */}
      <ModalDialog open={supplyModalOpen} onClose={() => setSupplyModalOpen(false)} title="Add clinic supply item">
        <form onSubmit={handleAddSupply} className="space-y-4">
          <div>
            <FieldLabel required>Supply name</FieldLabel>
            <input required className={inputClassName} style={inputStyle} value={supplyForm.name} onChange={(e) => setSupplyForm({ ...supplyForm, name: e.target.value })} placeholder="e.g. Sterile gauze pads" />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <FieldLabel required>Quantity</FieldLabel>
              <input type="number" min={0} required className={inputClassName} style={inputStyle} value={supplyForm.quantity} onChange={(e) => setSupplyForm({ ...supplyForm, quantity: e.target.value })} />
            </div>
            <div>
              <FieldLabel>Reorder at</FieldLabel>
              <input type="number" min={0} className={inputClassName} style={inputStyle} value={supplyForm.reorderLevel} onChange={(e) => setSupplyForm({ ...supplyForm, reorderLevel: e.target.value })} />
            </div>
            <div>
              <FieldLabel>Unit</FieldLabel>
              <input className={inputClassName} style={inputStyle} value={supplyForm.unit} onChange={(e) => setSupplyForm({ ...supplyForm, unit: e.target.value })} />
            </div>
          </div>
          <button type="submit" className="w-full py-2.5 rounded-xl text-sm font-semibold text-white cursor-pointer" style={{ backgroundColor: 'var(--brand-primary)' }}>
            Save supply item
          </button>
        </form>
      </ModalDialog>
    </div>
  );
};
