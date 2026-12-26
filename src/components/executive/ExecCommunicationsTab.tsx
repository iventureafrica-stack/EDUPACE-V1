import React, { useCallback, useEffect, useState } from 'react';
import { Archive, FileText, Mail, Send, Shield, Users } from 'lucide-react';
import {
  EmptyState,
  FieldLabel,
  InlineAlert,
  ModalDialog,
  SectionHeader,
  SkeletonRows,
  inputClassName,
  inputStyle,
} from '../UiPrimitives';
import { apiRequest } from '../../lib/api';
import { formatDate } from '../../lib/format';
import type {
  Campus,
  CommunicationAudienceType,
  CommunicationCategory,
  EmailTemplateRecord,
  SchoolClass,
  SchoolCommunication,
  UserProfile,
} from '../../types';

const FOLDERS = ['inbox', 'sent', 'drafts', 'scheduled', 'archived', 'templates'] as const;
const CATEGORIES: CommunicationCategory[] = [
  'Circular',
  'Admission Notice',
  'Appointment Letter',
  'Meeting Invitation',
  'Fee Reminder',
  'Examination Notice',
  'Newsletter',
  'Emergency Announcement',
  'General',
];

const AUDIENCES: { id: CommunicationAudienceType; label: string }[] = [
  { id: 'all_eligible', label: 'All eligible institutional recipients' },
  { id: 'teaching_staff', label: 'All teaching staff' },
  { id: 'admin_staff', label: 'Administrative personnel' },
  { id: 'campus', label: 'Entire campus' },
  { id: 'class_parents', label: 'Parents of a specific class' },
  { id: 'department', label: 'Specific department' },
  { id: 'student_individual', label: 'Individual student' },
  { id: 'employee_individual', label: 'Individual employee' },
];

interface ExecCommunicationsTabProps {
  campuses: Campus[];
  classes: SchoolClass[];
  usersList: UserProfile[];
  prefill?: { subject?: string; body?: string } | null;
  onClearPrefill?: () => void;
}

