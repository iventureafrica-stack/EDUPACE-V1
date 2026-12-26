import React from 'react';
import { BookOpen, CheckCircle2, Printer } from 'lucide-react';
import { EmptyState, SectionHeader } from '../UiPrimitives';
import { AccordionPanel } from './AccordionPanel';
import { formatDate } from '../../lib/format';
import type { GuardianChildOverview } from './types';

interface GuardianAcademicsTabProps {
  activeChild: GuardianChildOverview | null;
}

export const GuardianAcademicsTab: React.FC<GuardianAcademicsTabProps> = ({ activeChild }) => {
  if (!activeChild) {
    return (
      <EmptyState
        title="No verified child selected"
        description="Select a verified linked child to inspect subjects, A.C.E. PACE goals, supervisor feedback, and published report cards."
      />
    );
  }

  return (
    <div className="space-y-[34px]">
      <SectionHeader
        title={`Academic Progress — ${activeChild.child.fullName}`}
        subtitle="Read-only view of enrolled subjects, published results, learning objectives, and supervisor-verified A.C.E. PACE goals."
        action={
          <button
            type="button"
            onClick={() => window.print()}
            className="no-print inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border text-xs sm:text-sm font-semibold cursor-pointer min-h-[40px]"
            style={{ borderColor: 'var(--brand-border)', color: 'var(--brand-primary)' }}
          >
            <Printer className="w-4 h-4" />
            Print report card
          </button>
        }
      />

      {/* Expandable Subject Accordions */}
      <div className="space-y-[13px]">
        <h3 className="text-base font-bold" style={{ color: 'var(--brand-text)' }}>
          Enrolled subjects ({activeChild.subjects.length})
        </h3>
        {activeChild.subjects.length === 0 ? (
          <EmptyState
            title="No subjects allocated yet"
            description="Once the school allocates subjects to this learner’s class, progress appears here automatically."
          />
        ) : (
          activeChild.subjects.map((sub, idx) => {
            const avg =
              sub.results.length > 0
                ? Math.round(
                    sub.results.reduce(
                      (s, r) => s + (r.maxScore > 0 ? (r.score / r.maxScore) * 100 : 0),
                      0,
                    ) / sub.results.length,
                  )
                : null;
            return (
              <AccordionPanel
                key={sub.id}
                defaultOpen={idx === 0}
                title={`${sub.subjectName}${sub.subjectCode ? ` (${sub.subjectCode})` : ''}`}
                subtitle={`${sub.className} · Supervisor: ${sub.teacherName}${sub.isAceAligned ? ' · A.C.E.-aligned' : ''}`}
                meta={avg !== null ? `${avg}% avg` : `${sub.results.length} results`}
                icon={<BookOpen className="w-4 h-4" />}
              >
                <div className="space-y-[21px]">
                  {/* Published Results */}
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold uppercase tracking-wide" style={{ color: 'var(--brand-text-muted)' }}>
                      Published assessment results
                    </h4>
                    {sub.results.length === 0 ? (
                      <p className="text-sm" style={{ color: 'var(--brand-text-muted)' }}>
                        No published results for this subject yet.
                      </p>
                    ) : (
                      <ul className="divide-y rounded-xl border px-4" style={{ borderColor: 'var(--brand-border)' }}>
                        {sub.results.map((r) => (
                          <li key={r.id} className="py-3 flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-sm font-semibold" style={{ color: 'var(--brand-text)' }}>
                                {r.title}
                              </div>
                              <div className="text-xs mt-0.5" style={{ color: 'var(--brand-text-muted)' }}>
                                {r.termName}
                                {r.gradeLabel ? ` · ${r.gradeLabel}` : ''}
                                {r.createdAt ? ` · ${formatDate(r.createdAt)}` : ''}
                              </div>
                              {r.feedback && (
                                <p className="text-xs mt-1.5 leading-relaxed" style={{ color: 'var(--brand-text)' }}>
                                  <strong>Supervisor feedback:</strong> {r.feedback}
                                </p>
                              )}
                            </div>
                            <div className="text-sm font-bold tabular-nums shrink-0" style={{ color: 'var(--brand-primary-deep)' }}>
                              {r.score}/{r.maxScore}
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {/* A.C.E. PACE Goals */}
                  {sub.goals.length > 0 && (
                    <div className="space-y-2">
                      <h4 className="text-xs font-bold uppercase tracking-wide" style={{ color: 'var(--brand-text-muted)' }}>
                        A.C.E. PACE progress &amp; goal cards
                      </h4>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-[13px]">
                        {sub.goals.map((g) => (
                          <div
                            key={g.id}
                            className="p-4 rounded-xl border space-y-2"
                            style={{ backgroundColor: 'var(--brand-surface-alt)', borderColor: 'var(--brand-border)' }}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="text-sm font-semibold" style={{ color: 'var(--brand-text)' }}>
                                {g.paceNumber ? `PACE ${g.paceNumber}: ` : ''}
                                {g.title}
                              </div>
                              {g.supervisorVerified && (
                                <CheckCircle2 className="w-4 h-4 shrink-0" style={{ color: 'var(--brand-primary)' }} aria-label="Supervisor verified" />
                              )}
                            </div>
                            <div className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>
                              Status: <strong>{g.status}</strong>
                              {g.targetDate ? ` · Target ${formatDate(g.targetDate)}` : ''}
                            </div>
                            {typeof g.progressPct === 'number' && (
                              <div className="h-2 rounded-full overflow-hidden bg-white">
                                <div
                                  className="h-full rounded-full"
                                  style={{
                                    width: `${Math.min(100, Math.max(0, g.progressPct))}%`,
                                    backgroundColor: 'var(--brand-primary)',
                                  }}
                                />
                              </div>
                            )}
                            {g.supervisorNote && (
                              <p className="text-xs leading-relaxed" style={{ color: 'var(--brand-text)' }}>
                                {g.supervisorNote}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Published Learning Objectives */}
                  {sub.lessonPlans.length > 0 && (
                    <div className="space-y-2">
                      <h4 className="text-xs font-bold uppercase tracking-wide" style={{ color: 'var(--brand-text-muted)' }}>
                        Published learning objectives
                      </h4>
                      <div className="space-y-2">
                        {sub.lessonPlans.slice(0, 4).map((lp) => (
                          <div
                            key={lp.id}
                            className="p-3.5 rounded-xl border"
                            style={{ borderColor: 'var(--brand-border)' }}
                          >
                            <div className="text-sm font-semibold" style={{ color: 'var(--brand-text)' }}>
                              {lp.weekLabel} · {lp.title}
                            </div>
                            {lp.learningObjectives.length > 0 && (
                              <ul className="list-disc pl-5 mt-1.5 text-xs space-y-0.5" style={{ color: 'var(--brand-text-muted)' }}>
                                {lp.learningObjectives.map((obj, i) => (
                                  <li key={i}>{obj}</li>
                                ))}
                              </ul>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </AccordionPanel>
            );
          })
        )}
      </div>

      {/* Consolidated Printable Report Summary */}
      {activeChild.results.length > 0 && (
        <section
          className="p-5 sm:p-[34px] rounded-2xl border space-y-4"
          style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-border)' }}
        >
          <h3 className="text-base font-bold" style={{ color: 'var(--brand-text)' }}>
            Official published report summary
          </h3>
          <div className="hidden md:block">
            <table className="w-full table-fixed text-sm">
              <thead>
                <tr className="text-xs border-b" style={{ color: 'var(--brand-text-muted)', borderColor: 'var(--brand-border)' }}>
                  <th className="py-3 text-left font-semibold w-[28%]">Subject</th>
                  <th className="py-3 text-left font-semibold w-[32%]">Assessment</th>
                  <th className="py-3 text-left font-semibold w-[16%]">Term</th>
                  <th className="py-3 text-right font-semibold w-[24%]">Score &amp; Grade</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--brand-border)' }}>
                {activeChild.results.map((r) => (
                  <tr key={r.id}>
                    <td className="py-3 font-semibold">{r.subjectName}</td>
                    <td className="py-3">{r.title}</td>
                    <td className="py-3 text-xs" style={{ color: 'var(--brand-text-muted)' }}>{r.termName}</td>
                    <td className="py-3 text-right font-bold tabular-nums">
                      {r.score}/{r.maxScore}{r.gradeLabel ? ` (${r.gradeLabel})` : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="md:hidden divide-y" style={{ borderColor: 'var(--brand-border)' }}>
            {activeChild.results.map((r) => (
              <div key={r.id} className="py-3 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-semibold">{r.subjectName}</div>
                  <div className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>
                    {r.title} · {r.termName}
                  </div>
                </div>
                <div className="text-sm font-bold tabular-nums shrink-0">
                  {r.score}/{r.maxScore}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
