import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, Save, ShieldCheck } from 'lucide-react';
import { FieldLabel, InlineAlert } from '../UiPrimitives';
import { apiRequest, setAuthToken } from '../../lib/api';
import type { SessionState } from '../../types';

const DRAFT_KEY = 'edupace_guardian_registration_draft_v1';

interface GuardianDraft {
  institutionCode: string;
  emailType: 'personal' | 'work';
  email: string;
  fullName: string;
  preferredName: string;
  relationship: string;
  phone: string;
  residentialAddress: string;
  emergencyContact: string;
  occupation: string;
  inApp: boolean;
  academicAlerts: boolean;
  attendanceAlerts: boolean;
  feeReminders: boolean;
  preferredChannel: 'in_app' | 'phone' | 'email';
  invitationCode: string;
  studentReference: string;
  linkNotes: string;
}

const DEFAULT_DRAFT: GuardianDraft = {
  institutionCode: 'IVENTURE',
  emailType: 'personal',
  email: '',
  fullName: '',
  preferredName: '',
  relationship: 'Mother',
  phone: '',
  residentialAddress: '',
  emergencyContact: '',
  occupation: '',
  inApp: true,
  academicAlerts: true,
  attendanceAlerts: true,
  feeReminders: true,
  preferredChannel: 'in_app',
  invitationCode: '',
  studentReference: '',
  linkNotes: '',
};

const inputCls =
  'w-full px-4 py-3.5 text-sm sm:text-[15px] rounded-xl border transition-colors bg-white text-slate-900 placeholder:text-slate-400';

const inputSt: React.CSSProperties = {
  borderColor: 'var(--brand-border)',
  backgroundColor: 'var(--brand-surface)',
  color: 'var(--brand-text)',
};

const STEPS = [
  { id: 0, label: 'Account & School' },
  { id: 1, label: 'Guardian Details' },
  { id: 2, label: 'Preferences & Child Link' },
];

interface GuardianRegistrationWizardProps {
  onAuthenticated: (session: SessionState) => void;
  onError: (msg: string | null) => void;
  onSwitchToLogin: () => void;
}

