import React from 'react';

export function Sheet({
  children,
  className = '',
  elevated = true,
}: {
  children: React.ReactNode;
  className?: string;
  elevated?: boolean;
}) {
  return (
    <section
      className={`border border-rule rounded-sm ${
        elevated ? 'bg-paper-elevated shadow-folio' : 'bg-paper'
      } ${className}`}
    >
      {children}
    </section>
  );
}

export function SheetHeader({
  index,
  title,
  action,
  className = '',
}: {
  index?: string;
  title: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`flex items-center justify-between gap-3 border-b border-rule px-5 py-3.5 ${className}`}
    >
      <div className="flex items-baseline gap-2.5 min-w-0">
        {index && (
          <span className="font-mono text-[11px] text-ink-faint tabular-nums">{index}</span>
        )}
        <h2 className="font-serif text-base font-semibold tracking-tight text-ink truncate">
          {title}
        </h2>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
