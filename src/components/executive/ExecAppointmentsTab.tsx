import React, { useCallback, useEffect, useState } from 'react';
import {
  Briefcase,
  CheckCircle2,
  FileText,
  Lock,
  Plus,
  ShieldCheck,
  Upload,
  UserCheck,
} from 'lucide-react';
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
import { AccordionPanel } from '../guardian/AccordionPanel';
import { apiRequest, uploadFileWithProgress } from '../../lib/api';
import { formatDate } from '../../lib/format';
import type {
  AdminPosition,
  AppointmentStage,
  Campus,
  DelegablePermissionKey,
  PortalRole,
  StaffAppointmentRecord,
  StaffVacancy,
} from '../../types';

const PERMISSION_OPTIONS: { key: DelegablePermissionKey; label: string }[] = [
  { key: 'admissions_review', label: 'Review admissions & applications' },
  { key: 'academic_oversight', label: 'Academic oversight' },
  { key: 'lesson_plan_review', label: 'Review lesson plans' },
  { key: 'communications_send', label: 'Send departmental communications' },
  { key: 'utilities_manage', label: 'Submit & verify campus utilities' },
  { key: 'reports_generate', label: 'Generate institutional reports' },
  { key: 'hr_recommend', label: 'Recommend staff appointments' },
  { key: 'operations_manage', label: 'Manage campus operations' },
];

const ADMIN_POSITIONS: AdminPosition[] = [
  'Head Teacher',
  'Deputy Head Teacher',
  'Academic Administrator',
  'Registrar',
  'Finance Officer',
  'Nurse / Health Officer',
  'Librarian',
  'Operations Manager',
  'Human Resources Officer',
];

interface AppointmentsPayload {
  vacancies: StaffVacancy[];
  appointments: StaffAppointmentRecord[];
  renewalsDueCount: number;
  capabilities: {
    canApproveAppointments: boolean;
    canRecommendAppointments: boolean;
    canManagePermissions: boolean;
  };
}

interface ExecAppointmentsTabProps {
  campuses: Campus[];
  onChanged: () => Promise<void>;
}