export const ExecCommunicationsTab: React.FC<ExecCommunicationsTabProps> = ({
  campuses,
  classes,
  usersList,
  prefill,
  onClearPrefill,
}) => {
  const [folder, setFolder] = useState<(typeof FOLDERS)[number]>('sent');
  const [items, setItems] = useState<SchoolCommunication[]>([]);
  const [templates, setTemplates] = useState<EmailTemplateRecord[]>([]);
  const [disclosure, setDisclosure] = useState('');
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [composeOpen, setComposeOpen] = useState(false);
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [deliveryView, setDeliveryView] = useState<SchoolCommunication | null>(null);
  const [previewCount, setPreviewCount] = useState<number | null>(null);
  const [previewList, setPreviewList] = useState<{ id: string; fullName: string; role: string; emailMasked: string }[]>([]);

  const [composeForm, setComposeForm] = useState({
    category: 'Circular' as CommunicationCategory,
    audienceType: 'all_eligible' as CommunicationAudienceType,
    audienceTarget: '',
    subject: '',
    body: '',
    mode: 'send' as 'send' | 'draft' | 'schedule',
    scheduledFor: '',
  });
  const [tplForm, setTplForm] = useState({
    name: '',
    category: 'Circular' as CommunicationCategory,
    subject: '',
    body: '',
  });

  useEffect(() => {
    if (prefill && (prefill.subject || prefill.body)) {
      setComposeForm((prev) => ({
        ...prev,
        subject: prefill.subject || prev.subject,
        body: prefill.body || prev.body,
        audienceType: 'class_parents',
      }));
      setComposeOpen(true);
      onClearPrefill?.();
    }
  }, [prefill, onClearPrefill]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qFolder = folder === 'templates' ? 'sent' : folder;
      const res = await apiRequest<{
        communications: SchoolCommunication[];
        templates: EmailTemplateRecord[];
        deliveryDisclosure: string;
      }>(`/api/comms/overview?folder=${encodeURIComponent(qFolder)}`);
      setItems(res.communications);
      setTemplates(res.templates);
      setDisclosure(res.deliveryDisclosure);
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Unable to load communications.' });
    } finally {
      setLoading(false);
    }
  }, [folder]);

  useEffect(() => {
    void load();
  }, [load]);

  const handlePreview = async () => {
    try {
      const res = await apiRequest<{
        count: number;
        preview: { id: string; fullName: string; role: string; emailMasked: string }[];
      }>('/api/comms/preview-recipients', {
        method: 'POST',
        body: JSON.stringify({
          audienceType: composeForm.audienceType,
          audienceTarget: composeForm.audienceTarget,
        }),
      });
      setPreviewCount(res.count);
      setPreviewList(res.preview);
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Preview failed.' });
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/comms/send', {
        method: 'POST',
        body: JSON.stringify(composeForm),
      });
      setComposeOpen(false);
      setPreviewCount(null);
      setPreviewList([]);
      setComposeForm({ category: 'Circular', audienceType: 'all_eligible', audienceTarget: '', subject: '', body: '', mode: 'send', scheduledFor: '' });
      setFeedback({
        type: 'success',
        text:
          composeForm.mode === 'send'
            ? 'Message delivered privately to each recipient portal inbox.'
            : composeForm.mode === 'schedule'
              ? 'Message queued in Scheduled folder.'
              : 'Draft saved.',
      });
      setFolder(composeForm.mode === 'draft' ? 'drafts' : composeForm.mode === 'schedule' ? 'scheduled' : 'sent');
      await load();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Unable to process message.' });
    }
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/comms/templates', { method: 'POST', body: JSON.stringify(tplForm) });
      setTemplateModalOpen(false);
      setTplForm({ name: '', category: 'Circular', subject: '', body: '' });
      setFeedback({ type: 'success', text: 'Email template saved.' });
      await load();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Unable to save template.' });
    }
  };

  const handleArchive = async (id: string) => {
    await apiRequest(`/api/comms/${encodeURIComponent(id)}/archive`, { method: 'PATCH' });
    setFeedback({ type: 'success', text: 'Correspondence archived.' });
    await load();
  };

  return (
    <div className="space-y-[34px]">
      <SectionHeader
        title="Institutional Communications Centre"
        subtitle="Send isolated, privacy-safe portal messages and templates to staff, students, guardians, classes, or campuses."
        action={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setTemplateModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold cursor-pointer"
              style={{ borderColor: 'var(--brand-border)' }}
            >
              <FileText className="w-3.5 h-3.5" /> New template
            </button>
            <button
              type="button"
              onClick={() => setComposeOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer"
              style={{ backgroundColor: 'var(--brand-primary)' }}
            >
              <Send className="w-3.5 h-3.5" /> Compose message
            </button>
          </div>
        }
      />

      {feedback && <InlineAlert type={feedback.type} message={feedback.text} onDismiss={() => setFeedback(null)} />}

      <div
        className="p-4 rounded-xl border flex items-start gap-2.5 text-xs"
        style={{ backgroundColor: 'var(--brand-surface-alt)', borderColor: 'var(--brand-border)', color: 'var(--brand-text-muted)' }}
      >
        <Shield className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--brand-primary)' }} />
        <span>
          {disclosure || 'Portal messaging delivers privately to individual accounts. Recipient email addresses are never exposed between families.'}
        </span>
      </div>

      {/* Folder tabs */}
      <div className="flex flex-wrap gap-2">
        {FOLDERS.map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFolder(f)}
            className="px-3.5 py-2 rounded-xl text-xs font-semibold capitalize border cursor-pointer"
            style={{
              backgroundColor: folder === f ? 'var(--brand-primary)' : 'var(--brand-surface)',
              borderColor: folder === f ? 'var(--brand-primary)' : 'var(--brand-border)',
              color: folder === f ? '#FFFFFF' : 'var(--brand-text)',
            }}
          >
            {f}
          </button>
        ))}
      </div>

      {loading ? (
        <SkeletonRows rows={4} />
      ) : folder === 'templates' ? (
        templates.length === 0 ? (
          <EmptyState title="No email templates yet" description="Save reusable templates for admission notices, appointment letters, fee reminders, and circulars." />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {templates.map((t) => (
              <div key={t.id} className="p-5 rounded-2xl border space-y-2" style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-border)' }}>
                <div className="text-xs font-semibold" style={{ color: 'var(--brand-primary)' }}>{t.category}</div>
                <div className="text-sm font-bold">{t.name}</div>
                <div className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>{t.subject}</div>
                <button
                  type="button"
                  onClick={() => {
                    setComposeForm((prev) => ({ ...prev, category: t.category, subject: t.subject, body: t.body }));
                    setComposeOpen(true);
                  }}
                  className="text-xs font-semibold underline cursor-pointer pt-1"
                  style={{ color: 'var(--brand-primary)' }}
                >
                  Use template
                </button>
              </div>
            ))}
          </div>
        )
      ) : items.length === 0 ? (
        <EmptyState title={`No messages in ${folder}`} description="Compose an institutional announcement, circular, or targeted notice." />
      ) : (
        <div className="space-y-3">
          {items.map((c) => (
            <div key={c.id} className="p-5 rounded-2xl border space-y-2" style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-border)' }}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold" style={{ color: 'var(--brand-primary)' }}>
                  {c.category} · {c.recipientCount} recipient{c.recipientCount === 1 ? '' : 's'} · {c.audienceLabel}
                </div>
                <div className="text-xs tabular-nums" style={{ color: 'var(--brand-text-muted)' }}>
                  {formatDate(c.sentAt || c.createdAt)}
                </div>
              </div>
              <h4 className="text-sm font-bold flex items-center gap-2">
                <Mail className="w-4 h-4 shrink-0" style={{ color: 'var(--brand-primary)' }} />
                {c.subject}
              </h4>
              <p className="text-xs leading-relaxed whitespace-pre-line break-words" style={{ color: 'var(--brand-text-muted)' }}>{c.body}</p>
              <div className="flex flex-wrap gap-3 pt-2">
                <button type="button" onClick={() => setDeliveryView(c)} className="text-xs font-semibold underline cursor-pointer" style={{ color: 'var(--brand-primary)' }}>
                  Delivery report
                </button>
                {c.folder !== 'archived' && (
                  <button type="button" onClick={() => void handleArchive(c.id)} className="inline-flex items-center gap-1 text-xs cursor-pointer" style={{ color: 'var(--brand-text-muted)' }}>
                    <Archive className="w-3.5 h-3.5" /> Archive
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Compose Modal */}
      <ModalDialog open={composeOpen} onClose={() => setComposeOpen(false)} title="Compose institutional message">
        <form onSubmit={handleSend} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <FieldLabel>Category</FieldLabel>
              <select className={inputClassName} style={inputStyle} value={composeForm.category} onChange={(e) => setComposeForm({ ...composeForm, category: e.target.value as CommunicationCategory })}>
                {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <FieldLabel>Delivery mode</FieldLabel>
              <select className={inputClassName} style={inputStyle} value={composeForm.mode} onChange={(e) => setComposeForm({ ...composeForm, mode: e.target.value as 'send' | 'draft' | 'schedule' })}>
                <option value="send">Send now (Portal Inbox)</option>
                <option value="draft">Save as Draft</option>
                <option value="schedule">Schedule message</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <FieldLabel>Audience</FieldLabel>
              <select className={inputClassName} style={inputStyle} value={composeForm.audienceType} onChange={(e) => { setComposeForm({ ...composeForm, audienceType: e.target.value as CommunicationAudienceType, audienceTarget: '' }); setPreviewCount(null); }}>
                {AUDIENCES.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
              </select>
            </div>
            {composeForm.audienceType === 'campus' && (
              <div>
                <FieldLabel>Select campus</FieldLabel>
                <select className={inputClassName} style={inputStyle} value={composeForm.audienceTarget} onChange={(e) => setComposeForm({ ...composeForm, audienceTarget: e.target.value })}>
                  <option value="">All / My campus</option>
                  {campuses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
            )}
            {composeForm.audienceType === 'class_parents' && (
              <div>
                <FieldLabel>Select class</FieldLabel>
                <select required className={inputClassName} style={inputStyle} value={composeForm.audienceTarget} onChange={(e) => setComposeForm({ ...composeForm, audienceTarget: e.target.value })}>
                  <option value="">Choose class</option>
                  {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
            )}
            {composeForm.audienceType === 'department' && (
              <div>
                <FieldLabel>Department / Position</FieldLabel>
                <input required className={inputClassName} style={inputStyle} placeholder="e.g. Registrar, Finance, Nurse" value={composeForm.audienceTarget} onChange={(e) => setComposeForm({ ...composeForm, audienceTarget: e.target.value })} />
              </div>
            )}
            {composeForm.audienceType === 'student_individual' && (
              <div>
                <FieldLabel>Student</FieldLabel>
                <select required className={inputClassName} style={inputStyle} value={composeForm.audienceTarget} onChange={(e) => setComposeForm({ ...composeForm, audienceTarget: e.target.value })}>
                  <option value="">Choose student</option>
                  {usersList.filter((u) => u.role === 'student' && u.status === 'active').map((u) => <option key={u.id} value={u.id}>{u.fullName}</option>)}
                </select>
              </div>
            )}
            {composeForm.audienceType === 'employee_individual' && (
              <div>
                <FieldLabel>Employee</FieldLabel>
                <select required className={inputClassName} style={inputStyle} value={composeForm.audienceTarget} onChange={(e) => setComposeForm({ ...composeForm, audienceTarget: e.target.value })}>
                  <option value="">Choose employee</option>
                  {usersList.filter((u) => u.role !== 'student' && u.role !== 'guardian' && u.status === 'active').map((u) => <option key={u.id} value={u.id}>{u.fullName} ({u.adminPosition || u.role})</option>)}
                </select>
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 text-xs">
            <button type="button" onClick={() => void handlePreview()} className="inline-flex items-center gap-1.5 font-semibold underline cursor-pointer" style={{ color: 'var(--brand-primary)' }}>
              <Users className="w-3.5 h-3.5" /> Preview recipients (privacy-masked)
            </button>
            {previewCount !== null && <span className="font-semibold tabular-nums">{previewCount} eligible recipient(s)</span>}
          </div>
          {previewList.length > 0 && (
            <div className="max-h-28 overflow-y-auto p-3 rounded-xl border text-xs space-y-1" style={{ borderColor: 'var(--brand-border)', backgroundColor: 'var(--brand-surface-alt)' }}>
              {previewList.map((p) => (
                <div key={p.id} className="flex justify-between gap-2">
                  <span className="truncate font-medium">{p.fullName} ({p.role})</span>
                  <span className="font-mono shrink-0" style={{ color: 'var(--brand-text-muted)' }}>{p.emailMasked}</span>
                </div>
              ))}
            </div>
          )}

          {composeForm.mode === 'schedule' && (
            <div>
              <FieldLabel required>Scheduled date &amp; time</FieldLabel>
              <input type="datetime-local" required className={inputClassName} style={inputStyle} value={composeForm.scheduledFor} onChange={(e) => setComposeForm({ ...composeForm, scheduledFor: e.target.value })} />
            </div>
          )}

          <div>
            <FieldLabel required>Subject</FieldLabel>
            <input required className={inputClassName} style={inputStyle} value={composeForm.subject} onChange={(e) => setComposeForm({ ...composeForm, subject: e.target.value })} />
          </div>
          <div>
            <FieldLabel required>Message body</FieldLabel>
            <textarea required rows={5} className={inputClassName} style={inputStyle} value={composeForm.body} onChange={(e) => setComposeForm({ ...composeForm, body: e.target.value })} />
          </div>
          <button type="submit" className="w-full py-2.5 rounded-xl text-sm font-semibold text-white cursor-pointer" style={{ backgroundColor: 'var(--brand-primary)' }}>
            {composeForm.mode === 'send' ? 'Confirm & Send' : composeForm.mode === 'schedule' ? 'Schedule Message' : 'Save Draft'}
          </button>
        </form>
      </ModalDialog>

      {/* Template Modal */}
      <ModalDialog open={templateModalOpen} onClose={() => setTemplateModalOpen(false)} title="Create communication template">
        <form onSubmit={handleSaveTemplate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <FieldLabel required>Template name</FieldLabel>
              <input required className={inputClassName} style={inputStyle} value={tplForm.name} onChange={(e) => setTplForm({ ...tplForm, name: e.target.value })} />
            </div>
            <div>
              <FieldLabel>Category</FieldLabel>
              <select className={inputClassName} style={inputStyle} value={tplForm.category} onChange={(e) => setTplForm({ ...tplForm, category: e.target.value as CommunicationCategory })}>
                {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
          </div>
          <div>
            <FieldLabel required>Default subject</FieldLabel>
            <input required className={inputClassName} style={inputStyle} value={tplForm.subject} onChange={(e) => setTplForm({ ...tplForm, subject: e.target.value })} />
          </div>
          <div>
            <FieldLabel required>Template body</FieldLabel>
            <textarea required rows={4} className={inputClassName} style={inputStyle} value={tplForm.body} onChange={(e) => setTplForm({ ...tplForm, body: e.target.value })} />
          </div>
          <button type="submit" className="w-full py-2.5 rounded-xl text-sm font-semibold text-white cursor-pointer" style={{ backgroundColor: 'var(--brand-primary)' }}>
            Save template
          </button>
        </form>
      </ModalDialog>

      {/* Delivery Report Modal */}
      <ModalDialog open={Boolean(deliveryView)} onClose={() => setDeliveryView(null)} title={`Delivery report: ${deliveryView?.subject || ''}`}>
        {deliveryView && (
          <div className="space-y-3 text-xs">
            <p style={{ color: 'var(--brand-text-muted)' }}>
              {deliveryView.recipientCount} recipient(s) · Individual addresses masked for privacy.
            </p>
            {deliveryView.deliveries.length === 0 ? (
              <p>No active recipients matched this audience when prepared.</p>
            ) : (
              <div className="divide-y" style={{ borderColor: 'var(--brand-border)' }}>
                {deliveryView.deliveries.map((d, i) => (
                  <div key={i} className="py-2 flex flex-wrap justify-between gap-2">
                    <div>
                      <span className="font-semibold">{d.recipientName}</span>{' '}
                      <span className="font-mono" style={{ color: 'var(--brand-text-muted)' }}>({d.recipientEmailMasked})</span>
                    </div>
                    <div className="text-right">
                      <span className="font-semibold">{d.portalStatus}</span> ·{' '}
                      <span style={{ color: 'var(--brand-text-muted)' }}>{d.externalEmailStatus}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </ModalDialog>
    </div>
  );
};
