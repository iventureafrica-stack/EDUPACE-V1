import React, { useCallback, useEffect, useState } from 'react';
import { Archive, Download, Mail, Plus, Search, Send } from 'lucide-react';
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
import { apiRequest, downloadAuthorizedFile } from '../../lib/api';
import { formatDate } from '../../lib/format';
import type { FileRecord } from '../../types';

interface MessageContact {
  id: string;
  fullName: string;
  role: string;
  label: string;
}

interface InboxMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderRole: string;
  recipientId: string;
  recipientName: string;
  subject: string;
  body: string;
  category: string;
  isDraft: boolean;
  readByRecipient: boolean;
  archivedByRecipient?: boolean;
  archivedBySender?: boolean;
  createdAt: string;
  files?: FileRecord[];
}

interface GuardianInboxTabProps {
  userId: string;
  onUnreadChange: () => Promise<void>;
}

type Folder = 'inbox' | 'unread' | 'sent' | 'drafts' | 'archived';

export const GuardianInboxTab: React.FC<GuardianInboxTabProps> = ({ userId, onUnreadChange }) => {
  const [folder, setFolder] = useState<Folder>('inbox');
  const [search, setSearch] = useState('');
  const [messages, setMessages] = useState<InboxMessage[]>([]);
  const [contacts, setContacts] = useState<MessageContact[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [composeOpen, setComposeOpen] = useState(false);
  const [attachments, setAttachments] = useState<UploadedItem[]>([]);
  const [compose, setCompose] = useState({ recipientId: '', subject: '', body: '', category: 'message' });
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadInbox = useCallback(async () => {
    try {
      const [mRes, cRes] = await Promise.all([
        apiRequest<{ messages: InboxMessage[] }>('/api/messages'),
        apiRequest<{ contacts: MessageContact[] }>('/api/guardian/messages/contacts'),
      ]);
      setMessages(mRes.messages);
      setContacts(cRes.contacts);
      if (cRes.contacts.length > 0 && !compose.recipientId) {
        setCompose((prev) => ({ ...prev, recipientId: cRes.contacts[0].id }));
      }
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Unable to load School Inbox.' });
    }
  }, [compose.recipientId]);

  useEffect(() => {
    void loadInbox();
  }, [loadInbox]);

  const filtered = messages.filter((m) => {
    const isIncoming = m.recipientId === userId;
    const isOutgoing = m.senderId === userId;
    const archived = isIncoming ? Boolean(m.archivedByRecipient) : Boolean(m.archivedBySender);
    if (folder === 'inbox' && (!isIncoming || m.isDraft || archived)) return false;
    if (folder === 'unread' && (!isIncoming || m.isDraft || m.readByRecipient || archived)) return false;
    if (folder === 'sent' && (!isOutgoing || m.isDraft || archived)) return false;
    if (folder === 'drafts' && (!isOutgoing || !m.isDraft)) return false;
    if (folder === 'archived' && !archived) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        m.subject.toLowerCase().includes(q) ||
        m.body.toLowerCase().includes(q) ||
        m.senderName.toLowerCase().includes(q) ||
        m.recipientName.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const selected = filtered.find((m) => m.id === selectedId) || filtered[0] || null;

  const markRead = async (m: InboxMessage) => {
    setSelectedId(m.id);
    if (m.recipientId === userId && !m.readByRecipient) {
      try {
        await apiRequest(`/api/messages/${encodeURIComponent(m.id)}`, {
          method: 'PATCH',
          body: JSON.stringify({ markRead: true }),
        });
        await loadInbox();
        await onUnreadChange();
      } catch {
        // Non-blocking
      }
    }
  };

  const toggleArchive = async (m: InboxMessage) => {
    const currentlyArchived = m.recipientId === userId ? Boolean(m.archivedByRecipient) : Boolean(m.archivedBySender);
    try {
      await apiRequest(`/api/messages/${encodeURIComponent(m.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ archive: !currentlyArchived }),
      });
      await loadInbox();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Unable to update message.' });
    }
  };

  const sendMessage = async (isDraft: boolean) => {
    setSending(true);
    setFeedback(null);
    try {
      await apiRequest('/api/messages', {
        method: 'POST',
        body: JSON.stringify({
          ...compose,
          isDraft,
          fileIds: attachments.map((f) => f.id),
        }),
      });
      setComposeOpen(false);
      setAttachments([]);
      setCompose({ recipientId: contacts[0]?.id || '', subject: '', body: '', category: 'message' });
      setFeedback({
        type: 'success',
        text: isDraft ? 'Saved to Drafts.' : 'Message delivered inside the School Inbox.',
      });
      await loadInbox();
      await onUnreadChange();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Message failed.' });
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-[21px]">
      <SectionHeader
        title="School Inbox"
        subtitle="Communicate strictly with your verified children’s assigned teachers, finance officers, and school administration."
        action={
          <button
            type="button"
            onClick={() => setComposeOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-white cursor-pointer min-h-[40px]"
            style={{ backgroundColor: 'var(--brand-primary)' }}
          >
            <Plus className="w-4 h-4" />
            New message
          </button>
        }
      />

      <InlineAlert
        type="info"
        message="Messages are delivered securely in-app. External email forwarding (SMTP) is pending environment configuration."
      />

      {feedback && (
        <InlineAlert type={feedback.type} message={feedback.text} onDismiss={() => setFeedback(null)} />
      )}

      {/* Folder + Search Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {(['inbox', 'unread', 'sent', 'drafts', 'archived'] as Folder[]).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => {
                setFolder(f);
                setSelectedId(null);
              }}
              className="px-3.5 py-2 rounded-xl border text-xs font-semibold capitalize cursor-pointer min-h-[40px]"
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
        <div className="relative w-full md:w-64">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--brand-text-muted)' }} />
          <input
            aria-label="Search messages"
            className={`${inputClassName} pl-9`}
            style={inputStyle}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search messages…"
          />
        </div>
      </div>

      {/* Golden Ratio Split */}
      {filtered.length === 0 ? (
        <EmptyState
          title={`No messages in ${folder}`}
          description="Authorized teachers, finance officers, and administrators can message you here."
        />
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-[1fr_1.618fr] gap-[21px] items-start">
          <div
            className="rounded-2xl border divide-y overflow-hidden"
            style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-border)' }}
          >
            {filtered.map((m) => {
              const active = selected?.id === m.id;
              const unread = m.recipientId === userId && !m.readByRecipient;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => void markRead(m)}
                  className="w-full p-4 text-left hover:bg-black/[0.02] cursor-pointer transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--brand-primary-soft)' : 'transparent',
                  }}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className={unread ? 'font-bold' : 'font-medium'} style={{ color: 'var(--brand-primary-deep)' }}>
                      {m.senderId === userId ? `To: ${m.recipientName}` : m.senderName}
                    </span>
                    <span className="tabular-nums shrink-0" style={{ color: 'var(--brand-text-muted)' }}>
                      {formatDate(m.createdAt)}
                    </span>
                  </div>
                  <div className={`text-sm mt-1 truncate ${unread ? 'font-bold' : 'font-semibold'}`} style={{ color: 'var(--brand-text)' }}>
                    {m.subject}
                  </div>
                  <div className="text-xs mt-0.5 truncate" style={{ color: 'var(--brand-text-muted)' }}>
                    {m.body}
                  </div>
                </button>
              );
            })}
          </div>

          {selected && (
            <div
              className="p-5 sm:p-[34px] rounded-2xl border space-y-[21px]"
              style={{ backgroundColor: 'var(--brand-surface)', borderColor: 'var(--brand-border)' }}
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b" style={{ borderColor: 'var(--brand-border)' }}>
                <div className="min-w-0">
                  <div className="text-xs font-semibold capitalize" style={{ color: 'var(--brand-primary)' }}>
                    {selected.category} · {formatDate(selected.createdAt)}
                  </div>
                  <h3 className="text-lg font-bold mt-1 break-words" style={{ color: 'var(--brand-text)' }}>
                    {selected.subject}
                  </h3>
                  <div className="text-xs mt-1" style={{ color: 'var(--brand-text-muted)' }}>
                    From <strong>{selected.senderName}</strong> to <strong>{selected.recipientName}</strong>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void toggleArchive(selected)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold cursor-pointer shrink-0 min-h-[40px]"
                  style={{ borderColor: 'var(--brand-border)', color: 'var(--brand-text)' }}
                >
                  <Archive className="w-3.5 h-3.5" />
                  Archive
                </button>
              </div>
              <p className="text-sm leading-relaxed whitespace-pre-line break-words" style={{ color: 'var(--brand-text)' }}>
                {selected.body}
              </p>
              {selected.files && selected.files.length > 0 && (
                <div className="pt-3 border-t space-y-2" style={{ borderColor: 'var(--brand-border)' }}>
                  <div className="text-xs font-bold" style={{ color: 'var(--brand-text-muted)' }}>
                    Attachments
                  </div>
                  <div className="flex flex-wrap gap-3">
                    {selected.files.map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => void downloadAuthorizedFile(f.id, f.originalName)}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold underline cursor-pointer"
                        style={{ color: 'var(--brand-primary)' }}
                      >
                        <Download className="w-3.5 h-3.5" />
                        {f.originalName}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {selected.senderId !== userId && contacts.some((c) => c.id === selected.senderId) && (
                <button
                  type="button"
                  onClick={() => {
                    setCompose({
                      recipientId: selected.senderId,
                      subject: selected.subject.startsWith('Re:') ? selected.subject : `Re: ${selected.subject}`,
                      body: '',
                      category: selected.category,
                    });
                    setComposeOpen(true);
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold text-white cursor-pointer min-h-[40px]"
                  style={{ backgroundColor: 'var(--brand-primary)' }}
                >
                  <Mail className="w-4 h-4" />
                  Reply
                </button>
              )}
            </div>
          )}
        </div>
      )}

      <ModalDialog
        open={composeOpen}
        onClose={() => setComposeOpen(false)}
        title="Compose authorized message"
        subtitle="Only your verified children’s assigned teachers, finance officers, and school administrators appear."
      >
        <div className="space-y-4">
          <div>
            <FieldLabel htmlFor="msg-to" required>Recipient</FieldLabel>
            <select
              id="msg-to"
              className={inputClassName}
              style={inputStyle}
              value={compose.recipientId}
              onChange={(e) => setCompose({ ...compose, recipientId: e.target.value })}
            >
              {contacts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.fullName} — {c.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <FieldLabel htmlFor="msg-subj" required>Subject</FieldLabel>
            <input
              id="msg-subj"
              className={inputClassName}
              style={inputStyle}
              value={compose.subject}
              onChange={(e) => setCompose({ ...compose, subject: e.target.value })}
            />
          </div>
          <div>
            <FieldLabel htmlFor="msg-body" required>Message</FieldLabel>
            <textarea
              id="msg-body"
              rows={5}
              className={inputClassName}
              style={inputStyle}
              value={compose.body}
              onChange={(e) => setCompose({ ...compose, body: e.target.value })}
            />
          </div>
          <FileDropzone
            category="message_attachment"
            label="Attachments (optional)"
            uploadedFiles={attachments}
            onFilesChange={setAttachments}
          />
          <div className="flex flex-wrap justify-end gap-3 pt-2">
            <button
              type="button"
              disabled={sending}
              onClick={() => void sendMessage(true)}
              className="px-4 py-2.5 rounded-xl border text-sm font-semibold cursor-pointer min-h-[44px]"
              style={{ borderColor: 'var(--brand-border)', color: 'var(--brand-text)' }}
            >
              Save draft
            </button>
            <button
              type="button"
              disabled={sending || !compose.recipientId || !compose.subject.trim() || !compose.body.trim()}
              onClick={() => void sendMessage(false)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold text-white cursor-pointer disabled:opacity-60 min-h-[44px]"
              style={{ backgroundColor: 'var(--brand-primary)' }}
            >
              <Send className="w-4 h-4" />
              {sending ? 'Sending…' : 'Send message'}
            </button>
          </div>
        </div>
      </ModalDialog>
    </div>
  );
};
