import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Mail, Plus, Save, Trash2 } from 'lucide-react';
import { FieldLabel, InlineAlert, SectionHeader, inputClassName, inputStyle } from '../UiPrimitives';
import { FileDropzone, type UploadedItem } from '../FileDropzone';
import { apiRequest } from '../../lib/api';
import { formatBytes } from '../../lib/format';
import type { FileRecord, GuardianBioEntry, Institution, UserProfile } from '../../types';

interface StudentProfileBioDataTabProps {
  institution: Institution;
  user: UserProfile;
  onUserUpdated: (user: UserProfile) => void;
  onFeedback: (fb: { type: 'success' | 'error'; text: string }) => void;
}

export const StudentProfileBioDataTab: React.FC<StudentProfileBioDataTabProps> = ({
  institution,
  user,
  onUserUpdated,
  onFeedback,
}) => {
  const [files, setFiles] = useState<FileRecord[]>([]);
  const [newAcademicDocs, setNewAcademicDocs] = useState<UploadedItem[]>([]);
  const [saving, setSaving] = useState(false);
  const [verifyCode, setVerifyCode] = useState('');
  const [verifyInfo, setVerifyInfo] = useState<{ message: string; sandboxCode?: string } | null>(null);
  const [form, setForm] = useState({
    firstName: user.bioData?.firstName || user.fullName.split(' ')[0] || '',
    middleName: user.bioData?.middleName || '',
    surname: user.bioData?.surname || user.fullName.split(' ').slice(1).join(' ') || '',
    preferredName: user.bioData?.preferredName || '',
    dateOfBirth: user.dateOfBirth || '',
    gender: user.bioData?.gender || '',
    nationality: user.bioData?.nationality || '',
    residentialAddress: user.bioData?.residentialAddress || '',
    phone: user.phone || '',
    previousSchool: user.previousSchool || '',
    previousCurriculum: user.bioData?.previousCurriculum || '',
    requestedAcademicYear: user.bioData?.requestedAcademicYear || '',
    nationalIdRef: user.nationalIdRef || '',
  });
  const [guardians, setGuardians] = useState<GuardianBioEntry[]>(
    user.bioData?.guardians || [],
  );

  const loadBio = useCallback(async () => {
    try {
      const res = await apiRequest<{ user: UserProfile; files: FileRecord[] }>('/api/student/biodata');
      onUserUpdated(res.user);
      setFiles(res.files);
      if (res.user.bioData?.guardians) {
        setGuardians(res.user.bioData.guardians);
      }
    } catch {
      // keep initial profile
    }
  }, [onUserUpdated]);

  useEffect(() => {
    void loadBio();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiRequest<{ user: UserProfile }>('/api/student/biodata', {
        method: 'PUT',
        body: JSON.stringify({
          phone: form.phone,
          dateOfBirth: form.dateOfBirth,
          previousSchool: form.previousSchool,
          nationalIdRef: form.nationalIdRef,
          bioData: {
            firstName: form.firstName,
            middleName: form.middleName,
            surname: form.surname,
            preferredName: form.preferredName,
            gender: form.gender,
            nationality: form.nationality,
            residentialAddress: form.residentialAddress,
            previousCurriculum: form.previousCurriculum,
            requestedAcademicYear: form.requestedAcademicYear,
            guardians,
          },
        }),
      });
      onUserUpdated(res.user);
      onFeedback({ type: 'success', text: 'Your bio-data record has been saved.' });
      await loadBio();
    } catch (err) {
      onFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Unable to save bio-data.' });
    } finally {
      setSaving(false);
    }
  };

  const requestEmailVerification = async () => {
    try {
      const res = await apiRequest<{
        message: string;
        sandboxVerificationCode?: string;
      }>('/api/auth/request-email-verification', { method: 'POST' });
      setVerifyInfo({ message: res.message, sandboxCode: res.sandboxVerificationCode });
    } catch (err) {
      onFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Unable to request verification code.' });
    }
  };

  const confirmEmailVerification = async () => {
    if (!verifyCode.trim()) return;
    try {
      const res = await apiRequest<{ ok: boolean; user: UserProfile }>('/api/auth/verify-email', {
        method: 'POST',
        body: JSON.stringify({ code: verifyCode.trim() }),
      });
      onUserUpdated(res.user);
      setVerifyInfo(null);
      setVerifyCode('');
      onFeedback({ type: 'success', text: 'Your email address is now verified.' });
    } catch (err) {
      onFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Invalid verification code.' });
    }
  };

  const addGuardian = () => {
    setGuardians((prev) => [
      ...prev,
      {
        id: `grd_${Date.now()}`,
        fullName: '',
        relationship: 'Parent / Guardian',
        phone: '',
        email: '',
        residentialAddress: '',
        occupation: '',
        emergencyContact: '',
        isPrimary: prev.length === 0,
        authorizedPickup: false,
      },
    ]);
  };

  return (
    <div className="space-y-6 max-w-4xl min-w-0">
      <SectionHeader
        title="My bio-data & profile"
        subtitle={`${institution.name} (${institution.code}) · Admission ID: ${user.studentNumber || 'Assigned on verification'}`}
      />

      {user.bioData?.correctionRequestedNote && (
        <InlineAlert
          type="info"
          message={`Admissions requested a correction: ${user.bioData.correctionRequestedNote}`}
        />
      )}

      {/* Email Verification Card */}
      <section
        className="p-5 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}
      >
        <div className="space-y-1 text-xs min-w-0">
          <div className="font-bold flex items-center gap-1.5" style={{ color: 'var(--brand-text)' }}>
            <Mail className="w-4 h-4" style={{ color: 'var(--brand-primary)' }} />
            {user.email}
            {user.emailVerified && (
              <span className="inline-flex items-center gap-1 text-emerald-800 ml-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> Verified
              </span>
            )}
          </div>
          {!user.emailVerified && (
            <p style={{ color: 'var(--brand-text-muted)' }}>
              Email address not yet verified. External SMTP delivery is pending configuration on this server.
            </p>
          )}
        </div>
        {!user.emailVerified && (
          <button
            type="button"
            onClick={() => void requestEmailVerification()}
            className="px-3.5 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer shrink-0"
            style={{ backgroundColor: 'var(--brand-primary)' }}
          >
            Generate verification code
          </button>
        )}
      </section>

      {verifyInfo && (
        <div
          className="p-4 rounded-2xl space-y-3 text-xs"
          style={{ backgroundColor: 'var(--brand-primary-soft)', border: '1px solid var(--brand-border)' }}
        >
          <p>{verifyInfo.message}</p>
          {verifyInfo.sandboxCode && (
            <p className="font-mono break-all">
              <strong>iVenture sandbox code:</strong> {verifyInfo.sandboxCode}
            </p>
          )}
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              className={inputClassName}
              style={inputStyle}
              placeholder="Paste verification code…"
              value={verifyCode}
              onChange={(e) => setVerifyCode(e.target.value)}
            />
            <button
              type="button"
              onClick={() => void confirmEmailVerification()}
              className="px-4 py-2 rounded-lg font-semibold text-white cursor-pointer shrink-0"
              style={{ backgroundColor: 'var(--brand-primary)' }}
            >
              Confirm email
            </button>
          </div>
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-6">
        <section
          className="p-5 sm:p-6 rounded-2xl space-y-4"
          style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}
        >
          <h3 className="text-sm font-bold">Personal & academic details</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <FieldLabel>First name</FieldLabel>
              <input className={inputClassName} style={inputStyle} value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} />
            </div>
            <div>
              <FieldLabel>Middle name</FieldLabel>
              <input className={inputClassName} style={inputStyle} value={form.middleName} onChange={(e) => setForm({ ...form, middleName: e.target.value })} />
            </div>
            <div>
              <FieldLabel>Surname</FieldLabel>
              <input className={inputClassName} style={inputStyle} value={form.surname} onChange={(e) => setForm({ ...form, surname: e.target.value })} />
            </div>
            <div>
              <FieldLabel>Preferred name</FieldLabel>
              <input className={inputClassName} style={inputStyle} value={form.preferredName} onChange={(e) => setForm({ ...form, preferredName: e.target.value })} />
            </div>
            <div>
              <FieldLabel>Date of birth</FieldLabel>
              <input type="date" className={inputClassName} style={inputStyle} value={form.dateOfBirth} onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })} />
            </div>
            <div>
              <FieldLabel>Gender (optional)</FieldLabel>
              <input className={inputClassName} style={inputStyle} value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })} />
            </div>
            <div>
              <FieldLabel>Nationality</FieldLabel>
              <input className={inputClassName} style={inputStyle} value={form.nationality} onChange={(e) => setForm({ ...form, nationality: e.target.value })} />
            </div>
            <div>
              <FieldLabel>Phone</FieldLabel>
              <input className={inputClassName} style={inputStyle} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
            <div>
              <FieldLabel>National ID / alternative ref (restricted)</FieldLabel>
              <input className={inputClassName} style={inputStyle} value={form.nationalIdRef} onChange={(e) => setForm({ ...form, nationalIdRef: e.target.value })} />
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <FieldLabel>Residential address</FieldLabel>
              <input className={inputClassName} style={inputStyle} value={form.residentialAddress} onChange={(e) => setForm({ ...form, residentialAddress: e.target.value })} />
            </div>
            <div>
              <FieldLabel>Previous school</FieldLabel>
              <input className={inputClassName} style={inputStyle} value={form.previousSchool} onChange={(e) => setForm({ ...form, previousSchool: e.target.value })} />
            </div>
            <div>
              <FieldLabel>Previous curriculum</FieldLabel>
              <input className={inputClassName} style={inputStyle} value={form.previousCurriculum} onChange={(e) => setForm({ ...form, previousCurriculum: e.target.value })} />
            </div>
            <div>
              <FieldLabel>Requested academic year</FieldLabel>
              <input className={inputClassName} style={inputStyle} value={form.requestedAcademicYear} onChange={(e) => setForm({ ...form, requestedAcademicYear: e.target.value })} />
            </div>
          </div>
        </section>

        <section
          className="p-5 sm:p-6 rounded-2xl space-y-4"
          style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold">Parents & guardians</h3>
              <p className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>
                Add only applicable guardians or family arrangements. Unavailable parent details are never required.
              </p>
            </div>
            <button
              type="button"
              onClick={addGuardian}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer"
              style={{ borderColor: 'var(--brand-border)', color: 'var(--brand-primary)' }}
            >
              <Plus className="w-3.5 h-3.5" /> Add guardian
            </button>
          </div>
          {guardians.map((g, idx) => (
            <div
              key={g.id}
              className="p-4 rounded-xl space-y-3"
              style={{ backgroundColor: 'var(--brand-surface-alt)', border: '1px solid var(--brand-border)' }}
            >
              <div className="flex items-center justify-between gap-2">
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
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <input
                  className={inputClassName}
                  style={inputStyle}
                  placeholder="Full name"
                  value={g.fullName}
                  onChange={(e) =>
                    setGuardians((prev) => prev.map((x) => (x.id === g.id ? { ...x, fullName: e.target.value } : x)))
                  }
                />
                <input
                  className={inputClassName}
                  style={inputStyle}
                  placeholder="Relationship"
                  value={g.relationship}
                  onChange={(e) =>
                    setGuardians((prev) => prev.map((x) => (x.id === g.id ? { ...x, relationship: e.target.value } : x)))
                  }
                />
                <input
                  className={inputClassName}
                  style={inputStyle}
                  placeholder="Phone number"
                  value={g.phone || ''}
                  onChange={(e) =>
                    setGuardians((prev) => prev.map((x) => (x.id === g.id ? { ...x, phone: e.target.value } : x)))
                  }
                />
                <input
                  type="email"
                  className={inputClassName}
                  style={inputStyle}
                  placeholder="Email address"
                  value={g.email || ''}
                  onChange={(e) =>
                    setGuardians((prev) => prev.map((x) => (x.id === g.id ? { ...x, email: e.target.value } : x)))
                  }
                />
                <input
                  className={inputClassName}
                  style={inputStyle}
                  placeholder="Emergency contact"
                  value={g.emergencyContact || ''}
                  onChange={(e) =>
                    setGuardians((prev) => prev.map((x) => (x.id === g.id ? { ...x, emergencyContact: e.target.value } : x)))
                  }
                />
                <input
                  className={inputClassName}
                  style={inputStyle}
                  placeholder="Occupation (optional)"
                  value={g.occupation || ''}
                  onChange={(e) =>
                    setGuardians((prev) => prev.map((x) => (x.id === g.id ? { ...x, occupation: e.target.value } : x)))
                  }
                />
              </div>
              <div className="flex flex-wrap gap-4 text-xs">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={g.isPrimary}
                    onChange={(e) =>
                      setGuardians((prev) =>
                        prev.map((x) => (x.id === g.id ? { ...x, isPrimary: e.target.checked } : x)),
                      )
                    }
                    className="accent-[var(--brand-primary)]"
                  />
                  Primary guardian
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={g.authorizedPickup}
                    onChange={(e) =>
                      setGuardians((prev) =>
                        prev.map((x) => (x.id === g.id ? { ...x, authorizedPickup: e.target.checked } : x)),
                      )
                    }
                    className="accent-[var(--brand-primary)]"
                  />
                  Authorized pickup
                </label>
              </div>
            </div>
          ))}
        </section>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg text-sm font-semibold text-white cursor-pointer disabled:opacity-60"
          style={{ backgroundColor: 'var(--brand-primary)' }}
        >
          <Save className="w-4 h-4" />
          {saving ? 'Saving bio-data…' : 'Save bio-data'}
        </button>
      </form>

      <section
        className="p-5 sm:p-6 rounded-2xl space-y-4"
        style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}
      >
        <h3 className="text-sm font-bold">Uploaded documents ({files.length})</h3>
        {files.length > 0 && (
          <div className="divide-y text-xs" style={{ borderColor: 'var(--brand-border)' }}>
            {files.map((f) => (
              <div key={f.id} className="py-2 flex items-center justify-between gap-2">
                <span className="truncate font-medium">{f.originalName}</span>
                <span className="shrink-0 tabular-nums" style={{ color: 'var(--brand-text-muted)' }}>
                  {f.category.replace(/_/g, ' ')} · {formatBytes(f.sizeBytes)}
                  {f.isPrivateSensitive ? ' · Private' : ''}
                </span>
              </div>
            ))}
          </div>
        )}
        <FileDropzone
          category="academic_document"
          label="Upload additional academic report or certificate"
          uploadedFiles={newAcademicDocs}
          onFilesChange={(next) => {
            setNewAcademicDocs(next);
            void loadBio();
          }}
        />
      </section>
    </div>
  );
};