export const GuardianRegistrationWizard: React.FC<GuardianRegistrationWizardProps> = ({
  onAuthenticated,
  onError,
  onSwitchToLogin,
}) => {
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<GuardianDraft>(() => {
    try {
      const saved = localStorage.getItem(DRAFT_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<GuardianDraft>;
        return { ...DEFAULT_DRAFT, ...parsed };
      }
    } catch {
      // Ignore invalid localStorage payload
    }
    return DEFAULT_DRAFT;
  });
  // Password is kept ONLY in component memory — never saved to localStorage
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [draftSavedMsg, setDraftSavedMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!draftSavedMsg) return;
    const timer = window.setTimeout(() => setDraftSavedMsg(null), 3500);
    return () => window.clearTimeout(timer);
  }, [draftSavedMsg]);

  const update = <K extends keyof GuardianDraft>(key: K, value: GuardianDraft[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const saveDraft = () => {
    try {
      // NEVER serialize password into browser storage
      localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
      setDraftSavedMsg('Draft saved on this device. Your password was not stored.');
    } catch {
      setDraftSavedMsg('Unable to save draft locally.');
    }
  };

  const clearDraft = () => {
    try {
      localStorage.removeItem(DRAFT_KEY);
    } catch {
      // Ignore
    }
    setDraft(DEFAULT_DRAFT);
    setPassword('');
    setConfirmPassword('');
    setStep(0);
    setDraftSavedMsg('Draft cleared.');
  };

  const handleNext = () => {
    onError(null);
    if (step === 0) {
      if (!draft.institutionCode.trim()) {
        onError('Enter the institution code provided by your school.');
        return;
      }
      if (!draft.email.trim() || !draft.email.includes('@')) {
        onError('Provide a valid personal or work email address.');
        return;
      }
      if (password.length < 8) {
        onError('Password must be at least 8 characters.');
        return;
      }
      if (password !== confirmPassword) {
        onError('Passwords do not match.');
        return;
      }
    }
    if (step === 1) {
      if (!draft.fullName.trim()) {
        onError('Enter your full legal name.');
        return;
      }
      if (!draft.phone.trim()) {
        onError('Enter a primary contact telephone number.');
        return;
      }
    }
    setStep((s) => Math.min(2, s + 1));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    onError(null);
    if (!draft.institutionCode.trim() || !draft.email.trim() || !draft.fullName.trim()) {
      onError('Complete required account and guardian details before submitting.');
      return;
    }
    if (password.length < 8 || password !== confirmPassword) {
      onError('Ensure your password is at least 8 characters and matches confirmation.');
      setStep(0);
      return;
    }

    setSubmitting(true);
    try {
      const session = await apiRequest<SessionState>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          institutionCode: draft.institutionCode.trim().toUpperCase(),
          role: 'guardian',
          fullName: draft.fullName.trim(),
          email: draft.email.trim().toLowerCase(),
          phone: draft.phone.trim(),
          password,
          guardianBio: {
            preferredName: draft.preferredName.trim() || undefined,
            relationship: draft.relationship.trim() || 'Parent / Guardian',
            residentialAddress: draft.residentialAddress.trim() || undefined,
            emergencyContact: draft.emergencyContact.trim() || undefined,
            occupation: draft.occupation.trim() || undefined,
            emailType: draft.emailType,
            communicationPrefs: {
              inApp: draft.inApp,
              academicAlerts: draft.academicAlerts,
              attendanceAlerts: draft.attendanceAlerts,
              feeReminders: draft.feeReminders,
              preferredChannel: draft.preferredChannel,
            },
          },
        }),
      });

      setAuthToken(session.token);

      // Optional child link request stays strictly Pending for registrar verification
      if (draft.invitationCode.trim() || draft.studentReference.trim()) {
        try {
          await apiRequest('/api/guardian/link-requests', {
            method: 'POST',
            body: JSON.stringify({
              invitationCode: draft.invitationCode.trim() || undefined,
              studentReference: draft.studentReference.trim(),
              relationship: draft.relationship.trim() || 'Parent / Guardian',
              notes: draft.linkNotes.trim() || undefined,
            }),
          });
        } catch {
          // Pending accounts may submit link requests once activated by registrar
        }
      }

      try {
        localStorage.removeItem(DRAFT_KEY);
      } catch {
        // Ignore
      }
      onAuthenticated(session);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to submit guardian registration.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-[34px]">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div className="space-y-1.5">
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight" style={{ color: 'var(--brand-text)' }}>
            Guardian registration
          </h2>
          <p className="text-sm leading-relaxed max-w-2xl" style={{ color: 'var(--brand-text-muted)' }}>
            Your account enters registrar verification before accessing any child’s records.
            Entering a student name or reference number never grants access automatically.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={saveDraft}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border text-xs font-semibold cursor-pointer min-h-[40px]"
            style={{ borderColor: 'var(--brand-border)', color: 'var(--brand-primary)' }}
          >
            <Save className="w-4 h-4" />
            Save draft
          </button>
          <button
            type="button"
            onClick={clearDraft}
            className="px-3 py-2.5 text-xs font-semibold underline cursor-pointer min-h-[40px]"
            style={{ color: 'var(--brand-text-muted)' }}
          >
            Reset
          </button>
        </div>
      </div>

      {draftSavedMsg && <InlineAlert type="info" message={draftSavedMsg} onDismiss={() => setDraftSavedMsg(null)} />}

      {/* Step Indicator */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3" role="list" aria-label="Registration steps">
        {STEPS.map((s) => {
          const active = s.id === step;
          const done = s.id < step;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => s.id <= step && setStep(s.id)}
              className="flex items-center gap-3 px-4 py-3 rounded-xl border text-left transition-colors cursor-pointer min-h-[44px]"
              style={{
                backgroundColor: active
                  ? 'var(--brand-primary-soft)'
                  : done
                    ? 'var(--brand-surface)'
                    : 'var(--brand-surface-alt)',
                borderColor: active ? 'var(--brand-primary)' : 'var(--brand-border)',
              }}
            >
              <span
                className="w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: active || done ? 'var(--brand-primary)' : 'var(--brand-border)',
                  color: active || done ? '#FFFFFF' : 'var(--brand-text)',
                }}
              >
                {done ? <CheckCircle2 className="w-4 h-4" /> : s.id + 1}
              </span>
              <span className="text-xs sm:text-sm font-semibold break-words" style={{ color: 'var(--brand-text)' }}>
                {s.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* Step 1: Account & School */}
      {step === 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-[21px]">
          <div>
            <FieldLabel htmlFor="grd-inst" required>
              Institution code
            </FieldLabel>
            <input
              id="grd-inst"
              required
              className={inputCls}
              style={inputSt}
              value={draft.institutionCode}
              onChange={(e) => update('institutionCode', e.target.value.toUpperCase())}
              placeholder="e.g. IVENTURE"
            />
          </div>
          <div>
            <FieldLabel htmlFor="grd-email-type">Email type</FieldLabel>
            <select
              id="grd-email-type"
              className={inputCls}
              style={inputSt}
              value={draft.emailType}
              onChange={(e) => update('emailType', e.target.value === 'work' ? 'work' : 'personal')}
            >
              <option value="personal">Personal email address</option>
              <option value="work">Work / institutional email</option>
            </select>
          </div>
          <div className="md:col-span-2">
            <FieldLabel htmlFor="grd-email" required>
              Email address
            </FieldLabel>
            <input
              id="grd-email"
              required
              type="email"
              className={inputCls}
              style={inputSt}
              value={draft.email}
              onChange={(e) => update('email', e.target.value)}
              placeholder="parent.guardian@example.com"
            />
          </div>
          <div>
            <FieldLabel htmlFor="grd-pw" required>
              Password (min 8 characters)
            </FieldLabel>
            <input
              id="grd-pw"
              required
              minLength={8}
              type="password"
              autoComplete="new-password"
              className={inputCls}
              style={inputSt}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Create a strong password"
            />
          </div>
          <div>
            <FieldLabel htmlFor="grd-pw2" required>
              Confirm password
            </FieldLabel>
            <input
              id="grd-pw2"
              required
              minLength={8}
              type="password"
              autoComplete="new-password"
              className={inputCls}
              style={inputSt}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Repeat password"
            />
          </div>
        </div>
      )}

      {/* Step 2: Guardian Details */}
      {step === 1 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-[21px]">
          <div>
            <FieldLabel htmlFor="grd-name" required>
              Full legal name
            </FieldLabel>
            <input
              id="grd-name"
              required
              className={inputCls}
              style={inputSt}
              value={draft.fullName}
              onChange={(e) => update('fullName', e.target.value)}
              placeholder="As shown on official ID"
            />
          </div>
          <div>
            <FieldLabel htmlFor="grd-pref">Preferred name</FieldLabel>
            <input
              id="grd-pref"
              className={inputCls}
              style={inputSt}
              value={draft.preferredName}
              onChange={(e) => update('preferredName', e.target.value)}
              placeholder="Optional"
            />
          </div>
          <div>
            <FieldLabel htmlFor="grd-rel" required>
              Relationship to learner(s)
            </FieldLabel>
            <select
              id="grd-rel"
              className={inputCls}
              style={inputSt}
              value={draft.relationship}
              onChange={(e) => update('relationship', e.target.value)}
            >
              <option>Mother</option>
              <option>Father</option>
              <option>Legal Guardian</option>
              <option>Grandparent</option>
              <option>Sponsor / Caregiver</option>
              <option>Other Family Member</option>
            </select>
          </div>
          <div>
            <FieldLabel htmlFor="grd-phone" required>
              Telephone number
            </FieldLabel>
            <input
              id="grd-phone"
              required
              className={inputCls}
              style={inputSt}
              value={draft.phone}
              onChange={(e) => update('phone', e.target.value)}
              placeholder="+256 700 000 000"
            />
          </div>
          <div>
            <FieldLabel htmlFor="grd-emerg">Emergency contact name &amp; phone</FieldLabel>
            <input
              id="grd-emerg"
              className={inputCls}
              style={inputSt}
              value={draft.emergencyContact}
              onChange={(e) => update('emergencyContact', e.target.value)}
              placeholder="Optional alternate contact"
            />
          </div>
          <div>
            <FieldLabel htmlFor="grd-occ">Occupation (optional)</FieldLabel>
            <input
              id="grd-occ"
              className={inputCls}
              style={inputSt}
              value={draft.occupation}
              onChange={(e) => update('occupation', e.target.value)}
              placeholder="Optional"
            />
          </div>
          <div className="md:col-span-2">
            <FieldLabel htmlFor="grd-addr">Residential address (optional)</FieldLabel>
            <input
              id="grd-addr"
              className={inputCls}
              style={inputSt}
              value={draft.residentialAddress}
              onChange={(e) => update('residentialAddress', e.target.value)}
              placeholder="Street, area, city"
            />
          </div>
        </div>
      )}

      {/* Step 3: Communication Preferences & Verified Child Link Request */}
      {step === 2 && (
        <div className="space-y-[21px]">
          <div
            className="p-5 sm:p-[21px] rounded-2xl border space-y-4"
            style={{ backgroundColor: 'var(--brand-surface-alt)', borderColor: 'var(--brand-border)' }}
          >
            <h3 className="text-sm sm:text-base font-bold" style={{ color: 'var(--brand-text)' }}>
              Communication preferences
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.academicAlerts}
                  onChange={(e) => update('academicAlerts', e.target.checked)}
                />
                <span>Academic reports &amp; supervisor feedback</span>
              </label>
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.attendanceAlerts}
                  onChange={(e) => update('attendanceAlerts', e.target.checked)}
                />
                <span>Attendance &amp; absence notifications</span>
              </label>
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.feeReminders}
                  onChange={(e) => update('feeReminders', e.target.checked)}
                />
                <span>Fee invoice &amp; receipt updates</span>
              </label>
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.inApp}
                  onChange={(e) => update('inApp', e.target.checked)}
                />
                <span>School inbox announcements</span>
              </label>
            </div>
            <div className="max-w-xs">
              <FieldLabel htmlFor="grd-chan">Preferred contact channel</FieldLabel>
              <select
                id="grd-chan"
                className={inputCls}
                style={inputSt}
                value={draft.preferredChannel}
                onChange={(e) =>
                  update('preferredChannel', e.target.value as 'in_app' | 'phone' | 'email')
                }
              >
                <option value="in_app">In-app School Inbox</option>
                <option value="email">Email (when configured)</option>
                <option value="phone">Telephone call</option>
              </select>
            </div>
          </div>

          <div
            className="p-5 sm:p-[21px] rounded-2xl border space-y-4"
            style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-primary-border)' }}
          >
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-5 h-5 shrink-0 mt-0.5" style={{ color: 'var(--brand-primary)' }} />
              <div>
                <h3 className="text-sm sm:text-base font-bold" style={{ color: 'var(--brand-text)' }}>
                  Optional child link request
                </h3>
                <p className="text-xs sm:text-sm mt-0.5" style={{ color: 'var(--brand-text-muted)' }}>
                  If you already received an invitation code or student admission reference, enter it
                  below. A school registrar must independently approve every link before child data
                  appears.
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-[21px]">
              <div>
                <FieldLabel htmlFor="grd-invite">School-issued invitation code</FieldLabel>
                <input
                  id="grd-invite"
                  className={inputCls}
                  style={inputSt}
                  value={draft.invitationCode}
                  onChange={(e) => update('invitationCode', e.target.value)}
                  placeholder="Optional"
                />
              </div>
              <div>
                <FieldLabel htmlFor="grd-ref">Student admission reference</FieldLabel>
                <input
                  id="grd-ref"
                  className={inputCls}
                  style={inputSt}
                  value={draft.studentReference}
                  onChange={(e) => update('studentReference', e.target.value)}
                  placeholder="Optional"
                />
              </div>
              <div className="md:col-span-2">
                <FieldLabel htmlFor="grd-notes">Verification notes for registrar</FieldLabel>
                <textarea
                  id="grd-notes"
                  rows={2}
                  className={inputCls}
                  style={inputSt}
                  value={draft.linkNotes}
                  onChange={(e) => update('linkNotes', e.target.value)}
                  placeholder="Optional context (e.g. child’s class or enrollment term)"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Footer Navigation */}
      <div
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-6 border-t"
        style={{ borderColor: 'var(--brand-border)' }}
      >
        <div className="flex items-center gap-4">
          {step > 0 ? (
            <button
              type="button"
              onClick={() => setStep((s) => Math.max(0, s - 1))}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border text-sm font-semibold cursor-pointer min-h-[44px]"
              style={{ borderColor: 'var(--brand-border)', color: 'var(--brand-text)' }}
            >
              <ArrowLeft className="w-4 h-4" />
              Back
            </button>
          ) : (
            <button
              type="button"
              onClick={onSwitchToLogin}
              className="text-sm font-semibold underline cursor-pointer"
              style={{ color: 'var(--brand-primary)' }}
            >
              Already registered? Sign in
            </button>
          )}
        </div>

        {step < 2 ? (
          <button
            type="button"
            onClick={handleNext}
            className="inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-xl text-sm font-semibold text-white cursor-pointer min-h-[44px]"
            style={{ backgroundColor: 'var(--brand-primary)' }}
          >
            Continue
            <ArrowRight className="w-4 h-4" />
          </button>
        ) : (
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-xl text-sm font-semibold text-white cursor-pointer disabled:opacity-60 min-h-[44px]"
            style={{ backgroundColor: 'var(--brand-primary)' }}
          >
            {submitting ? 'Submitting application…' : 'Submit for registrar verification'}
            <ArrowRight className="w-4 h-4" />
          </button>
        )}
      </div>
    </form>
  );
};
