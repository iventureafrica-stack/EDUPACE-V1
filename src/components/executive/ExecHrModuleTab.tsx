import React, { useCallback, useEffect, useState } from 'react';
import { Lock, Plus, Users } from 'lucide-react';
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
import { formatDate, formatMoney } from '../../lib/format';
import type { LeaveRequestRecord, StaffHrRecord } from '../../types';

interface HrPayload {
  enabled: boolean;
  canSeePayroll: boolean;
  staff: StaffHrRecord[];
  leaveRequests: LeaveRequestRecord[];
  teacherWorkload: {
    teacherId: string;
    teacherName: string;
    allocationsCount: number;
    lessonPlansCount: number;
    pendingReviewsCount: number;
  }[];
  missingAllocationsCount: number;
}

interface ExecHrModuleTabProps {
  currency: string;
  onNavigateSettings: () => void;
}

export const ExecHrModuleTab: React.FC<ExecHrModuleTabProps> = ({ currency, onNavigateSettings }) => {
  const [data, setData] = useState<HrPayload | null>(null);
  const [restrictedError, setRestrictedError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [staffModalOpen, setStaffModalOpen] = useState(false);
  const [leaveModalOpen, setLeaveModalOpen] = useState(false);

  const [staffForm, setStaffForm] = useState({
    fullName: '',
    email: '',
    department: '',
    position: '',
    phone: '',
    professionalDevelopment: '',
    payrollAmount: '',
  });

  const [leaveForm, setLeaveForm] = useState({
    staffName: '',
    department: '',
    leaveType: 'Annual',
    startDate: '',
    endDate: '',
    reason: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    setRestrictedError(null);
    try {
      const res = await apiRequest<HrPayload>('/api/exec/hr');
      setData(res);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to load HR module.';
      if (msg.toLowerCase().includes('authorization')) {
        setRestrictedError(msg);
      } else {
        setFeedback({ type: 'error', text: msg });
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/exec/hr/staff', {
        method: 'POST',
        body: JSON.stringify({
          fullName: staffForm.fullName,
          email: staffForm.email,
          department: staffForm.department,
          position: staffForm.position,
          phone: staffForm.phone,
          professionalDevelopment: staffForm.professionalDevelopment,
          confidentialPayrollMinor:
            data?.canSeePayroll && staffForm.payrollAmount
              ? Math.round(Number(staffForm.payrollAmount) * 100)
              : undefined,
        }),
      });
      setStaffModalOpen(false);
      setStaffForm({ fullName: '', email: '', department: '', position: '', phone: '', professionalDevelopment: '', payrollAmount: '' });
      setFeedback({ type: 'success', text: 'Staff profile recorded.' });
      await load();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Failed to add staff record.' });
    }
  };

  const handleAddLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/exec/hr/leave', { method: 'POST', body: JSON.stringify(leaveForm) });
      setLeaveModalOpen(false);
      setLeaveForm({ staffName: '', department: '', leaveType: 'Annual', startDate: '', endDate: '', reason: '' });
      setFeedback({ type: 'success', text: 'Leave request logged.' });
      await load();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Failed to log leave request.' });
    }
  };

  const handleReviewLeave = async (id: string, status: 'Approved' | 'Declined') => {
    try {
      await apiRequest(`/api/exec/hr/leave/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setFeedback({ type: 'success', text: `Leave request ${status.toLowerCase()}.` });
      await load();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Failed to update leave request.' });
    }
  };

  if (loading) return <SkeletonRows rows={4} />;

  if (restrictedError) {
    return (
      <div className="space-y-6">
        <SectionHeader title="Human Resources & Staff Oversight" subtitle="Role-restricted personnel management workspace." />
        <div
          className="p-6 rounded-2xl border flex items-start gap-3"
          style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-border)' }}
        >
          <Lock className="w-5 h-5 shrink-0 mt-0.5" style={{ color: 'var(--brand-primary)' }} />
          <div>
            <h3 className="text-sm font-bold">Authorized HR access required</h3>
            <p className="text-xs mt-1" style={{ color: 'var(--brand-text-muted)' }}>{restrictedError}</p>
          </div>
        </div>
      </div>
    );
  }

  if (!data?.enabled) {
    return (
      <div className="space-y-6">
        <SectionHeader title="Human Resources & Staff Oversight" subtitle="Optional module for staff directory, leave requests, and teaching workload oversight." />
        <EmptyState
          title="Human Resources module is currently disabled"
          description="Enable Human Resources inside Settings → Modules to manage staff records, leave requests, and workload monitoring. Confidential payroll remains separately gated."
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
        title="Human Resources & Staff Oversight"
        subtitle="Staff directory, leave management, lesson coverage, and teaching workload. Payroll remains separately restricted."
        action={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setLeaveModalOpen(true)}
              className="px-3.5 py-2 rounded-xl border text-xs font-semibold cursor-pointer"
              style={{ borderColor: 'var(--brand-border)' }}
            >
              Log leave request
            </button>
            <button
              type="button"
              onClick={() => setStaffModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer"
              style={{ backgroundColor: 'var(--brand-primary)' }}
            >
              <Plus className="w-3.5 h-3.5" /> Add staff record
            </button>
          </div>
        }
      />

      {feedback && <InlineAlert type={feedback.type} message={feedback.text} onDismiss={() => setFeedback(null)} />}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-[21px]">
        <MetricTile label="Staff records" value={data.staff.length} detail="Directory entries" />
        <MetricTile label="Active teachers" value={data.teacherWorkload.length} detail="Workload tracked" />
        <MetricTile label="Pending leave" value={data.leaveRequests.filter((l) => l.status === 'Pending').length} detail={`${data.leaveRequests.length} total requests`} />
        <MetricTile label="Unassigned subjects" value={data.missingAllocationsCount} detail="Need teacher allocation" />
      </div>

      {/* Staff Directory */}
      <div
        className="p-5 sm:p-[28px] rounded-2xl border space-y-4"
        style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-border)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-bold flex items-center gap-2">
            <Users className="w-4 h-4" style={{ color: 'var(--brand-primary)' }} />
            Staff directory ({data.staff.length})
          </h3>
          {!data.canSeePayroll && (
            <span className="text-xs inline-flex items-center gap-1" style={{ color: 'var(--brand-text-muted)' }}>
              <Lock className="w-3 h-3" /> Payroll fields restricted
            </span>
          )}
        </div>
        {data.staff.length === 0 ? (
          <p className="text-sm" style={{ color: 'var(--brand-text-muted)' }}>No staff directory entries yet.</p>
        ) : (
          <div className="divide-y text-sm" style={{ borderColor: 'var(--brand-border)' }}>
            {data.staff.map((s) => (
              <div key={s.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-semibold break-words">{s.fullName}</div>
                  <div className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>
                    {s.position} · {s.department}{s.email ? ` · ${s.email}` : ''}
                  </div>
                </div>
                <div className="text-xs text-right shrink-0 space-y-0.5">
                  <div className="font-semibold">{s.employmentStatus}</div>
                  {data.canSeePayroll && typeof s.confidentialPayrollMinor === 'number' && (
                    <div className="tabular-nums" style={{ color: 'var(--brand-text-muted)' }}>
                      Payroll: {formatMoney(s.confidentialPayrollMinor, s.payrollCurrency || currency)}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Teaching Workload */}
      <div
        className="p-5 sm:p-[28px] rounded-2xl border space-y-4"
        style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-border)' }}
      >
        <h3 className="text-base font-bold">Teaching workload &amp; lesson coverage</h3>
        {data.teacherWorkload.length === 0 ? (
          <p className="text-sm" style={{ color: 'var(--brand-text-muted)' }}>No active teachers verified yet.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {data.teacherWorkload.map((t) => (
              <div key={t.teacherId} className="p-4 rounded-xl border text-xs space-y-1.5" style={{ backgroundColor: 'var(--brand-surface-alt)', borderColor: 'var(--brand-border)' }}>
                <div className="text-sm font-bold break-words">{t.teacherName}</div>
                <div className="flex justify-between"><span>Class allocations</span><span className="font-semibold tabular-nums">{t.allocationsCount}</span></div>
                <div className="flex justify-between"><span>Lesson plans</span><span className="font-semibold tabular-nums">{t.lessonPlansCount}</span></div>
                <div className="flex justify-between"><span>Pending reviews</span><span className="font-semibold tabular-nums">{t.pendingReviewsCount}</span></div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Leave Requests */}
      <div
        className="p-5 sm:p-[28px] rounded-2xl border space-y-4"
        style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-border)' }}
      >
        <h3 className="text-base font-bold">Leave requests ({data.leaveRequests.length})</h3>
        {data.leaveRequests.length === 0 ? (
          <p className="text-sm" style={{ color: 'var(--brand-text-muted)' }}>No leave requests logged.</p>
        ) : (
          <div className="divide-y text-sm" style={{ borderColor: 'var(--brand-border)' }}>
            {data.leaveRequests.map((l) => (
              <div key={l.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-semibold">{l.staffName} · <span className="text-xs font-normal" style={{ color: 'var(--brand-text-muted)' }}>{l.leaveType}</span></div>
                  <div className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>
                    {formatDate(l.startDate)} – {formatDate(l.endDate)} · {l.department} · {l.status}
                  </div>
                </div>
                {l.status === 'Pending' && (
                  <div className="flex gap-2 shrink-0">
                    <button type="button" onClick={() => void handleReviewLeave(l.id, 'Approved')} className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white cursor-pointer" style={{ backgroundColor: 'var(--brand-primary)' }}>
                      Approve
                    </button>
                    <button type="button" onClick={() => void handleReviewLeave(l.id, 'Declined')} className="px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer text-red-700" style={{ borderColor: 'var(--brand-border)' }}>
                      Decline
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add Staff Modal */}
      <ModalDialog open={staffModalOpen} onClose={() => setStaffModalOpen(false)} title="Add staff directory record">
        <form onSubmit={handleAddStaff} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <FieldLabel required>Full name</FieldLabel>
              <input required className={inputClassName} style={inputStyle} value={staffForm.fullName} onChange={(e) => setStaffForm({ ...staffForm, fullName: e.target.value })} />
            </div>
            <div>
              <FieldLabel>Email</FieldLabel>
              <input type="email" className={inputClassName} style={inputStyle} value={staffForm.email} onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })} />
            </div>
            <div>
              <FieldLabel required>Department</FieldLabel>
              <input required className={inputClassName} style={inputStyle} value={staffForm.department} onChange={(e) => setStaffForm({ ...staffForm, department: e.target.value })} />
            </div>
            <div>
              <FieldLabel required>Position</FieldLabel>
              <input required className={inputClassName} style={inputStyle} value={staffForm.position} onChange={(e) => setStaffForm({ ...staffForm, position: e.target.value })} />
            </div>
          </div>
          <div>
            <FieldLabel>Professional development / certifications</FieldLabel>
            <input className={inputClassName} style={inputStyle} value={staffForm.professionalDevelopment} onChange={(e) => setStaffForm({ ...staffForm, professionalDevelopment: e.target.value })} />
          </div>
          {data.canSeePayroll && (
            <div>
              <FieldLabel>Confidential monthly payroll ({currency})</FieldLabel>
              <input type="number" min={0} step="0.01" className={inputClassName} style={inputStyle} value={staffForm.payrollAmount} onChange={(e) => setStaffForm({ ...staffForm, payrollAmount: e.target.value })} />
            </div>
          )}
          <button type="submit" className="w-full py-2.5 rounded-xl text-sm font-semibold text-white cursor-pointer" style={{ backgroundColor: 'var(--brand-primary)' }}>
            Save staff record
          </button>
        </form>
      </ModalDialog>

      {/* Log Leave Modal */}
      <ModalDialog open={leaveModalOpen} onClose={() => setLeaveModalOpen(false)} title="Log staff leave request">
        <form onSubmit={handleAddLeave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <FieldLabel required>Staff name</FieldLabel>
              <input required className={inputClassName} style={inputStyle} value={leaveForm.staffName} onChange={(e) => setLeaveForm({ ...leaveForm, staffName: e.target.value })} />
            </div>
            <div>
              <FieldLabel>Leave type</FieldLabel>
              <select className={inputClassName} style={inputStyle} value={leaveForm.leaveType} onChange={(e) => setLeaveForm({ ...leaveForm, leaveType: e.target.value })}>
                <option value="Annual">Annual</option>
                <option value="Sick">Sick</option>
                <option value="Compassionate">Compassionate</option>
                <option value="Study">Study</option>
                <option value="Unpaid">Unpaid</option>
              </select>
            </div>
            <div>
              <FieldLabel required>Start date</FieldLabel>
              <input type="date" required className={inputClassName} style={inputStyle} value={leaveForm.startDate} onChange={(e) => setLeaveForm({ ...leaveForm, startDate: e.target.value })} />
            </div>
            <div>
              <FieldLabel required>End date</FieldLabel>
              <input type="date" required className={inputClassName} style={inputStyle} value={leaveForm.endDate} onChange={(e) => setLeaveForm({ ...leaveForm, endDate: e.target.value })} />
            </div>
          </div>
          <div>
            <FieldLabel>Department</FieldLabel>
            <input className={inputClassName} style={inputStyle} value={leaveForm.department} onChange={(e) => setLeaveForm({ ...leaveForm, department: e.target.value })} />
          </div>
          <div>
            <FieldLabel>Reason / coverage note</FieldLabel>
            <textarea rows={2} className={inputClassName} style={inputStyle} value={leaveForm.reason} onChange={(e) => setLeaveForm({ ...leaveForm, reason: e.target.value })} />
          </div>
          <button type="submit" className="w-full py-2.5 rounded-xl text-sm font-semibold text-white cursor-pointer" style={{ backgroundColor: 'var(--brand-primary)' }}>
            Submit leave request
          </button>
        </form>
      </ModalDialog>
    </div>
  );
};
