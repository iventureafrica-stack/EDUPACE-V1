import React, { useState } from 'react';
import { CheckCircle2, Lock, ShieldAlert } from 'lucide-react';
import { FieldLabel, InlineAlert, SectionHeader, inputClassName, inputStyle } from '../UiPrimitives';
import { apiRequest } from '../../lib/api';

interface StudentSafeguardingTabProps {
  institutionName: string;
}

export const StudentSafeguardingTab: React.FC<StudentSafeguardingTabProps> = ({ institutionName }) => {
  const [category, setCategory] = useState<'Safety' | 'Wellbeing' | 'Bullying' | 'Privacy' | 'Other'>('Wellbeing');
  const [urgency, setUrgency] = useState<'Normal' | 'Urgent'>('Normal');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reference, setReference] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await apiRequest<{ ok: boolean; reference: string; message: string }>(
        '/api/safeguarding/student-report',
        {
          method: 'POST',
          body: JSON.stringify({ category, urgency, message: message.trim() }),
        },
      );
      setReference(res.reference);
      setMessage('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send safeguarding message.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl min-w-0">
      <SectionHeader
        title="Confidential help & safeguarding"
        subtitle={`Speak safely with designated safeguarding personnel at ${institutionName}.`}
      />

      {error && <InlineAlert type="error" message={error} onDismiss={() => setError(null)} />}

      {reference && (
        <div
          className="p-5 rounded-2xl flex items-start gap-3"
          style={{
            backgroundColor: 'var(--brand-primary-soft)',
            border: '1px solid var(--brand-border)',
            color: 'var(--brand-primary-deep)',
          }}
        >
          <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
          <div className="text-sm space-y-1">
            <div className="font-bold">Message received confidentially</div>
            <p>
              Reference ID: <span className="font-mono font-semibold">{reference}</span>. Only the designated safeguarding officers (Head Teacher / Deputy Head Teacher) can open the contents of your message.
            </p>
          </div>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="p-5 sm:p-6 rounded-2xl space-y-5"
        style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}
      >
        <div className="flex items-center gap-2 text-sm font-bold" style={{ color: 'var(--brand-text)' }}>
          <ShieldAlert className="w-4 h-4" style={{ color: 'var(--brand-primary)' }} />
          Send a confidential message
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <FieldLabel required>Topic</FieldLabel>
            <select
              className={inputClassName}
              style={inputStyle}
              value={category}
              onChange={(e) => setCategory(e.target.value as any)}
            >
              <option value="Wellbeing">Personal wellbeing</option>
              <option value="Safety">Safety concern</option>
              <option value="Bullying">Bullying or harassment</option>
              <option value="Privacy">Privacy or account concern</option>
              <option value="Other">Other confidential matter</option>
            </select>
          </div>
          <div>
            <FieldLabel required>Urgency</FieldLabel>
            <select
              className={inputClassName}
              style={inputStyle}
              value={urgency}
              onChange={(e) => setUrgency(e.target.value as 'Normal' | 'Urgent')}
            >
              <option value="Normal">Normal</option>
              <option value="Urgent">Urgent — please review promptly</option>
            </select>
          </div>
        </div>
        <div>
          <FieldLabel required>How can our safeguarding team help?</FieldLabel>
          <textarea
            required
            rows={5}
            className={inputClassName}
            style={inputStyle}
            placeholder="Share only what you feel comfortable sharing."
            value={message}
            onChange={(e) => setMessage(e.target.value)}
          />
        </div>
        <button
          type="submit"
          disabled={submitting || !message.trim()}
          className="px-6 py-2.5 rounded-lg text-sm font-semibold text-white cursor-pointer disabled:opacity-50"
          style={{ backgroundColor: 'var(--brand-primary)' }}
        >
          {submitting ? 'Sending confidentially…' : 'Send to designated safeguarding team'}
        </button>
      </form>

      <section
        className="p-5 sm:p-6 rounded-2xl space-y-3 text-xs"
        style={{ backgroundColor: 'var(--brand-surface)', border: '1px solid var(--brand-border)' }}
      >
        <div className="flex items-center gap-2 text-sm font-bold" style={{ color: 'var(--brand-text)' }}>
          <Lock className="w-4 h-4" style={{ color: 'var(--brand-primary)' }} />
          How your privacy is protected
        </div>
        <ul className="list-disc pl-5 space-y-1.5" style={{ color: 'var(--brand-text-muted)' }}>
          <li>Raw safeguarding messages are restricted to your school’s designated Head Teacher and Deputy Head Teacher. General dashboards only show anonymized summaries.</li>
          <li>Your personal identification documents are stored privately and restricted to authorized verification officers.</li>
          <li>Your private study notebook is visible only to you unless you explicitly share a specific entry with your assigned teacher.</li>
          <li>Internal messaging never allows unapproved external email addresses or student-to-student messaging.</li>
        </ul>
      </section>
    </div>
  );
};
