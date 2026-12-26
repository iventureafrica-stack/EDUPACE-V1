import React, { useId, useState } from 'react';
import { ChevronDown } from 'lucide-react';

interface AccordionPanelProps {
  title: string;
  subtitle?: string;
  meta?: string;
  defaultOpen?: boolean;
  icon?: React.ReactNode;
  children: React.ReactNode;
}

export const AccordionPanel: React.FC<AccordionPanelProps> = ({
  title,
  subtitle,
  meta,
  defaultOpen = false,
  icon,
  children,
}) => {
  const [open, setOpen] = useState(defaultOpen);
  const panelId = useId();
  const triggerId = useId();

  return (
    <div
      className="rounded-2xl border overflow-hidden"
      style={{
        backgroundColor: 'var(--brand-surface)',
        borderColor: open ? 'var(--brand-primary-border)' : 'var(--brand-border)',
      }}
    >
      <button
        id={triggerId}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((prev) => !prev)}
        className="w-full px-5 sm:px-[21px] py-4 sm:py-[21px] flex items-center justify-between gap-4 text-left cursor-pointer hover:bg-black/[0.02] transition-colors min-w-0 min-h-[44px]"
      >
        <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
          {icon && (
            <span
              className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'var(--brand-primary-soft)',
                color: 'var(--brand-primary)',
              }}
            >
              {icon}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <div className="text-sm sm:text-base font-bold break-words" style={{ color: 'var(--brand-text)' }}>
              {title}
            </div>
            {subtitle && (
              <div className="text-xs sm:text-sm mt-0.5 break-words" style={{ color: 'var(--brand-text-muted)' }}>
                {subtitle}
              </div>
            )}
          </div>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          {meta && (
            <span
              className="hidden sm:inline text-xs font-semibold tabular-nums text-right"
              style={{ color: 'var(--brand-primary)' }}
            >
              {meta}
            </span>
          )}
          <ChevronDown
            className={`w-5 h-5 shrink-0 transition-transform duration-200 motion-reduce:transition-none ${
              open ? 'rotate-180' : ''
            }`}
            style={{ color: 'var(--brand-primary)' }}
            aria-hidden="true"
          />
        </div>
      </button>

      {open && (
        <div
          id={panelId}
          role="region"
          aria-labelledby={triggerId}
          className="px-5 sm:px-[21px] pb-5 sm:pb-[34px] pt-4 border-t animate-page-enter motion-reduce:animate-none"
          style={{ borderColor: 'var(--brand-border)' }}
        >
          {meta && (
            <div
              className="sm:hidden text-xs font-semibold mb-3 tabular-nums"
              style={{ color: 'var(--brand-primary)' }}
            >
              {meta}
            </div>
          )}
          {children}
        </div>
      )}
    </div>
  );
};
