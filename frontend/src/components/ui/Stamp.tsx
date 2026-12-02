export function Stamp({
  label,
  sublabel,
  tone = 'moss',
  tilted = true,
  className = '',
}: {
  label: string;
  sublabel?: string;
  tone?: 'moss' | 'signal' | 'ochre' | 'ink';
  tilted?: boolean;
  className?: string;
}) {
  const toneClass =
    tone === 'moss'
      ? 'border-moss text-moss bg-moss-soft/45'
      : tone === 'signal'
        ? 'border-signal text-signal bg-signal-soft/45'
        : tone === 'ochre'
          ? 'border-ochre text-ochre bg-ochre-soft/45'
          : 'border-ink text-ink bg-paper-sunken/50';

  return (
    <div
      className={`inline-flex flex-col items-center justify-center rounded-xs border-2 px-3 py-1 font-mono uppercase tracking-[0.16em] select-none ${
        tilted ? '-rotate-2' : ''
      } ${toneClass} ${className}`}
    >
      <span className="text-[11px] font-semibold leading-tight">{label}</span>
      {sublabel && (
        <span className="text-[9px] tracking-[0.1em] opacity-85 mt-0.5">{sublabel}</span>
      )}
    </div>
  );
}
