export function Meter({
  level,
  label,
}: {
  level: 'high' | 'medium' | 'low';
  label?: string;
}) {
  const filled = level === 'high' ? 3 : level === 'medium' ? 2 : 1;
  const fillColor =
    level === 'high' ? 'bg-moss' : level === 'medium' ? 'bg-ochre' : 'bg-ink-faint';

  return (
    <div
      className="inline-flex items-center gap-2"
      role="meter"
      aria-valuemin={1}
      aria-valuemax={3}
      aria-valuenow={filled}
      aria-label={label ?? `${level} confidence`}
    >
      <div className="flex items-center gap-0.5" aria-hidden="true">
        {[1, 2, 3].map((idx) => (
          <span
            key={idx}
            className={`h-2.5 w-3 rounded-[1px] border border-rule-strong ${
              idx <= filled ? fillColor : 'bg-paper-sunken'
            }`}
          />
        ))}
      </div>
      <span className="font-mono text-[11px] uppercase tracking-wider text-ink-muted">
        {label ?? `${level} conf.`}
      </span>
    </div>
  );
}
