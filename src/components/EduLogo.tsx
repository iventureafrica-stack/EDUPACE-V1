import React from 'react';

interface EduLogoProps {
  variant?: 'light' | 'dark' | 'hero';
  showWordmark?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

export const EduLogo: React.FC<EduLogoProps> = ({
  variant = 'dark',
  showWordmark = true,
  size = 'md',
}) => {
  const iconBox =
    size === 'lg' ? 'w-11 h-11 sm:w-14 sm:h-14 rounded-2xl' : size === 'sm' ? 'w-8 h-8 rounded-lg' : 'w-10 h-10 rounded-xl';
  const wordSize =
    size === 'lg'
      ? 'text-3xl sm:text-5xl md:text-6xl tracking-tight font-extrabold'
      : size === 'sm'
        ? 'text-base tracking-tight font-extrabold'
        : 'text-xl tracking-tight font-extrabold';

  const isLightText = variant === 'light' || variant === 'hero';
  const frameStroke = isLightText ? 'var(--brand-accent-light)' : 'var(--brand-primary)';
  const frameBg = isLightText ? 'rgba(15, 10, 14, 0.72)' : 'var(--brand-primary-deep)';
  const eduColor = isLightText ? '#FFFFFF' : 'var(--brand-text)';
  const paceColor = isLightText ? 'var(--brand-accent-light)' : 'var(--brand-primary)';

  return (
    <span className="inline-flex items-center gap-2.5 sm:gap-3 whitespace-nowrap shrink-0 max-w-full select-none">
      <span
        className={`${iconBox} inline-flex items-center justify-center shrink-0`}
        style={{
          backgroundColor: frameBg,
          border: `1.75px solid ${frameStroke}`,
        }}
        aria-hidden="true"
      >
        <svg viewBox="0 0 40 40" className="w-[68%] h-[68%]" fill="none">
          <path
            d="M8.5 29.5L20 11L31.5 29.5"
            stroke="#FFFFFF"
            strokeWidth="3.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M14.2 29.5L20 20L25.8 29.5"
            stroke={frameStroke}
            strokeWidth="3.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
      {showWordmark && (
        <span className={`${wordSize} leading-none`} style={{ color: eduColor }}>
          EDU<span style={{ color: paceColor }}>PACE</span>
          {size === 'lg' ? <span style={{ color: eduColor }}>.</span> : null}
        </span>
      )}
    </span>
  );
};
