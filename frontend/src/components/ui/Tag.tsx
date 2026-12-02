import React from 'react';

export type TagTone = 'neutral' | 'signal' | 'moss' | 'ochre' | 'crimson';

const TONE_CLASSES: Record<TagTone, string> = {
  neutral: 'border-rule text-ink-muted bg-paper-sunken/70',
  signal: 'border-signal/35 text-signal bg-signal-soft',
  moss: 'border-moss/35 text-moss bg-moss-soft',
  ochre: 'border-ochre/35 text-ochre bg-ochre-soft',
  crimson: 'border-crimson/35 text-crimson bg-crimson-soft',
};

export function Tag({
  children,
  tone = 'neutral',
  className = '',
}: {
  children: React.ReactNode;
  tone?: TagTone;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-xs border px-2 py-0.5 font-mono text-[11px] uppercase tracking-wider leading-tight ${TONE_CLASSES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
