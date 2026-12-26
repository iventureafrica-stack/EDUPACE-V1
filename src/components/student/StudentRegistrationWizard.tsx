import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, Plus, Save, Trash2 } from 'lucide-react';
import { FieldLabel, InlineAlert } from '../UiPrimitives';
import { PhotoCropper } from '../PhotoCropper';
import { FileDropzone, type UploadedItem } from '../FileDropzone';
import { apiRequest, setAuthToken, uploadFileWithProgress } from '../../lib/api';
import type { GuardianBioEntry, SessionState, StudentEmailType } from '../../types';

const DRAFT_STORAGE_KEY = 'edupace_student_reg_draft_v1';

const inputClass =
  'w-full px-4 py-3.5 text-sm rounded-xl border transition-colors';
const inputStyle: React.CSSProperties = {
  borderColor: 'var(--brand-border)',
  backgroundColor: 'var(--brand-surface)',
  color: 'var(--brand-text)',
};

interface StudentRegistrationWizardProps {
  onAuthenticated: (session: SessionState) => void;
  onError: (msg: string | null) => void;
}

export const StudentRegistrationWizard: React.FC<StudentRegistrationWizardProps> = ({
  onAuthenticated,
  onError,
}) => {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [loading, setLoading] = useState(false);
  const [draftNote, setDraftNote] = useState<string | null>(null);
  const [lookedUpSchool, setLookedUpSchool] = useState<{
    name: string;
    classes: { id: string; name: string; stream?: string }[];
  } | null>(null);

  // Never store passwords in localStorage!
  const [password, setPassword] = useState('');
  const [form, setForm] = useState({
    institutionCode: 'IVENTURE',
    emailType: 'personal' as StudentEmailType,
    email: '',
    firstName: '',
    middleName: '',
    surname: '',
    preferredName: '',
    dateOfBirth: '',
    gender: '',
    nationality: '',
    phone: '',
    residentialAddress: '',
    nationalIdRef: '',
    previousSchool: '',
    previousCurriculum: '',
    requestedClassId: '',
    requestedAcademicYear: '2026',
  });
  const [guardians, setGuardians] = useState<GuardianBioEntry[]>([]);
  const [studentPhoto, setStudentPhoto] = useState<{
    dataUrl: string;
    fileName: string;
    mimeType: string;
    width: number;
    height: number;
  } | null>(null);
  const [pendingSession, setPendingSession] = useState<SessionState | null>(null);
  const [academicDocs, setAcademicDocs] = useState<UploadedItem[]>([]);
  const [identityDocs, setIdentityDocs] = useState<UploadedItem[]>([]);
  const [verifyInfo, setVerifyInfo] = useState<{ message: string; sandboxCode?: string } | null>(null);
  const [verifyCode, setVerifyCode] = useState('');

  // Restore saved non-sensitive draft
  useEffect(() => {
    try {
      const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { form?: typeof form; guardians?: GuardianBioEntry[]; step?: number };
        if (parsed.form) setForm((prev) => ({ ...prev, ...parsed.form }));
        if (Array.isArray(parsed.guardians)) setGuardians(parsed.guardians);
        if (parsed.step && parsed.step >= 1 && parsed.step <= 3) {
          setStep(parsed.step as 1 | 2 | 3);
        }
        setDraftNote('Resumed your saved registration draft (passwords are never stored locally).');
      }
    } catch {
      // ignore corrupted draft
    }
  }, []);

  const saveDraftLocally = () => {
    try {
      localStorage.setItem(
        DRAFT_STORAGE_KEY,
        JSON.stringify({ form, guardians, step: step === 4 ? 3 : step, savedAt: new Date().toISOString() }),
      );
      setDraftNote('Draft saved locally on this device so you can resume anytime.');
    } catch {
      setDraftNote('Unable to save draft on this device.');
    }
  };

  const lookupInstitution = async () => {
    const code = form.institutionCode.trim().toUpperCase();
    if (!code) return;
    onError(null);
    try {
      const res = await apiRequest<{
        institution: { name: string; code: string };
        classes: { id: string; name: string; stream?: string }[];
      }>(`/api/public/institution/${encodeURIComponent(code)}/classes`);
      setLookedUpSchool({ name: res.institution.name, classes: res.classes });
    } catch (err) {
      setLookedUpSchool(null);
      onError(err instanceof Error ? err.message : 'Institution code not found.');
    }
  };

  const addGuardian = () => {
    setGuardians((prev) => [
      ...prev,
      {
        id: `grd_${Date.now()}_${prev.length}`,
        fullName: '',
        relationship: 'Parent / Guardian',
        phone: '',
        email: '',
        residentialAddress: '',
        occupation: '',
        emergencyContact: '',
        isPrimary: prev.length === 0,
        authorizedPickup: true,
      },
    ]);
  };

  const handleSubmitApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    const fullName = [form.firstName, form.middleName, form.surname].filter(Boolean).join(' ').trim();
    if (!form.institutionCode || !fullName || !form.email || password.length < 8) {
      onError('Institution code, full name, email address, and an 8+ character password are required.');
      return;
    }
    setLoading(true);
    onError(null);
    try {
      const primaryGuardian = guardians.find((g) => g.isPrimary) || guardians[0];
      const session = await apiRequest<SessionState>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          institutionCode: form.institutionCode,
          fullName,
          email: form.email.trim(),
          password,
          role: 'student',
          phone: form.phone,
          dateOfBirth: form.dateOfBirth,
          nationalIdRef: form.nationalIdRef,
          previousSchool: form.previousSchool,
          requestedClassId: form.requestedClassId,
          guardianName: primaryGuardian?.fullName,
          guardianPhone: primaryGuardian?.phone,
          guardianEmail: primaryGuardian?.email,
          bioData: {
            firstName: form.firstName,
            middleName: form.middleName || undefined,
            surname: form.surname,
            preferredName: form.preferredName || undefined,
            gender: form.gender || undefined,
            nationality: form.nationality || undefined,
            residentialAddress: form.residentialAddress || undefined,
            emailType: form.emailType,
            previousCurriculum: form.previousCurriculum || undefined,
            requestedAcademicYear: form.requestedAcademicYear || undefined,
            guardians: guardians.filter((g) => g.fullName.trim().length > 0),
          },
        }),
      });
      setAuthToken(session.token);
      if (studentPhoto) {
        await uploadFileWithProgress(
          {
            category: 'student_photo',
            originalName: studentPhoto.fileName,
            mimeType: studentPhoto.mimeType,
            base64Data: studentPhoto.dataUrl,
          },
          () => {},
        );
      }
      localStorage.removeItem(DRAFT_STORAGE_KEY);
      setPendingSession(session);
      setStep(4);

      // Automatically generate email verification token (honestly discloses SMTP state)
      try {
        const verRes = await apiRequest<{ message: string; sandboxVerificationCode?: string }>(
          '/api/auth/request-email-verification',
          { method: 'POST' },
        );
        setVerifyInfo({ message: verRes.message, sandboxCode: verRes.sandboxVerificationCode });
      } catch {
        // non-blocking
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to submit student application.');
    } finally {
      setLoading(false);
    }
  };

  const confirmEmail = async () => {
    if (!verifyCode.trim() || !pendingSession) return;
    try {
      const res = await apiRequest<{ ok: boolean; user: SessionState['user'] }>('/api/auth/verify-email', {
        method: 'POST',
        body: JSON.stringify({ code: verifyCode.trim() }),
      });
      setPendingSession({ ...pendingSession, user: res.user });
      setVerifyInfo(null);
      setDraftNote('Email address verified. Your application remains pending administrator approval.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Invalid verification code.');
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold" style={{ color: 'var(--brand-text)' }}>
            Student admissions wizard
          </h2>
          <p className="text-xs mt-1" style={{ color: 'var(--brand-text-muted)' }}>
            Applications route directly to your school’s admissions dashboard. Institutional access unlocks only after verification and approval.
          </p>
        </div>
        {step < 4 && (
          <button
            type="button"
            onClick={saveDraftLocally}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border cursor-pointer shrink-0 self-start"
            style={{ borderColor: 'var(--brand-border)', color: 'var(--brand-text)' }}
          >
            <Save className="w-3.5 h-3.5" /> Save & resume later
          </button>
        )}
      </div>

      {/* Step Indicator */}
      <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm font-medium border-b pb-4" style={{ borderColor: 'var(--brand-border)' }}>
        {[
          { s: 1, label: '01. Personal info' },
          { s: 2, label: '02. Academic history' },
          { s: 3, label: '03. Parents & guardians' },
          { s: 4, label: '04. Photo, docs & verify' },
        ].map((item) => (
          <span
            key={item.s}
            style={{
              color: step === item.s ? 'var(--brand-primary)' : 'var(--brand-text-muted)',
              fontWeight: step === item.s ? 700 : 500,
            }}
          >
            {item.label}
          </span>
        ))}
      </div>

      {draftNote && <InlineAlert type="info" message={draftNote} onDismiss={() => setDraftNote(null)} />}

      {/* Step 1: Personal Info & Account Type */}
      {step === 1 && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-[1fr_auto] gap-4 items-end">
            <div>
              <FieldLabel required>Institution code</FieldLabel>
              <input
                required
                className={inputClass}
                style={inputStyle}
                value={form.institutionCode}
                onChange={(e) => setForm({ ...form, institutionCode: e.target.value.toUpperCase() })}
                placeholder="e.g. IVENTURE"
              />
            </div>
            <button
              type="button"
              onClick={() => void lookupInstitution()}
              className="px-5 py-3.5 rounded-xl text-sm font-semibold border cursor-pointer"
              style={{ borderColor: 'var(--brand-border)', color: 'var(--brand-primary)' }}
            >
              Verify institution
            </button>
          </div>
          {lookedUpSchool && (
            <div className="text-xs px-4 py-3 rounded-xl" style={{ backgroundColor: 'var(--brand-primary-soft)', color: 'var(--brand-primary-deep)' }}>
              Verified institution: <strong>{lookedUpSchool.name}</strong>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            <div>
              <FieldLabel required>Email category</FieldLabel>
              <select
                className={inputClass}
                style={inputStyle}
                value={form.emailType}
                onChange={(e) => setForm({ ...form, emailType: e.target.value as StudentEmailType })}
              >
                <option value="personal">Personal email address</option>
                <option value="school">School email address</option>
                <option value="guardian">Guardian-authorized email address</option>
              </select>
            </div>
            <div>
              <FieldLabel required>Email address</FieldLabel>
              <input
                required
                type="email"
                className={inputClass}
                style={inputStyle}
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </div>
            <div>
              <FieldLabel required>Password (min 8 chars)</FieldLabel>
              <input
                required
                minLength={8}
                type="password"
                className={inputClass}
                style={inputStyle}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            <div>
              <FieldLabel required>First name</FieldLabel>
              <input className={inputClass} style={inputStyle} value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} />
            </div>
            <div>
              <FieldLabel>Middle name</FieldLabel>
              <input className={inputClass} style={inputStyle} value={form.middleName} onChange={(e) => setForm({ ...form, middleName: e.target.value })} />
            </div>
            <div>
              <FieldLabel required>Surname</FieldLabel>
              <input className={inputClass} style={inputStyle} value={form.surname} onChange={(e) => setForm({ ...form, surname: e.target.value })} />
            </div>
            <div>
              <FieldLabel>Preferred name</FieldLabel>
              <input className={inputClass} style={inputStyle} value={form.preferredName} onChange={(e) => setForm({ ...form, preferredName: e.target.value })} />
            </div>
            <div>
              <FieldLabel required>Date of birth</FieldLabel>
              <input type="date" className={inputClass} style={inputStyle} value={form.dateOfBirth} onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })} />
            </div>
            <div>
              <FieldLabel>Gender (optional)</FieldLabel>
              <input className={inputClass} style={inputStyle} value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })} />
            </div>
            <div>
              <FieldLabel>Nationality</FieldLabel>
              <input className={inputClass} style={inputStyle} value={form.nationality} onChange={(e) => setForm({ ...form, nationality: e.target.value })} />
            </div>
            <div>
              <FieldLabel>Contact phone</FieldLabel>
              <input className={inputClass} style={inputStyle} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
            <div>
              <FieldLabel>National ID / alternative ref</FieldLabel>
              <input
                className={inputClass}
                style={inputStyle}
                placeholder="Restricted to verification officers"
                value={form.nationalIdRef}
                onChange={(e) => setForm({ ...form, nationalIdRef: e.target.value })}
              />
            </div>
            <div className="md:col-span-2 lg:col-span-3">
              <FieldLabel>Residential address</FieldLabel>
              <input className={inputClass} style={inputStyle} value={form.residentialAddress} onChange={(e) => setForm({ ...form, residentialAddress: e.target.value })} />
            </div>
          </div>

          <div className="flex justify-end pt-4 border-t" style={{ borderColor: 'var(--brand-border)' }}>
            <button
              type="button"
              onClick={() => {
                if (!form.institutionCode || !form.firstName.trim() || !form.surname.trim() || !form.email.trim() || password.length < 8) {
                  onError('Complete institution code, first name, surname, email, and an 8+ character password.');
                  return;
                }
                onError(null);
                setStep(2);
              }}
              className="inline-flex items-center gap-2 px-7 py-3.5 rounded-xl text-sm font-semibold text-white cursor-pointer"
              style={{ backgroundColor: 'var(--brand-primary)' }}
            >
              Continue to academic info <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Step 2: Academic Information */}
      {step === 2 && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <FieldLabel>Previous school</FieldLabel>
              <input className={inputClass} style={inputStyle} value={form.previousSchool} onChange={(e) => setForm({ ...form, previousSchool: e.target.value })} />
            </div>
            <div>
              <FieldLabel>Previous curriculum</FieldLabel>
              <input
                className={inputClass}
                style={inputStyle}
                placeholder="e.g. National, Cambridge, A.C.E."
                value={form.previousCurriculum}
                onChange={(e) => setForm({ ...form, previousCurriculum: e.target.value })}
              />
            </div>
            <div>
              <FieldLabel>Requested class</FieldLabel>
              <select
                className={inputClass}
                style={inputStyle}
                value={form.requestedClassId}
                onChange={(e) => setForm({ ...form, requestedClassId: e.target.value })}
              >
                <option value="">Select class (optional)</option>
                {lookedUpSchool?.classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                    {c.stream ? ` (${c.stream})` : ''}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <FieldLabel>Requested academic year</FieldLabel>
              <input className={inputClass} style={inputStyle} value={form.requestedAcademicYear} onChange={(e) => setForm({ ...form, requestedAcademicYear: e.target.value })} />
            </div>
          </div>

          <div className="flex items-center justify-between gap-4 pt-4 border-t" style={{ borderColor: 'var(--brand-border)' }}>
            <button
              type="button"
              onClick={() => setStep(1)}
              className="inline-flex items-center gap-1.5 px-5 py-3 rounded-xl text-sm font-semibold border cursor-pointer"
              style={{ borderColor: 'var(--brand-border)', color: 'var(--brand-text)' }}
            >
              <ArrowLeft className="w-4 h-4" /> Back
            </button>
            <button
              type="button"
              onClick={() => setStep(3)}
              className="inline-flex items-center gap-2 px-7 py-3.5 rounded-xl text-sm font-semibold text-white cursor-pointer"
              style={{ backgroundColor: 'var(--brand-primary)' }}
            >
              Continue to guardians <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Step 3: Multiple Configurable Parents & Guardians + Formal Photo */}
      {step === 3 && (
        <form onSubmit={handleSubmitApplication} className="space-y-6">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold">Parents & guardians (optional & flexible)</h3>
                <p className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>
                  Add as many guardians as apply to your family arrangement. Students are never forced to supply unavailable parent details.
                </p>
              </div>
              <button
                type="button"
                onClick={addGuardian}
                className="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg text-xs font-semibold border cursor-pointer"
                style={{ borderColor: 'var(--brand-border)', color: 'var(--brand-primary)' }}
              >
                <Plus className="w-3.5 h-3.5" /> Add parent / guardian
              </button>
            </div>
            {guardians.map((g, idx) => (
              <div
                key={g.id}
                className="p-4 rounded-xl space-y-3"
                style={{ backgroundColor: 'var(--brand-surface-alt)', border: '1px solid var(--brand-border)' }}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold">Guardian {idx + 1}</span>
                  <button
                    type="button"
                    onClick={() => setGuardians((prev) => prev.filter((x) => x.id !== g.id))}
                    className="text-red-700 cursor-pointer"
                    aria-label="Remove guardian"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  <input className={inputClass} style={inputStyle} placeholder="Full name" value={g.fullName} onChange={(e) => setGuardians((prev) => prev.map((x) => (x.id === g.id ? { ...x, fullName: e.target.value } : x)))} />
                  <input className={inputClass} style={inputStyle} placeholder="Relationship" value={g.relationship} onChange={(e) => setGuardians((prev) => prev.map((x) => (x.id === g.id ? { ...x, relationship: e.target.value } : x)))} />
                  <input className={inputClass} style={inputStyle} placeholder="Telephone" value={g.phone || ''} onChange={(e) => setGuardians((prev) => prev.map((x) => (x.id === g.id ? { ...x, phone: e.target.value } : x)))} />
                  <input type="email" className={inputClass} style={inputStyle} placeholder="Email address" value={g.email || ''} onChange={(e) => setGuardians((prev) => prev.map((x) => (x.id === g.id ? { ...x, email: e.target.value } : x)))} />
                  <input className={inputClass} style={inputStyle} placeholder="Emergency contact" value={g.emergencyContact || ''} onChange={(e) => setGuardians((prev) => prev.map((x) => (x.id === g.id ? { ...x, emergencyContact: e.target.value } : x)))} />
                  <input className={inputClass} style={inputStyle} placeholder="Occupation (optional)" value={g.occupation || ''} onChange={(e) => setGuardians((prev) => prev.map((x) => (x.id === g.id ? { ...x, occupation: e.target.value } : x)))} />
                </div>
                <div className="flex flex-wrap gap-4 text-xs">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" checked={g.isPrimary} onChange={(e) => setGuardians((prev) => prev.map((x) => (x.id === g.id ? { ...x, isPrimary: e.target.checked } : x)))} className="accent-[var(--brand-primary)]" />
                    Primary guardian
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" checked={g.authorizedPickup} onChange={(e) => setGuardians((prev) => prev.map((x) => (x.id === g.id ? { ...x, authorizedPickup: e.target.checked } : x)))} className="accent-[var(--brand-primary)]" />
                    Authorized pickup
                  </label>
                </div>
              </div>
            ))}
          </div>

          <div className="pt-4 border-t space-y-3" style={{ borderColor: 'var(--brand-border)' }}>
            <h3 className="text-base font-bold">Formal profile photograph (optional now)</h3>
            <PhotoCropper onPhotoReady={setStudentPhoto} />
          </div>

          <div className="flex items-center justify-between gap-4 pt-4 border-t" style={{ borderColor: 'var(--brand-border)' }}>
            <button
              type="button"
              onClick={() => setStep(2)}
              className="inline-flex items-center gap-1.5 px-5 py-3 rounded-xl text-sm font-semibold border cursor-pointer"
              style={{ borderColor: 'var(--brand-border)', color: 'var(--brand-text)' }}
            >
              <ArrowLeft className="w-4 h-4" /> Back
            </button>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-2 px-7 py-3.5 rounded-xl text-sm font-semibold text-white cursor-pointer disabled:opacity-60"
              style={{ backgroundColor: 'var(--brand-primary)' }}
            >
              {loading ? 'Submitting application…' : 'Submit & upload documents'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </form>
      )}

      {/* Step 4: Document Management & Email Verification */}
      {step === 4 && pendingSession && (
        <div className="space-y-6">
          <InlineAlert
            type="success"
            message="Application submitted to the administrator’s admissions dashboard. Institutional access unlocks after identity and enrolment approval."
          />

          {verifyInfo && (
            <div className="p-4 rounded-2xl space-y-3 text-xs" style={{ backgroundColor: 'var(--brand-primary-soft)', border: '1px solid var(--brand-border)' }}>
              <div className="font-bold">Email verification</div>
              <p>{verifyInfo.message}</p>
              {verifyInfo.sandboxCode && (
                <p className="font-mono break-all">
                  <strong>iVenture sandbox code:</strong> {verifyInfo.sandboxCode}
                </p>
              )}
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  className={inputClass}
                  style={inputStyle}
                  placeholder="Enter verification code…"
                  value={verifyCode}
                  onChange={(e) => setVerifyCode(e.target.value)}
                />
                <button
                  type="button"
                  onClick={() => void confirmEmail()}
                  className="px-5 py-2.5 rounded-xl font-semibold text-white cursor-pointer shrink-0"
                  style={{ backgroundColor: 'var(--brand-primary)' }}
                >
                  Verify email
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <FileDropzone
              category="academic_document"
              label="Previous academic reports & certificates"
              uploadedFiles={academicDocs}
              onFilesChange={setAcademicDocs}
            />
            <FileDropzone
              category="identity_document"
              label="Private identification document (verification officers only)"
              helperText="Stored privately; restricted strictly to authorized verification officers."
              uploadedFiles={identityDocs}
              onFilesChange={setIdentityDocs}
            />
          </div>

          <div className="flex justify-end pt-4 border-t" style={{ borderColor: 'var(--brand-border)' }}>
            <button
              type="button"
              onClick={() => onAuthenticated(pendingSession)}
              className="inline-flex items-center gap-2 px-8 py-3.5 rounded-xl text-sm font-semibold text-white cursor-pointer"
              style={{ backgroundColor: 'var(--brand-primary)' }}
            >
              <CheckCircle2 className="w-4 h-4" />
              Go to pending verification status
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
