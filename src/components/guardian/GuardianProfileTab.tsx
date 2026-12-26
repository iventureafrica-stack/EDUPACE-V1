import React, { useState } from 'react';
import { CheckCircle2, MailCheck, Save, ShieldCheck } from 'lucide-react';
import { FieldLabel, InlineAlert, SectionHeader, inputClassName, inputStyle } from '../UiPrimitives';
import { apiRequest } from '../../lib/api';
import type { UserProfile } from '../../types';

interface GuardianProfileTabProps {
  user: UserProfile;
  onUserUpdated: (user: UserProfile) => void;
  onNavigate: (tab: string) => void;
}

export const GuardianProfileTab: React.FC<GuardianProfileTabProps> = ({
  user,
  onUserUpdated,
  onNavigate,
}) => {
  const [form, setForm] = useState({
    fullName: user.fullName || '',
    phone: user.phone || '',
    preferredName: user.guardianBio?.preferredName || '',
    relationship: user.guardianBio?.relationship || 'Parent / Guardian',
    residentialAddress: user.guardianBio?.residentialAddress || '',
    emergencyContact: user.guardianBio?.emergencyContact || '',
    occupation: user.guardianBio?.occupation || '',
    emailType: (user.guardianBio?.emailType === 'work' ? 'work' : 'personal') as 'personal' | 'work',
    inApp: user.guardianBio?.communicationPrefs?.inApp !== false,
    academicAlerts: user.guardianBio?.communicationPrefs?.academicAlerts !== false,
    attendanceAlerts: user.guardianBio?.communicationPrefs?.attendanceAlerts !== false,
    feeReminders: user.guardianBio?.communicationPrefs?.feeReminders !== false,
    preferredChannel: (user.guardianBio?.communicationPrefs?.preferredChannel || 'in_app') as
      | 'in_app'
      | 'phone'
      | 'email',
  });
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);
  const [verifyCode, setVerifyCode] = useState('');
  const [sandboxVerifyHint, setSandboxVerifyHint] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const res = await apiRequest<{ user: UserProfile }>('/api/guardian/profile', {
        method: 'PUT',
        body: JSON.stringify({
          fullName: form.fullName.trim(),
          phone: form.phone.trim(),
          guardianBio: {
            preferredName: form.preferredName.trim() || undefined,
            relationship: form.relationship.trim(),
            residentialAddress: form.residentialAddress.trim() || undefined,
            emergencyContact: form.emergencyContact.trim() || undefined,
            occupation: form.occupation.trim() || undefined,
            emailType: form.emailType,
            communicationPrefs: {
              inApp: form.inApp,
              academicAlerts: form.academicAlerts,
              attendanceAlerts: form.attendanceAlerts,
              feeReminders: form.feeReminders,
              preferredChannel: form.preferredChannel,
            },
          },
        }),
      });
      onUserUpdated(res.user);
      setFeedback({ type: 'success', text: 'Your contact details and communication preferences were saved.' });
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Unable to save profile.' });
    } finally {
      setSaving(false);
    }
  };

  const requestEmailVerification = async () => {
    setFeedback(null);
    try {
      const res = await apiRequest<{ message: string; sandboxVerificationCode?: string }>(
        '/api/auth/request-email-verification',
        { method: 'POST' },
      );
      setSandboxVerifyHint(res.sandboxVerificationCode || null);
      setFeedback({ type: 'info', text: res.message });
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Unable to start verification.' });
    }
  };

  const submitVerificationCode = async () => {
    if (!verifyCode.trim()) return;
    try {
      const res = await apiRequest<{ ok: boolean; user: UserProfile }>('/api/auth/verify-email', {
        method: 'POST',
        body: JSON.stringify({ code: verifyCode.trim() }),
      });
      onUserUpdated(res.user);
      setVerifyCode('');
      setSandboxVerifyHint(null);
      setFeedback({ type: 'success', text: 'Email address verified successfully.' });
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Invalid verification code.' });
    }
  };

  return (
    <div className="space-y-[34px]">
      <SectionHeader
        title="My Profile"
        subtitle="Manage your contact details, communication preferences, and email verification."
      />

      {feedback && (
        <InlineAlert type={feedback.type} message={feedback.text} onDismiss={() => setFeedback(null)} />
      )}

      <div className="grid grid-cols-1 xl:grid-cols-[1.618fr_1fr] gap-[34px] items-start">
        <form
          onSubmit={handleSave}
          className="p-5 sm:p-[34px] rounded-2xl border space-y-[21px]"
          style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-border)' }}
        >
          <h3 className="text-base font-bold" style={{ color: 'var(--brand-text)' }}>
            Contact &amp; family details
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-[21px]">
            <div>
              <FieldLabel htmlFor="pf-name" required>Full legal name</FieldLabel>
              <input id="pf-name" required className={inputClassName} style={inputStyle} value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
            </div>
            <div>
              <FieldLabel htmlFor="pf-pref">Preferred name</FieldLabel>
              <input id="pf-pref" className={inputClassName} style={inputStyle} value={form.preferredName} onChange={(e) => setForm({ ...form, preferredName: e.target.value })} />
            </div>
            <div>
              <FieldLabel htmlFor="pf-phone">Telephone</FieldLabel>
              <input id="pf-phone" className={inputClassName} style={inputStyle} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
            <div>
              <FieldLabel htmlFor="pf-rel">Relationship</FieldLabel>
              <input id="pf-rel" className={inputClassName} style={inputStyle} value={form.relationship} onChange={(e) => setForm({ ...form, relationship: e.target.value })} />
            </div>
            <div>
              <FieldLabel htmlFor="pf-emerg">Emergency contact</FieldLabel>
              <input id="pf-emerg" className={inputClassName} style={inputStyle} value={form.emergencyContact} onChange={(e) => setForm({ ...form, emergencyContact: e.target.value })} />
            </div>
            <div>
              <FieldLabel htmlFor="pf-occ">Occupation (optional)</FieldLabel>
              <input id="pf-occ" className={inputClassName} style={inputStyle} value={form.occupation} onChange={(e) => setForm({ ...form, occupation: e.target.value })} />
            </div>
            <div className="md:col-span-2">
              <FieldLabel htmlFor="pf-addr">Residential address</FieldLabel>
              <input id="pf-addr" className={inputClassName} style={inputStyle} value={form.residentialAddress} onChange={(e) => setForm({ ...form, residentialAddress: e.target.value })} />
            </div>
          </div>

          <div className="pt-4 border-t space-y-3" style={{ borderColor: 'var(--brand-border)' }}>
            <h4 className="text-sm font-bold" style={{ color: 'var(--brand-text)' }}>
              Communication preferences
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-sm">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={form.academicAlerts} onChange={(e) => setForm({ ...form, academicAlerts: e.target.checked })} />
                <span>Academic reports &amp; feedback</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={form.attendanceAlerts} onChange={(e) => setForm({ ...form, attendanceAlerts: e.target.checked })} />
                <span>Attendance alerts</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={form.feeReminders} onChange={(e) => setForm({ ...form, feeReminders: e.target.checked })} />
                <span>Fee reminders &amp; receipts</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={form.inApp} onChange={(e) => setForm({ ...form, inApp: e.target.checked })} />
                <span>School Inbox notices</span>
              </label>
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-semibold text-white cursor-pointer disabled:opacity-60 min-h-[44px]"
            style={{ backgroundColor: 'var(--brand-primary)' }}
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving…' : 'Save profile changes'}
          </button>
        </form>

        {/* Supporting Security Column (Read-only Role, Verification, Password Help) */}
        <div className="space-y-[21px]">
          <div
            className="p-5 sm:p-[21px] rounded-2xl border space-y-3"
            style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-border)' }}
          >
            <h3 className="text-sm font-bold flex items-center gap-2" style={{ color: 'var(--brand-text)' }}>
              <ShieldCheck className="w-4 h-4" style={{ color: 'var(--brand-primary)' }} />
              Account verification
            </h3>
            <div className="text-xs space-y-1.5" style={{ color: 'var(--brand-text-muted)' }}>
              <div><strong>Email:</strong> {user.email}</div>
              <div><strong>Portal:</strong> Verified Guardian Account (read-only)</div>
              <div><strong>Status:</strong> {user.status}</div>
            </div>
            {user.emailVerified ? (
              <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: '#166534' }}>
                <CheckCircle2 className="w-4 h-4" />
                Email address verified
              </div>
            ) : (
              <div className="space-y-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => void requestEmailVerification()}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border text-xs font-semibold cursor-pointer min-h-[40px]"
                  style={{ borderColor: 'var(--brand-primary-border)', color: 'var(--brand-primary)' }}
                >
                  <MailCheck className="w-4 h-4" />
                  Request verification code
                </button>
                {sandboxVerifyHint && (
                  <div className="text-[11px] font-mono break-all p-2.5 rounded-lg" style={{ backgroundColor: 'var(--brand-surface-alt)' }}>
                    iVenture sandbox code: {sandboxVerifyHint}
                  </div>
                )}
                <div className="flex gap-2">
                  <input
                    className={inputClassName}
                    style={inputStyle}
                    placeholder="Enter verification code"
                    value={verifyCode}
                    onChange={(e) => setVerifyCode(e.target.value)}
                  />
                  <button
                    type="button"
                    onClick={() => void submitVerificationCode()}
                    className="px-4 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer shrink-0"
                    style={{ backgroundColor: 'var(--brand-primary)' }}
                  >
                    Verify
                  </button>
                </div>
              </div>
            )}
          </div>

          <div
            className="p-5 sm:p-[21px] rounded-2xl border space-y-3"
            style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-border)' }}
          >
            <h3 className="text-sm font-bold" style={{ color: 'var(--brand-text)' }}>
              Password recovery &amp; child links
            </h3>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--brand-text-muted)' }}>
              To reset your password, sign out and choose <strong>Forgot password?</strong> on the
              Guardian sign-in screen. To request access to another child, visit{' '}
              <button
                type="button"
                onClick={() => onNavigate('children')}
                className="font-semibold underline cursor-pointer"
                style={{ color: 'var(--brand-primary)' }}
              >
                My Children
              </button>
              .
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
