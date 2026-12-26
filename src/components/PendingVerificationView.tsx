import React, { useState } from 'react';
import { Clock, LogOut } from 'lucide-react';
import { EduLogo } from './EduLogo';
import { FileDropzone, type UploadedItem } from './FileDropzone';
import type { Institution, UserProfile } from '../types';

interface PendingViewProps {
  user: UserProfile;
  institution: Institution;
  onLogout: () => void;
  onRefresh: () => Promise<void>;
}

export const PendingVerificationView: React.FC<PendingViewProps> = ({
  user,
  institution,
  onLogout,
  onRefresh,
}) => {
  const [docs, setDocs] = useState<UploadedItem[]>([]);
  const [checking, setChecking] = useState(false);

  const checkStatus = async () => {
    setChecking(true);
    try {
      await onRefresh();
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col" style={{ backgroundColor: 'var(--brand-canvas)' }}>
      <header
        className="text-white px-6 py-4 flex items-center justify-between gap-4"
        style={{ backgroundColor: 'var(--brand-banner-bg)' }}
      >
        <EduLogo variant="light" size="sm" />
        <button
          type="button"
          onClick={onLogout}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-semibold cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign out
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <div
          className="w-full max-w-xl rounded-2xl p-7 space-y-5"
          style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}
        >
          <div
            className="w-11 h-11 rounded-lg flex items-center justify-center"
            style={{ backgroundColor: 'var(--brand-primary-soft)', color: 'var(--brand-primary)' }}
          >
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold" style={{ color: 'var(--brand-text)' }}>
              Awaiting institutional verification
            </h1>
            <p className="text-sm mt-2 leading-relaxed" style={{ color: 'var(--brand-text-muted)' }}>
              Your <strong>{user.adminPosition || user.role}</strong> application for{' '}
              <strong>{institution.name}</strong> ({institution.code}) has been recorded. Protected
              institutional records, classes, and financial data remain blocked until an authorized
              administrator verifies your appointment.
            </p>
          </div>

          {user.role === 'student' && (
            <div className="pt-4 border-t space-y-4" style={{ borderColor: 'var(--brand-border)' }}>
              <FileDropzone
                category="academic_document"
                label="Upload additional academic documents"
                uploadedFiles={docs}
                onFilesChange={setDocs}
              />
            </div>
          )}

          <div className="flex items-center justify-between pt-3 border-t" style={{ borderColor: 'var(--brand-border)' }}>
            <span className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>
              Signed in as {user.email}
            </span>
            <button
              type="button"
              onClick={checkStatus}
              disabled={checking}
              className="px-4 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer disabled:opacity-60"
              style={{ backgroundColor: 'var(--brand-primary)' }}
            >
              {checking ? 'Checking…' : 'Check approval status'}
            </button>
          </div>
        </div>
      </main>
    </div>
  );
};
