import React, { useState } from 'react';
import { ClipboardList, Download, ExternalLink, Lock } from 'lucide-react';
import { EmptyState, InlineAlert, SectionHeader } from '../UiPrimitives';
import { AccordionPanel } from './AccordionPanel';
import { downloadAuthorizedFile } from '../../lib/api';
import { formatDate } from '../../lib/format';
import type { GuardianChildOverview } from './types';

function isSafeHttpUrl(raw?: string): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

interface GuardianLearningTabProps {
  activeChild: GuardianChildOverview | null;
}

export const GuardianLearningTab: React.FC<GuardianLearningTabProps> = ({ activeChild }) => {
  const [filter, setFilter] = useState<'all' | 'submitted' | 'pending'>('all');
  const [error, setError] = useState<string | null>(null);

  if (!activeChild) {
    return (
      <EmptyState
        title="No verified child selected"
        description="Select a verified linked child to inspect assignments, homework, approved learning materials, and teacher feedback."
      />
    );
  }

  const filtered = activeChild.assignments.filter((a) => {
    if (filter === 'submitted') return Boolean(a.childSubmission);
    if (filter === 'pending') return !a.childSubmission;
    return true;
  });

  const handleDownload = async (fileId: string, name: string) => {
    setError(null);
    try {
      await downloadAuthorizedFile(fileId, name);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to download learning material.');
    }
  };

  return (
    <div className="space-y-[34px]">
      <SectionHeader
        title={`Assignments & Learning — ${activeChild.child.fullName}`}
        subtitle="Read-only view of homework, deadlines, teacher feedback, and approved study materials."
      />

      <InlineAlert
        type="info"
        message="Guardians have read-only access to learning work and cannot submit assignments on behalf of a learner."
      />

      {error && <InlineAlert type="error" message={error} onDismiss={() => setError(null)} />}

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: 'all', label: `All (${activeChild.assignments.length})` },
          {
            id: 'submitted',
            label: `Submitted / Returned (${activeChild.assignments.filter((a) => a.childSubmission).length})`,
          },
          {
            id: 'pending',
            label: `Upcoming (${activeChild.assignments.filter((a) => !a.childSubmission).length})`,
          },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setFilter(item.id as 'all' | 'submitted' | 'pending')}
            className="px-4 py-2 rounded-xl border text-xs sm:text-sm font-semibold cursor-pointer min-h-[40px]"
            style={{
              backgroundColor: filter === item.id ? 'var(--brand-primary)' : 'var(--brand-surface)',
              borderColor: filter === item.id ? 'var(--brand-primary)' : 'var(--brand-border)',
              color: filter === item.id ? '#FFFFFF' : 'var(--brand-text)',
            }}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Assignments List */}
      {filtered.length === 0 ? (
        <EmptyState
          title="No matching assignments"
          description="There are no published assignments in this view yet."
        />
      ) : (
        <div className="space-y-[13px]">
          {filtered.map((a) => (
            <AccordionPanel
              key={a.id}
              title={a.title}
              subtitle={`${a.subjectName} · ${a.teacherName} · Due ${formatDate(a.dueDate)}`}
              meta={a.childSubmission ? a.childSubmission.status : 'Awaiting submission'}
              icon={<ClipboardList className="w-4 h-4" />}
            >
              <div className="space-y-4">
                <p className="text-sm leading-relaxed whitespace-pre-line" style={{ color: 'var(--brand-text)' }}>
                  {a.instructions}
                </p>
                <div
                  className="p-4 rounded-xl border space-y-1.5"
                  style={{ backgroundColor: 'var(--brand-surface-alt)', borderColor: 'var(--brand-border)' }}
                >
                  {a.childSubmission ? (
                    <>
                      <div className="text-xs font-bold" style={{ color: 'var(--brand-primary-deep)' }}>
                        Submission status: {a.childSubmission.status} · Submitted{' '}
                        {formatDate(a.childSubmission.submittedAt)}
                      </div>
                      {typeof a.childSubmission.score === 'number' && (
                        <div className="text-sm font-bold tabular-nums">
                          Score: {a.childSubmission.score}/{a.maxScore}
                        </div>
                      )}
                      {a.childSubmission.feedback && (
                        <p className="text-sm leading-relaxed" style={{ color: 'var(--brand-text)' }}>
                          <strong>Teacher feedback:</strong> {a.childSubmission.feedback}
                        </p>
                      )}
                    </>
                  ) : (
                    <div className="flex items-center gap-2 text-xs font-medium" style={{ color: 'var(--brand-text-muted)' }}>
                      <Lock className="w-3.5 h-3.5 shrink-0" />
                      Not yet submitted by {activeChild.child.fullName}. Study reminder: due{' '}
                      {formatDate(a.dueDate)}.
                    </div>
                  )}
                </div>
              </div>
            </AccordionPanel>
          ))}
        </div>
      )}

      {/* Approved Learning Materials */}
      <section className="space-y-[13px] pt-2">
        <h3 className="text-base font-bold" style={{ color: 'var(--brand-text)' }}>
          Approved study materials by subject
        </h3>
        {activeChild.subjects.every((s) => s.materials.length === 0) ? (
          <EmptyState
            title="No published study materials yet"
            description="Approved subject handouts, notes, and resources will appear here once teachers publish them."
          />
        ) : (
          <div className="space-y-[13px]">
            {activeChild.subjects
              .filter((s) => s.materials.length > 0)
              .map((s) => (
                <AccordionPanel
                  key={s.id}
                  title={s.subjectName}
                  subtitle={`${s.materials.length} approved resource${s.materials.length === 1 ? '' : 's'}`}
                >
                  <ul className="divide-y" style={{ borderColor: 'var(--brand-border)' }}>
                    {s.materials.map((m) => {
                      const safeUrl = isSafeHttpUrl(m.externalUrl);
                      return (
                        <li key={m.id} className="py-3.5 space-y-2">
                          <div className="text-sm font-semibold" style={{ color: 'var(--brand-text)' }}>
                            {m.title}
                          </div>
                          {m.learningObjective && (
                            <div className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>
                              Objective: {m.learningObjective}
                            </div>
                          )}
                          {m.description && (
                            <p className="text-xs leading-relaxed" style={{ color: 'var(--brand-text-muted)' }}>
                              {m.description}
                            </p>
                          )}
                          <div className="flex flex-wrap gap-3 pt-1">
                            {safeUrl && (
                              <a
                                href={safeUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 text-xs font-semibold underline"
                                style={{ color: 'var(--brand-primary)' }}
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                                Open resource link
                              </a>
                            )}
                            {m.files.map((f) => (
                              <button
                                key={f.id}
                                type="button"
                                onClick={() => void handleDownload(f.id, f.originalName)}
                                className="inline-flex items-center gap-1.5 text-xs font-semibold underline cursor-pointer"
                                style={{ color: 'var(--brand-primary)' }}
                              >
                                <Download className="w-3.5 h-3.5" />
                                {f.originalName}
                              </button>
                            ))}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </AccordionPanel>
              ))}
          </div>
        )}
      </section>
    </div>
  );
};
