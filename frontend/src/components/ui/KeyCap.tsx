import React from 'react';

export function KeyCap({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <kbd
      className={`inline-flex items-center justify-center rounded-xs border border-rule-strong bg-paper-sunken px-1.5 py-0.5 font-mono text-[10px] font-medium leading-none text-ink-muted shadow-[0_1px_0_var(--token-rule-strong)] ${className}`}
    >
      {children}
    </kbd>
  );
}
