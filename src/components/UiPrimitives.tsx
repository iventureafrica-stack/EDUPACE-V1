import React from 'react';
import { AlertCircle, CheckCircle2, Inbox, X } from 'lucide-react';

export const EmptyState: React.FC<{
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ title, description, action }) => (
  <div
    className="flex flex-col items-center justify-center text-center py-12 px-6 rounded-xl"
    style={{
      backgroundColor: 'var(--brand-surface)',
      border: '1px solid var(--brand-border)',
    }}
  >
    <div
      className="w-11 h-11 rounded-lg flex items-center justify-center mb-4"
      style={{ backgroundColor: 'var(--brand-primary-soft)', color: 'var(--brand-primary)' }}
    >
      <Inbox className="w-5 h-5" />
    </div>
    <h3 className="text-base font-semibold mb-1.5" style={{ color: 'var(--brand-text)' }}>
      {title}
    </h3>
    <p className="text-sm max-w-md mb-5 leading-relaxed" style={{ color: 'var(--brand-text-muted)' }}>
      {description}
    </p>
    {action}
  </div>
);

export const SkeletonRows: React.FC<{ rows?: number }> = ({ rows = 4 }) => (
  <div className="space-y-3" aria-busy="true" aria-label="Loading records">
    {Array.from({ length: rows }).map((_, i) => (
      <div
        key={i}
        className="h-11 rounded-lg animate-skeleton"
        style={{ backgroundColor: 'var(--brand-surface-alt)' }}
      />
    ))}
  </div>
);

export const InlineAlert: React.FC<{
  type: 'error' | 'success' | 'info';
  message: string;
  onDismiss?: () => void;
}> = ({ type, message, onDismiss }) => {
  const styles =
    type === 'error'
      ? { bg: '#FEF2F2', border: '#FECACA', text: '#991B1B', Icon: AlertCircle }
      : type === 'success'
        ? { bg: '#F0FDF4', border: '#BBF7D0', text: '#166534', Icon: CheckCircle2 }
        : { bg: 'var(--brand-primary-soft)', border: 'var(--brand-primary-border)', text: 'var(--brand-primary-deep)', Icon: AlertCircle };
  const Icon = styles.Icon;
  return (
    <div
      role="alert"
      className="flex items-start gap-2.5 px-4 py-3 rounded-lg text-sm"
      style={{ backgroundColor: styles.bg, border: `1px solid ${styles.border}`, color: styles.text }}
    >
      <Icon className="w-4 h-4 mt-0.5 shrink-0" />
      <span className="flex-1 leading-snug">{message}</span>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className="p-0.5 rounded hover:bg-black/5 cursor-pointer"
          aria-label="Dismiss message"
        >
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );
};

export const SectionHeader: React.FC<{
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}> = ({ title, subtitle, action }) => (
  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 mb-6 border-b min-w-0" style={{ borderColor: 'var(--brand-border)' }}>
    <div className="min-w-0">
      <h2 className="text-xl font-bold tracking-tight break-words" style={{ color: 'var(--brand-text)' }}>
        {title}
      </h2>
      {subtitle && (
        <p className="text-sm mt-1 break-words" style={{ color: 'var(--brand-text-muted)' }}>
          {subtitle}
        </p>
      )}
    </div>
    {action && <div className="shrink-0 max-w-full">{action}</div>}
  </div>
);

export const MetricTile: React.FC<{
  label: string;
  value: string | number;
  detail?: string;
}> = ({ label, value, detail }) => (
  <div
    className="p-4 sm:p-5 rounded-xl min-w-0"
    style={{
      backgroundColor: 'var(--brand-surface)',
      border: '1px solid var(--brand-border)',
    }}
  >
    <div className="text-xs font-medium mb-2 break-words" style={{ color: 'var(--brand-text-muted)' }}>
      {label}
    </div>
    <div className="text-lg sm:text-2xl font-bold tabular-nums tracking-tight break-words" style={{ color: 'var(--brand-text)' }}>
      {value}
    </div>
    {detail && (
      <div className="text-xs mt-1.5 break-words" style={{ color: 'var(--brand-text-muted)' }}>
        {detail}
      </div>
    )}
  </div>
);

export const ModalDialog: React.FC<{
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  maxWidth?: string;
}> = ({ open, title, subtitle, onClose, children, maxWidth = 'max-w-xl' }) => {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className={`w-full ${maxWidth} max-h-[90vh] overflow-y-auto rounded-2xl p-6 animate-page-enter`}
        style={{
          backgroundColor: 'var(--brand-surface)',
          border: '1px solid var(--brand-border)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 pb-4 mb-5 border-b" style={{ borderColor: 'var(--brand-border)' }}>
          <div>
            <h3 className="text-lg font-bold" style={{ color: 'var(--brand-text)' }}>
              {title}
            </h3>
            {subtitle && (
              <p className="text-xs mt-1" style={{ color: 'var(--brand-text-muted)' }}>
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-black/5 cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" style={{ color: 'var(--brand-text-muted)' }} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
};

export const FieldLabel: React.FC<{ htmlFor?: string; children: React.ReactNode; required?: boolean }> = ({
  htmlFor,
  children,
  required,
}) => (
  <label
    htmlFor={htmlFor}
    className="block text-xs font-semibold mb-1.5"
    style={{ color: 'var(--brand-text)' }}
  >
    {children}
    {required ? <span className="text-red-700 ml-0.5">*</span> : null}
  </label>
);

export const inputClassName =
  'w-full px-3.5 py-2.5 text-sm rounded-lg border transition-colors bg-white text-slate-900 placeholder:text-slate-400';

export const inputStyle: React.CSSProperties = {
  borderColor: 'var(--brand-border)',
  backgroundColor: 'var(--brand-surface)',
  color: 'var(--brand-text)',
};
