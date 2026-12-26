import React, { useCallback, useEffect, useState } from 'react';
import { FileCheck2, History } from 'lucide-react';
import { FileDropzone, type UploadedItem } from '../FileDropzone';
import {
  EmptyState,
  FieldLabel,
  InlineAlert,
  ModalDialog,
  SectionHeader,
  inputClassName,
  inputStyle,
} from '../UiPrimitives';
import { AccordionPanel } from './AccordionPanel';
import { apiRequest } from '../../lib/api';
import { formatDate } from '../../lib/format';
import type { FormSubmissionRecord, SchoolFormTemplate } from '../../types';
import type { GuardianChildOverview } from './types';

interface GuardianFormsTabProps {
  activeChild: GuardianChildOverview | null;
}

export const GuardianFormsTab: React.FC<GuardianFormsTabProps> = ({ activeChild }) => {
  const [forms, setForms] = useState<SchoolFormTemplate[]>([]);
  const [submissions, setSubmissions] = useState<FormSubmissionRecord[]>([]);
  const [activeForm, setActiveForm] = useState<SchoolFormTemplate | null>(null);
  const [responses, setResponses] = useState<Record<string, string>>({});
  const [consentChecked, setConsentChecked] = useState(false);
  const [uploadedFiles, setUploadedFiles] = useState<UploadedItem[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadForms = useCallback(async () => {
    try {
      const res = await apiRequest<{ forms: SchoolFormTemplate[]; submissions: FormSubmissionRecord[] }>(
        '/api/guardian/forms',
      );
      setForms(res.forms);
      setSubmissions(res.submissions);
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Unable to load forms.' });
    }
  }, []);

  useEffect(() => {
    void loadForms();
  }, [loadForms]);

  if (!activeChild) {
    return (
      <EmptyState
        title="No verified child selected"
        description="Select a verified linked child to complete permission slips, consent forms, and authorized pickup updates."
      />
    );
  }

  const openForm = (form: SchoolFormTemplate) => {
    const existing = submissions.find(
      (s) => s.formId === form.id && s.studentId === activeChild.child.id,
    );
    setActiveForm(form);
    setResponses(existing ? { ...existing.responses } : {});
    setConsentChecked(false);
    setUploadedFiles([]);
    setFeedback(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeForm) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      await apiRequest(`/api/guardian/forms/${encodeURIComponent(activeForm.id)}/submit`, {
        method: 'POST',
        body: JSON.stringify({
          studentId: activeChild.child.id,
          responses,
          consentConfirmed: consentChecked,
          fileIds: uploadedFiles.map((f) => f.id),
        }),
      });
      setActiveForm(null);
      setFeedback({
        type: 'success',
        text: 'Signed consent form submitted with timestamped version history.',
      });
      await loadForms();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Submission failed.' });
    } finally {
      setSubmitting(false);
    }
  };

  const childSubmissions = submissions.filter((s) => s.studentId === activeChild.child.id);

  return (
    <div className="space-y-[34px]">
      <SectionHeader
        title={`Forms & Parental Consents — ${activeChild.child.fullName}`}
        subtitle="Permission slips, medical & emergency updates, field trips, and authorized pickup lists with full version history."
      />

      {feedback && (
        <InlineAlert type={feedback.type} message={feedback.text} onDismiss={() => setFeedback(null)} />
      )}

      {forms.length === 0 ? (
        <EmptyState
          title="No active consent forms"
          description="When the school publishes digital forms or permission slips, they will appear here."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-[21px]">
          {forms.map((form) => {
            const sub = childSubmissions.find((s) => s.formId === form.id);
            return (
              <div
                key={form.id}
                className="p-5 sm:p-[21px] rounded-2xl border flex flex-col justify-between gap-4"
                style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-border)' }}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold" style={{ color: 'var(--brand-primary)' }}>
                      {form.category} · v{form.version}
                    </span>
                    <span className="font-bold" style={{ color: sub ? '#166534' : 'var(--brand-text-muted)' }}>
                      {sub ? sub.status : 'Action needed'}
                    </span>
                  </div>
                  <h3 className="text-base font-bold" style={{ color: 'var(--brand-text)' }}>
                    {form.title}
                  </h3>
                  <p className="text-xs sm:text-sm leading-relaxed" style={{ color: 'var(--brand-text-muted)' }}>
                    {form.description}
                  </p>
                  {form.dueDate && (
                    <div className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>
                      Due {formatDate(form.dueDate)}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => openForm(form)}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-white cursor-pointer min-h-[44px]"
                  style={{ backgroundColor: 'var(--brand-primary)' }}
                >
                  <FileCheck2 className="w-4 h-4" />
                  {sub ? 'Review / update submission' : 'Complete & sign form'}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Version History */}
      {childSubmissions.length > 0 && (
        <section className="space-y-[13px]">
          <h3 className="text-base font-bold flex items-center gap-2" style={{ color: 'var(--brand-text)' }}>
            <History className="w-4 h-4" style={{ color: 'var(--brand-primary)' }} />
            Submission history &amp; audit trail
          </h3>
          <div className="space-y-[13px]">
            {childSubmissions.map((sub) => (
              <AccordionPanel
                key={sub.id}
                title={sub.formTitle}
                subtitle={`Version ${sub.formVersion} · Last updated ${formatDate(sub.updatedAt)}`}
                meta={sub.status}
              >
                <div className="space-y-4">
                  <ul className="divide-y text-sm" style={{ borderColor: 'var(--brand-border)' }}>
                    {Object.entries(sub.responses).map(([k, v]) => (
                      <li key={k} className="py-2 flex flex-col sm:flex-row sm:justify-between gap-1">
                        <span className="text-xs font-semibold capitalize" style={{ color: 'var(--brand-text-muted)' }}>
                          {k.replace(/_/g, ' ')}
                        </span>
                        <span className="font-medium break-words">{v || '—'}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="pt-2 border-t space-y-1.5" style={{ borderColor: 'var(--brand-border)' }}>
                    <div className="text-xs font-bold" style={{ color: 'var(--brand-text-muted)' }}>
                      Version history
                    </div>
                    {sub.history.map((h, i) => (
                      <div key={i} className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>
                        v{h.version} · {h.status} by {h.actorName} on {formatDate(h.at)}
                        {h.note ? ` — ${h.note}` : ''}
                      </div>
                    ))}
                  </div>
                </div>
              </AccordionPanel>
            ))}
          </div>
        </section>
      )}

      <ModalDialog
        open={Boolean(activeForm)}
        onClose={() => setActiveForm(null)}
        title={activeForm?.title || 'Consent form'}
        subtitle={`Submitting for ${activeChild.child.fullName} (Form v${activeForm?.version ?? 1})`}
      >
        {activeForm && (
          <form onSubmit={handleSubmit} className="space-y-4">
            <p className="text-xs sm:text-sm leading-relaxed" style={{ color: 'var(--brand-text-muted)' }}>
              {activeForm.description}
            </p>
            {activeForm.fields.map((field) => (
              <div key={field.id}>
                <FieldLabel htmlFor={`fld-${field.id}`} required={field.required}>
                  {field.label}
                </FieldLabel>
                <input
                  id={`fld-${field.id}`}
                  required={field.required}
                  className={inputClassName}
                  style={inputStyle}
                  value={responses[field.id] || ''}
                  onChange={(e) => setResponses({ ...responses, [field.id]: e.target.value })}
                />
              </div>
            ))}
            <FileDropzone
              category="form_attachment"
              label={activeForm.requiresAttachment ? 'Supporting document (required)' : 'Supporting document (optional)'}
              uploadedFiles={uploadedFiles}
              onFilesChange={setUploadedFiles}
            />
            <label className="flex items-start gap-2.5 text-xs sm:text-sm cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={consentChecked}
                onChange={(e) => setConsentChecked(e.target.checked)}
                required
                className="mt-1"
              />
              <span>
                I confirm that I am an authorized parent or legal guardian for{' '}
                <strong>{activeChild.child.fullName}</strong> and provide the above information and
                consent voluntarily.
              </span>
            </label>
            <button
              type="submit"
              disabled={submitting || !consentChecked}
              className="w-full py-3 rounded-xl text-sm font-semibold text-white cursor-pointer disabled:opacity-60 min-h-[44px]"
              style={{ backgroundColor: 'var(--brand-primary)' }}
            >
              {submitting ? 'Submitting…' : 'Sign & submit consent'}
            </button>
          </form>
        )}
      </ModalDialog>
    </div>
  );
};
