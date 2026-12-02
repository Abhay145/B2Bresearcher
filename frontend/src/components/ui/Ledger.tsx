import React from 'react';

export function LedgerList({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <dl className={`divide-y divide-rule ${className}`}>{children}</dl>;
}

export function LedgerRow({
  term,
  value,
  mono = false,
}: {
  term: string;
  value: React.ReactNode;
  mono?: boolean;
}) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-4 py-2.5 text-xs">
      <dt className="font-mono text-[11px] uppercase tracking-wider text-ink-faint">{term}</dt>
      <dd
        className={`sm:col-span-2 text-ink break-words ${
          mono ? 'font-mono text-[12px]' : 'text-sm leading-relaxed'
        }`}
      >
        {value}
      </dd>
    </div>
  );
}