export const ExecAppointmentsTab: React.FC<ExecAppointmentsTabProps> = ({ campuses, onChanged }) => {
  const [data, setData] = useState<AppointmentsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [vacancyModal, setVacancyModal] = useState(false);
  const [candidateModal, setCandidateModal] = useState(false);
  const [permTarget, setPermTarget] = useState<StaffAppointmentRecord | null>(null);
  const [selectedPerms, setSelectedPerms] = useState<DelegablePermissionKey[]>([]);
  const [activateOnApprove, setActivateOnApprove] = useState(true);
  const [uploadingForId, setUploadingForId] = useState<string | null>(null);
  const [uploadPct, setUploadPct] = useState(0);

  const [vacancyForm, setVacancyForm] = useState({
    title: '',
    department: '',
    employmentType: 'Full-time',
    campusId: '',
    closingDate: '',
    description: '',
    requirements: '',
  });

  const [candForm, setCandForm] = useState({
    applicantName: '',
    email: '',
    phone: '',
    department: '',
    position: '',
    employmentType: 'Full-time',
    proposedRole: 'teacher' as PortalRole,
    proposedAdminPosition: 'Academic Administrator' as AdminPosition,
    campusId: '',
    vacancyId: '',
    qualificationNotes: '',
    probationEndsAt: '',
    contractRenewalDate: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<AppointmentsPayload>('/api/appointments/overview');
      setData(res);
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Unable to load appointment pipeline.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreateVacancy = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/appointments/vacancies', { method: 'POST', body: JSON.stringify(vacancyForm) });
      setVacancyModal(false);
      setVacancyForm({ title: '', department: '', employmentType: 'Full-time', campusId: '', closingDate: '', description: '', requirements: '' });
      setFeedback({ type: 'success', text: 'Vacancy published to recruitment pipeline.' });
      await load();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Failed to create vacancy.' });
    }
  };

  const handleAddCandidate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/appointments', { method: 'POST', body: JSON.stringify(candForm) });
      setCandidateModal(false);
      setCandForm({
        applicantName: '', email: '', phone: '', department: '', position: '', employmentType: 'Full-time',
        proposedRole: 'teacher', proposedAdminPosition: 'Academic Administrator', campusId: '', vacancyId: '',
        qualificationNotes: '', probationEndsAt: '', contractRenewalDate: '',
      });
      setFeedback({ type: 'success', text: 'Candidate added to appointment workflow.' });
      await load();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Failed to add candidate.' });
    }
  };

  const handleStage = async (id: string, stage: AppointmentStage, note?: string) => {
    try {
      await apiRequest(`/api/appointments/${encodeURIComponent(id)}/transition`, {
        method: 'POST',
        body: JSON.stringify({ stage, note }),
      });
      setFeedback({ type: 'success', text: `Candidate updated to ${stage}.` });
      await load();
      await onChanged();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Transition failed.' });
    }
  };

  const handleApprovePermissions = async () => {
    if (!permTarget) return;
    try {
      await apiRequest(`/api/appointments/${encodeURIComponent(permTarget.id)}/approve-permissions`, {
        method: 'POST',
        body: JSON.stringify({ permissions: selectedPerms, activateAccount: activateOnApprove }),
      });
      setPermTarget(null);
      setFeedback({
        type: 'success',
        text: activateOnApprove
          ? 'Permissions approved and staff account activated cleanly.'
          : 'System permission scope approved separately from appointment.',
      });
      await load();
      await onChanged();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Permission approval failed.' });
    }
  };

  const handleDropFile = async (appointmentId: string, file: File) => {
    setUploadingForId(appointmentId);
    setUploadPct(5);
    try {
      const base64Data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = String(reader.result || '');
          resolve(result.includes(',') ? result.split(',')[1] : result);
        };
        reader.onerror = () => reject(new Error('Failed to read file.'));
        reader.readAsDataURL(file);
      });
      const uploaded = await uploadFileWithProgress(
        {
          category: 'identity_document',
          originalName: file.name,
          mimeType: file.type || 'application/pdf',
          base64Data,
          isPrivateSensitive: true,
          relatedEntityId: appointmentId,
        },
        (pct) => setUploadPct(pct),
      );
      await apiRequest(`/api/appointments/${encodeURIComponent(appointmentId)}/documents`, {
        method: 'PATCH',
        body: JSON.stringify({ fileId: uploaded.id }),
      });
      setFeedback({ type: 'success', text: `Attached confidential file "${file.name}".` });
      await load();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Upload failed.' });
    } finally {
      setUploadingForId(null);
      setUploadPct(0);
    }
  };

  if (loading || !data) return <SkeletonRows rows={5} />;

  const { capabilities } = data;
  const awaitingApproval = data.appointments.filter((a) => a.stage === 'Recommended').length;
  const awaitingPerms = data.appointments.filter(
    (a) =>
      !a.permissionsApproved &&
      ['Executive Approved', 'Appointment Letter Sent', 'Accepted', 'Onboarding'].includes(a.stage),
  ).length;

  return (
    <div className="space-y-[34px]">
      <SectionHeader
        title="Staff Appointment & Permissions Centre"
        subtitle="Vacancy → Application → Verification → Interview → Recommendation → Executive Approval → Separate Permission Approval & Account Activation."
        action={
          capabilities.canRecommendAppointments ? (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setVacancyModal(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold cursor-pointer"
                style={{ borderColor: 'var(--brand-border)', color: 'var(--brand-text)' }}
              >
                <Briefcase className="w-3.5 h-3.5" /> New vacancy
              </button>
              <button
                type="button"
                onClick={() => setCandidateModal(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer"
                style={{ backgroundColor: 'var(--brand-primary)' }}
              >
                <Plus className="w-3.5 h-3.5" /> Add candidate
              </button>
            </div>
          ) : undefined
        }
      />

      {feedback && <InlineAlert type={feedback.type} message={feedback.text} onDismiss={() => setFeedback(null)} />}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-[21px]">
        <MetricTile label="Open vacancies" value={data.vacancies.filter((v) => v.status === 'Open').length} detail={`${data.vacancies.length} total posted`} />
        <MetricTile label="Awaiting CEO approval" value={awaitingApproval} detail="Recommended candidates" />
        <MetricTile label="Awaiting permissions" value={awaitingPerms} detail="Approved, not yet activated" />
        <MetricTile label="Contract renewals due" value={data.renewalsDueCount} detail="Within next 60 days" />
      </div>

      {!capabilities.canApproveAppointments && (
        <div
          className="p-4 rounded-xl border flex items-start gap-2.5 text-xs"
          style={{ backgroundColor: 'var(--brand-surface-alt)', borderColor: 'var(--brand-border)', color: 'var(--brand-text-muted)' }}
        >
          <Lock className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--brand-primary)' }} />
          <span>
            You can add candidates, verify qualifications, log interviews, and recommend appointments.
            Final Executive Approval, appointment letters, system permissions, and offboarding remain strictly reserved for the <strong>Rector / CEO</strong>.
          </span>
        </div>
      )}

      {/* Pipeline */}
      <div className="space-y-3">
        <h3 className="text-base font-bold">Recruitment &amp; appointment pipeline ({data.appointments.length})</h3>
        {data.appointments.length === 0 ? (
          <EmptyState
            title="No staff appointments in progress"
            description="Create a vacancy or add a candidate to run the complete appointment, contract, drag-and-drop document, and permission approval workflow."
          />
        ) : (
          <div className="space-y-3">
            {data.appointments.map((rec) => (
              <AccordionPanel
                key={rec.id}
                title={`${rec.applicantName} — ${rec.position}`}
                subtitle={`${rec.department} · ${rec.employmentType} · ${rec.email}`}
                icon={<UserCheck className="w-4 h-4" />}
                meta={rec.stage}
                defaultOpen={rec.stage === 'Recommended' || (!rec.permissionsApproved && rec.stage === 'Executive Approved')}
              >
                <div className="space-y-4 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="p-3 rounded-xl" style={{ backgroundColor: 'var(--brand-surface-alt)' }}>
                      <div style={{ color: 'var(--brand-text-muted)' }}>Qualifications</div>
                      <div className="font-semibold mt-0.5">{rec.qualificationsVerified ? 'Verified' : 'Pending verification'}</div>
                    </div>
                    <div className="p-3 rounded-xl" style={{ backgroundColor: 'var(--brand-surface-alt)' }}>
                      <div style={{ color: 'var(--brand-text-muted)' }}>System permissions</div>
                      <div className="font-semibold mt-0.5">
                        {rec.permissionsApproved ? `Approved (${rec.grantedPermissions.length} scopes)` : 'Not granted yet (separate step)'}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl" style={{ backgroundColor: 'var(--brand-surface-alt)' }}>
                      <div style={{ color: 'var(--brand-text-muted)' }}>Contract / Renewal</div>
                      <div className="font-semibold mt-0.5">{rec.contractRenewalDate ? formatDate(rec.contractRenewalDate) : 'Not set'}</div>
                    </div>
                  </div>

                  {/* Drag & Drop Document Upload */}
                  <div
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const file = e.dataTransfer.files?.[0];
                      if (file) void handleDropFile(rec.id, file);
                    }}
                    className="p-4 rounded-xl border border-dashed flex flex-wrap items-center justify-between gap-3"
                    style={{ borderColor: 'var(--brand-border)', backgroundColor: 'var(--brand-surface-alt)' }}
                  >
                    <div className="flex items-center gap-2">
                      <Upload className="w-4 h-4 shrink-0" style={{ color: 'var(--brand-primary)' }} />
                      <span>
                        {uploadingForId === rec.id
                          ? `Uploading confidential document... ${uploadPct}%`
                          : `Drag & drop contract, CV, or qualification certificate (${rec.documentFileIds.length} attached)`}
                      </span>
                    </div>
                    <label className="px-3 py-1.5 rounded-lg border font-semibold cursor-pointer bg-white" style={{ borderColor: 'var(--brand-border)', color: 'var(--brand-primary)' }}>
                      Browse file
                      <input
                        type="file"
                        className="sr-only"
                        accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) void handleDropFile(rec.id, file);
                        }}
                      />
                    </label>
                  </div>

                  {/* Stage Action Buttons */}
                  <div className="flex flex-wrap gap-2">
                    {rec.stage === 'Application' && capabilities.canRecommendAppointments && (
                      <button type="button" onClick={() => void handleStage(rec.id, 'Qualification Verification', 'Credentials reviewed.')} className="px-3 py-1.5 rounded-lg border font-semibold cursor-pointer" style={{ borderColor: 'var(--brand-border)' }}>
                        Verify qualifications
                      </button>
                    )}
                    {rec.stage === 'Qualification Verification' && capabilities.canRecommendAppointments && (
                      <button type="button" onClick={() => void handleStage(rec.id, 'Interview', 'Interview scheduled.')} className="px-3 py-1.5 rounded-lg border font-semibold cursor-pointer" style={{ borderColor: 'var(--brand-border)' }}>
                        Move to Interview
                      </button>
                    )}
                    {(rec.stage === 'Interview' || rec.stage === 'Qualification Verification') && capabilities.canRecommendAppointments && (
                      <button type="button" onClick={() => void handleStage(rec.id, 'Recommended', 'Recommended for Executive Approval.')} className="px-3 py-1.5 rounded-lg text-white font-semibold cursor-pointer" style={{ backgroundColor: 'var(--brand-primary)' }}>
                        Recommend for CEO Approval
                      </button>
                    )}
                    {rec.stage === 'Recommended' && capabilities.canApproveAppointments && (
                      <>
                        <button type="button" onClick={() => void handleStage(rec.id, 'Executive Approved', 'Approved by Rector / CEO.')} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-white font-semibold cursor-pointer" style={{ backgroundColor: 'var(--brand-primary)' }}>
                          <CheckCircle2 className="w-3.5 h-3.5" /> Executive Approve
                        </button>
                        <button type="button" onClick={() => void handleStage(rec.id, 'Declined', 'Not selected.')} className="px-3 py-1.5 rounded-lg border font-semibold text-red-700 cursor-pointer" style={{ borderColor: 'var(--brand-border)' }}>
                          Decline
                        </button>
                      </>
                    )}
                    {rec.stage === 'Executive Approved' && capabilities.canApproveAppointments && (
                      <button type="button" onClick={() => void handleStage(rec.id, 'Appointment Letter Sent')} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border font-semibold cursor-pointer" style={{ borderColor: 'var(--brand-border)', color: 'var(--brand-primary)' }}>
                        <FileText className="w-3.5 h-3.5" /> Issue Appointment Letter
                      </button>
                    )}
                    {rec.stage === 'Appointment Letter Sent' && capabilities.canRecommendAppointments && (
                      <button type="button" onClick={() => void handleStage(rec.id, 'Accepted')} className="px-3 py-1.5 rounded-lg border font-semibold cursor-pointer" style={{ borderColor: 'var(--brand-border)' }}>
                        Record Acceptance
                      </button>
                    )}
                    {rec.stage === 'Accepted' && capabilities.canRecommendAppointments && (
                      <button type="button" onClick={() => void handleStage(rec.id, 'Onboarding')} className="px-3 py-1.5 rounded-lg border font-semibold cursor-pointer" style={{ borderColor: 'var(--brand-border)' }}>
                        Start Onboarding
                      </button>
                    )}
                    {['Executive Approved', 'Appointment Letter Sent', 'Accepted', 'Onboarding', 'Active'].includes(rec.stage) &&
                      capabilities.canManagePermissions && (
                        <button
                          type="button"
                          onClick={() => {
                            setPermTarget(rec);
                            setSelectedPerms(rec.grantedPermissions || []);
                            setActivateOnApprove(!rec.linkedUserId);
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-white font-semibold cursor-pointer"
                          style={{ backgroundColor: '#134E4A' }}
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          {rec.permissionsApproved ? 'Update Permissions' : 'Approve Permissions & Activate'}
                        </button>
                      )}
                    {rec.stage === 'Active' && capabilities.canApproveAppointments && (
                      <button type="button" onClick={() => void handleStage(rec.id, 'Offboarded', 'Account suspended upon offboarding.')} className="px-3 py-1.5 rounded-lg border font-semibold text-red-700 cursor-pointer" style={{ borderColor: 'var(--brand-border)' }}>
                        Offboard &amp; Revoke Access
                      </button>
                    )}
                  </div>

                  {rec.history.length > 0 && (
                    <div className="pt-2 border-t space-y-1" style={{ borderColor: 'var(--brand-border)', color: 'var(--brand-text-muted)' }}>
                      {rec.history.slice(0, 4).map((h, i) => (
                        <div key={i}>
                          <strong>{h.stage}</strong> · {h.actorName} · {formatDate(h.at)}
                          {h.note ? ` — ${h.note}` : ''}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </AccordionPanel>
            ))}
          </div>
        )}
      </div>

      {/* Create Vacancy Modal */}
      <ModalDialog open={vacancyModal} onClose={() => setVacancyModal(false)} title="Create staff vacancy">
        <form onSubmit={handleCreateVacancy} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <FieldLabel required>Position title</FieldLabel>
              <input required className={inputClassName} style={inputStyle} value={vacancyForm.title} onChange={(e) => setVacancyForm({ ...vacancyForm, title: e.target.value })} placeholder="e.g. Science Teacher" />
            </div>
            <div>
              <FieldLabel required>Department</FieldLabel>
              <input required className={inputClassName} style={inputStyle} value={vacancyForm.department} onChange={(e) => setVacancyForm({ ...vacancyForm, department: e.target.value })} placeholder="e.g. Academics" />
            </div>
            <div>
              <FieldLabel>Employment type</FieldLabel>
              <select className={inputClassName} style={inputStyle} value={vacancyForm.employmentType} onChange={(e) => setVacancyForm({ ...vacancyForm, employmentType: e.target.value })}>
                <option value="Full-time">Full-time</option>
                <option value="Part-time">Part-time</option>
                <option value="Contract">Contract</option>
                <option value="Temporary">Temporary</option>
              </select>
            </div>
            <div>
              <FieldLabel>Closing date</FieldLabel>
              <input type="date" className={inputClassName} style={inputStyle} value={vacancyForm.closingDate} onChange={(e) => setVacancyForm({ ...vacancyForm, closingDate: e.target.value })} />
            </div>
          </div>
          <div>
            <FieldLabel>Description</FieldLabel>
            <textarea rows={2} className={inputClassName} style={inputStyle} value={vacancyForm.description} onChange={(e) => setVacancyForm({ ...vacancyForm, description: e.target.value })} />
          </div>
          <button type="submit" className="w-full py-2.5 rounded-xl text-sm font-semibold text-white cursor-pointer" style={{ backgroundColor: 'var(--brand-primary)' }}>
            Publish vacancy
          </button>
        </form>
      </ModalDialog>

      {/* Add Candidate Modal */}
      <ModalDialog open={candidateModal} onClose={() => setCandidateModal(false)} title="Add candidate to appointment pipeline">
        <form onSubmit={handleAddCandidate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <FieldLabel required>Full name</FieldLabel>
              <input required className={inputClassName} style={inputStyle} value={candForm.applicantName} onChange={(e) => setCandForm({ ...candForm, applicantName: e.target.value })} />
            </div>
            <div>
              <FieldLabel required>Email</FieldLabel>
              <input type="email" required className={inputClassName} style={inputStyle} value={candForm.email} onChange={(e) => setCandForm({ ...candForm, email: e.target.value })} />
            </div>
            <div>
              <FieldLabel required>Department</FieldLabel>
              <input required className={inputClassName} style={inputStyle} value={candForm.department} onChange={(e) => setCandForm({ ...candForm, department: e.target.value })} />
            </div>
            <div>
              <FieldLabel required>Position</FieldLabel>
              <input required className={inputClassName} style={inputStyle} value={candForm.position} onChange={(e) => setCandForm({ ...candForm, position: e.target.value })} />
            </div>
            <div>
              <FieldLabel>Proposed portal role</FieldLabel>
              <select className={inputClassName} style={inputStyle} value={candForm.proposedRole} onChange={(e) => setCandForm({ ...candForm, proposedRole: e.target.value as PortalRole })}>
                <option value="teacher">Teacher</option>
                <option value="admin">Administrator / Staff Leadership</option>
                <option value="finance">Finance Officer / Bursar</option>
              </select>
            </div>
            {candForm.proposedRole === 'admin' && (
              <div>
                <FieldLabel>Proposed admin position</FieldLabel>
                <select className={inputClassName} style={inputStyle} value={candForm.proposedAdminPosition} onChange={(e) => setCandForm({ ...candForm, proposedAdminPosition: e.target.value as AdminPosition })}>
                  {ADMIN_POSITIONS.map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
              </div>
            )}
            <div>
              <FieldLabel>Campus</FieldLabel>
              <select className={inputClassName} style={inputStyle} value={candForm.campusId} onChange={(e) => setCandForm({ ...candForm, campusId: e.target.value })}>
                <option value="">All / Unassigned</option>
                {campuses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <FieldLabel>Contract renewal date</FieldLabel>
              <input type="date" className={inputClassName} style={inputStyle} value={candForm.contractRenewalDate} onChange={(e) => setCandForm({ ...candForm, contractRenewalDate: e.target.value })} />
            </div>
          </div>
          <div>
            <FieldLabel>Qualification summary</FieldLabel>
            <textarea rows={2} className={inputClassName} style={inputStyle} value={candForm.qualificationNotes} onChange={(e) => setCandForm({ ...candForm, qualificationNotes: e.target.value })} />
          </div>
          <button type="submit" className="w-full py-2.5 rounded-xl text-sm font-semibold text-white cursor-pointer" style={{ backgroundColor: 'var(--brand-primary)' }}>
            Add candidate
          </button>
        </form>
      </ModalDialog>

      {/* Separate Permission Approval Modal */}
      <ModalDialog
        open={Boolean(permTarget)}
        onClose={() => setPermTarget(null)}
        title={`Approve permissions: ${permTarget?.applicantName || ''}`}
        subtitle="System access is intentionally approved separately from employment appointment."
      >
        <div className="space-y-4">
          <div className="space-y-2">
            {PERMISSION_OPTIONS.map((p) => (
              <label key={p.key} className="flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={selectedPerms.includes(p.key)}
                  onChange={(e) =>
                    setSelectedPerms(
                      e.target.checked ? [...selectedPerms, p.key] : selectedPerms.filter((k) => k !== p.key),
                    )
                  }
                />
                <span>{p.label}</span>
              </label>
            ))}
          </div>
          <label className="flex items-center gap-2 text-xs font-semibold pt-2 border-t cursor-pointer" style={{ borderColor: 'var(--brand-border)' }}>
            <input type="checkbox" checked={activateOnApprove} onChange={(e) => setActivateOnApprove(e.target.checked)} />
            Activate EduPACE account immediately and sync to HR Directory
          </label>
          <button type="button" onClick={() => void handleApprovePermissions()} className="w-full py-2.5 rounded-xl text-sm font-semibold text-white cursor-pointer" style={{ backgroundColor: 'var(--brand-primary)' }}>
            Confirm permission approval
          </button>
        </div>
      </ModalDialog>
    </div>
  );
};
