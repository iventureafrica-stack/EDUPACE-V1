import React, { useCallback, useEffect, useState } from 'react';
import { Archive, Download, Inbox, Mail, PenSquare, Search, Send } from 'lucide-react';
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
import { FileDropzone, type UploadedItem } from '../FileDropzone';
import { apiRequest, downloadAuthorizedFile } from '../../lib/api';
import { formatDate } from '../../lib/format';
import type { FileRecord, InboxMessage, UserProfile } from '../../types';

interface AllowedContact {
  id: string;
  fullName: string;
  role: string;
  label: string;
}

interface MessageWithFiles extends InboxMessage {
  files: FileRecord[];
}

interface StudentInboxTabProps {
  user: UserProfile;
  initialRecipientId?: string;
  initialSubject?: string;
  onClearInitialCompose?: () => void;
  onUnreadChange: () => Promise<void>;
  onFeedback: (fb: { type: 'success' | 'error'; text: string }) => void;
}

type FolderId = 'inbox' | 'unread' | 'sent' | 'drafts' | 'archived';

export const StudentInboxTab: React.FC<StudentInboxTabProps> = ({
  user,
  initialRecipientId,
  initialSubject,
  onClearInitialCompose,
  onUnreadChange,
  onFeedback,
}) => {
  const [messages, setMessages] = useState<MessageWithFiles[]>([]);
  const [contacts, setContacts] = useState<AllowedContact[]>([]);
  const [loading, setLoading] = useState(true);
  const [folder, setFolder] = useState<FolderId>('inbox');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<MessageWithFiles | null>(null);
  const [composeOpen, setComposeOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [files, setFiles] = useState<UploadedItem[]>([]);
  const [composeForm, setComposeForm] = useState({
    recipientId: '',
    subject: '',
    body: '',
    threadId: '',
  });

  const loadInbox = useCallback(async () => {
    setLoading(true);
    try {
      const [msgRes, contactRes] = await Promise.all([
        apiRequest<{ messages: MessageWithFiles[] }>('/api/messages'),
        apiRequest<{ contacts: AllowedContact[] }>('/api/messages/contacts'),
      ]);
      setMessages(msgRes.messages);
      setContacts(contactRes.contacts);
    } catch (err) {
      onFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Unable to load school inbox.' });
    } finally {
      setLoading(false);
    }
  }, [onFeedback]);

  useEffect(() => {
    void loadInbox();
  }, [loadInbox]);

  useEffect(() => {
    if (initialRecipientId) {
      setComposeForm({
        recipientId: initialRecipientId,
        subject: initialSubject ? `Question about ${initialSubject}` : '',
        body: '',
        threadId: '',
      });
      setComposeOpen(true);
      onClearInitialCompose?.();
    }
  }, [initialRecipientId, initialSubject, onClearInitialCompose]);

  const handleOpenMessage = async (msg: MessageWithFiles) => {
    setSelected(msg);
    if (msg.recipientId === user.id && !msg.readByRecipient && !msg.isDraft) {
      try {
        await apiRequest(`/api/messages/${encodeURIComponent(msg.id)}`, {
          method: 'PATCH',
          body: JSON.stringify({ markRead: true }),
        });
        setMessages((prev) =>
          prev.map((m) => (m.id === msg.id ? { ...m, readByRecipient: true } : m)),
        );
        await onUnreadChange();
      } catch {
        // Non-blocking read mark
      }
    }
  };

  const handleArchiveToggle = async (msg: MessageWithFiles) => {
    const isArchived =
      msg.recipientId === user.id ? Boolean(msg.archivedByRecipient) : Boolean(msg.archivedBySender);
    try {
      await apiRequest(`/api/messages/${encodeURIComponent(msg.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ archive: !isArchived }),
      });
      setSelected(null);
      await loadInbox();
      onFeedback({ type: 'success', text: isArchived ? 'Message restored.' : 'Message archived.' });
    } catch (err) {
      onFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Unable to update message.' });
    }
  };

  const handleSend = async (isDraft: boolean) => {
    if (!composeForm.subject.trim() || !composeForm.body.trim()) {
      onFeedback({ type: 'error', text: 'Subject and message body are required.' });
      return;
    }
    if (!isDraft && !composeForm.recipientId) {
      onFeedback({ type: 'error', text: 'Choose an authorized recipient.' });
      return;
    }
    setSending(true);
    try {
      await apiRequest('/api/messages', {
        method: 'POST',
        body: JSON.stringify({
          recipientId: composeForm.recipientId,
          subject: composeForm.subject.trim(),
          body: composeForm.body.trim(),
          threadId: composeForm.threadId || undefined,
          isDraft,
          fileIds: files.map((f) => f.id),
        }),
      });
      setComposeOpen(false);
      setFiles([]);
      setComposeForm({ recipientId: '', subject: '', body: '', threadId: '' });
      onFeedback({
        type: 'success',
        text: isDraft ? 'Saved to Drafts.' : 'Internal school message delivered.',
      });
      await loadInbox();
    } catch (err) {
      onFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Message could not be sent.' });
    } finally {
      setSending(false);
    }
  };

  const openReply = (msg: MessageWithFiles) => {
    const replyTo = msg.senderId === user.id ? msg.recipientId : msg.senderId;
    setComposeForm({
      recipientId: replyTo,
      subject: msg.subject.startsWith('Re:') ? msg.subject : `Re: ${msg.subject}`,
      body: '',
      threadId: msg.threadId,
    });
    setComposeOpen(true);
  };

  const q = search.trim().toLowerCase();
  const filtered = messages.filter((m) => {
    const isIncoming = m.recipientId === user.id && !m.isDraft;
    const isSent = m.senderId === user.id && !m.isDraft;
    const isArchived =
      m.recipientId === user.id ? Boolean(m.archivedByRecipient) : Boolean(m.archivedBySender);

    if (folder === 'drafts' && !m.isDraft) return false;
    if (folder === 'archived' && !isArchived) return false;
    if (folder === 'inbox' && (!isIncoming || isArchived)) return false;
    if (folder === 'unread' && (!isIncoming || m.readByRecipient || isArchived)) return false;
    if (folder === 'sent' && (!isSent || isArchived)) return false;

    if (q) {
      return (
        m.subject.toLowerCase().includes(q) ||
        m.body.toLowerCase().includes(q) ||
        m.senderName.toLowerCase().includes(q) ||
        m.recipientName.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const folders: { id: FolderId; label: string }[] = [
    { id: 'inbox', label: 'Inbox' },
    { id: 'unread', label: 'Unread' },
    { id: 'sent', label: 'Sent' },
    { id: 'drafts', label: 'Drafts' },
    { id: 'archived', label: 'Archived' },
  ];

  return (
    <div className="space-y-6 min-w-0">
      <SectionHeader
        title="School inbox"
        subtitle="Protected internal messaging with your assigned teachers, supervisors, and authorized school support staff."
        action={
          <button
            type="button"
            onClick={() => {
              setComposeForm({
                recipientId: contacts[0]?.id || '',
                subject: '',
                body: '',
                threadId: '',
              });
              setComposeOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer"
            style={{ backgroundColor: 'var(--brand-primary)' }}
          >
            <PenSquare className="w-4 h-4" />
            Compose message
          </button>
        }
      />

      <InlineAlert
        type="info"
        message="For student safety, messaging is restricted strictly to your assigned teachers, supervisors, and designated school administrators. Student-to-student and external email sending are disabled; external email notifications are pending SMTP configuration."
      />

      <div className="grid grid-cols-1 lg:grid-cols-[220px_1fr] gap-5 items-start min-w-0">
        {/* Folders */}
        <div
          className="p-3 rounded-2xl flex flex-row lg:flex-col flex-wrap gap-1"
          style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}
        >
          {folders.map((f) => {
            const active = folder === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  setFolder(f.id);
                  setSelected(null);
                }}
                className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold cursor-pointer text-left"
                style={{
                  backgroundColor: active ? 'var(--brand-primary-soft)' : 'transparent',
                  color: active ? 'var(--brand-primary)' : 'var(--brand-text)',
                }}
              >
                <Inbox className="w-3.5 h-3.5 shrink-0" />
                {f.label}
              </button>
            );
          })}
        </div>

        {/* Message List & Reader */}
        <div className="space-y-4 min-w-0">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2" style={{ color: 'var(--brand-text-muted)' }} />
            <input
              className={`${inputClassName} pl-10`}
              style={inputStyle}
              placeholder="Search subjects, senders, or message text…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          {loading ? (
            <SkeletonRows rows={3} />
          ) : selected ? (
            <article
              className="p-5 sm:p-6 rounded-2xl space-y-4 min-w-0"
              style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}
            >
              <div className="flex flex-wrap items-start justify-between gap-3 border-b pb-4" style={{ borderColor: 'var(--brand-border)' }}>
                <div className="space-y-1 min-w-0">
                  <button
                    type="button"
                    onClick={() => setSelected(null)}
                    className="text-xs font-semibold underline cursor-pointer mb-1 block"
                    style={{ color: 'var(--brand-primary)' }}
                  >
                    Back to {folder}
                  </button>
                  <h3 className="text-base font-bold break-words" style={{ color: 'var(--brand-text)' }}>
                    {selected.subject}
                  </h3>
                  <div className="text-xs" style={{ color: 'var(--brand-text-muted)' }}>
                    From <strong>{selected.senderName}</strong> to <strong>{selected.recipientName}</strong> ·{' '}
                    {formatDate(selected.createdAt)} · {selected.category}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {!selected.isDraft && (
                    <button
                      type="button"
                      onClick={() => openReply(selected)}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white cursor-pointer"
                      style={{ backgroundColor: 'var(--brand-primary)' }}
                    >
                      Reply
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleArchiveToggle(selected)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer"
                    style={{ borderColor: 'var(--brand-border)', color: 'var(--brand-text)' }}
                  >
                    <Archive className="w-3.5 h-3.5" />
                    Archive
                  </button>
                </div>
              </div>
              <p className="text-sm whitespace-pre-wrap break-words leading-relaxed" style={{ color: 'var(--brand-text)' }}>
                {selected.body}
              </p>
              {selected.files && selected.files.length > 0 && (
                <div className="pt-3 border-t space-y-2" style={{ borderColor: 'var(--brand-border)' }}>
                  <div className="text-xs font-semibold" style={{ color: 'var(--brand-text-muted)' }}>
                    Attachments
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {selected.files.map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => void downloadAuthorizedFile(f.id, f.originalName)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer"
                        style={{ borderColor: 'var(--brand-border)', color: 'var(--brand-primary)' }}
                      >
                        <Download className="w-3.5 h-3.5" />
                        {f.originalName}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </article>
          ) : filtered.length === 0 ? (
            <EmptyState
              title={`No messages in ${folder}`}
              description="Messages, feedback, announcements, assessment notifications, and submission confirmations appear here."
            />
          ) : (
            <div
              className="rounded-2xl divide-y overflow-hidden"
              style={{
                backgroundColor: 'var(--brand-surface)',
                border: '1px solid var(--brand-border)',
                borderColor: 'var(--brand-border)',
              }}
            >
              {filtered.map((msg) => {
                const isUnread = msg.recipientId === user.id && !msg.readByRecipient && !msg.isDraft;
                return (
                  <button
                    key={msg.id}
                    type="button"
                    onClick={() => void handleOpenMessage(msg)}
                    className="w-full p-4 text-left flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-black/[0.02] cursor-pointer min-w-0"
                    style={isUnread ? { backgroundColor: 'var(--brand-primary-soft)' } : undefined}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2 text-xs">
                        <Mail className="w-3.5 h-3.5 shrink-0" style={{ color: isUnread ? 'var(--brand-primary)' : 'var(--brand-text-muted)' }} />
                        <span className={isUnread ? 'font-bold' : 'font-medium'} style={{ color: 'var(--brand-text)' }}>
                          {folder === 'sent' ? `To: ${msg.recipientName}` : msg.senderName}
                        </span>
                        <span className="capitalize" style={{ color: 'var(--brand-text-muted)' }}>
                          · {msg.category}
                        </span>
                      </div>
                      <div className={`text-sm break-words ${isUnread ? 'font-bold' : 'font-semibold'}`} style={{ color: 'var(--brand-text)' }}>
                        {msg.subject}
                      </div>
                      <div className="text-xs truncate" style={{ color: 'var(--brand-text-muted)' }}>
                        {msg.body}
                      </div>
                    </div>
                    <span className="text-[11px] tabular-nums shrink-0" style={{ color: 'var(--brand-text-muted)' }}>
                      {formatDate(msg.createdAt)}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <ModalDialog
        open={composeOpen}
        onClose={() => setComposeOpen(false)}
        title="New school message"
        subtitle="Recipient list is restricted to your assigned teachers, supervisors, and authorized school administrators."
      >
        <div className="space-y-4">
          <div>
            <FieldLabel required>Authorized recipient</FieldLabel>
            <select
              className={inputClassName}
              style={inputStyle}
              value={composeForm.recipientId}
              onChange={(e) => setComposeForm({ ...composeForm, recipientId: e.target.value })}
            >
              <option value="">Select recipient…</option>
              {contacts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.fullName} — {c.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <FieldLabel required>Subject</FieldLabel>
            <input
              className={inputClassName}
              style={inputStyle}
              value={composeForm.subject}
              onChange={(e) => setComposeForm({ ...composeForm, subject: e.target.value })}
            />
          </div>
          <div>
            <FieldLabel required>Message</FieldLabel>
            <textarea
              rows={4}
              className={inputClassName}
              style={inputStyle}
              value={composeForm.body}
              onChange={(e) => setComposeForm({ ...composeForm, body: e.target.value })}
            />
          </div>
          <FileDropzone
            category="message_attachment"
            label="Attach files (optional)"
            uploadedFiles={files}
            onFilesChange={setFiles}
          />
          <div className="flex flex-wrap gap-2 pt-2">
            <button
              type="button"
              disabled={sending}
              onClick={() => void handleSend(true)}
              className="flex-1 py-2.5 rounded-lg text-xs font-semibold border cursor-pointer disabled:opacity-60"
              style={{ borderColor: 'var(--brand-border)', color: 'var(--brand-text)' }}
            >
              Save draft
            </button>
            <button
              type="button"
              disabled={sending}
              onClick={() => void handleSend(false)}
              className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 rounded-lg text-xs font-semibold text-white cursor-pointer disabled:opacity-60"
              style={{ backgroundColor: 'var(--brand-primary)' }}
            >
              <Send className="w-3.5 h-3.5" />
              {sending ? 'Sending…' : 'Send message'}
            </button>
          </div>
        </div>
      </ModalDialog>
    </div>
  );
};
