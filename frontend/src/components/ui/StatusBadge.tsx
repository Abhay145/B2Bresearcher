import type { RunStatus, StageStatus } from '../../types';
import { Meter } from './Meter';
import { Tag } from './Tag';

const RUN_STATUS_META: Record<
  RunStatus,
  { label: string; marker: string; text: string; pulse?: boolean }
> = {
  queued: { label: 'Queued', marker: 'bg-ink-faint', text: 'text-ink-muted' },
  running: { label: 'Live Wire', marker: 'bg-signal', text: 'text-signal', pulse: true },
  completed: { label: 'Filed', marker: 'bg-moss', text: 'text-moss' },
  partial: { label: 'Partial — Draft Pending', marker: 'bg-ochre', text: 'text-ochre' },
  insufficient_data: { label: 'Thin Signal', marker: 'bg-ochre', text: 'text-ochre' },
  failed: { label: 'Halted', marker: 'bg-crimson', text: 'text-crimson' },
};

const STAGE_STATUS_META: Record<
  StageStatus,
  { label: string; marker: string; text: string }
> = {
  pending: { label: 'Standby', marker: 'bg-rule-strong', text: 'text-ink-faint' },
  running: { label: 'Active', marker: 'bg-signal', text: 'text-signal' },
  completed: { label: 'Logged', marker: 'bg-moss', text: 'text-moss' },
  failed: { label: 'Failed', marker: 'bg-crimson', text: 'text-crimson' },
};

export function RunStatusBadge({ status }: { status: RunStatus }) {
  const cfg = RUN_STATUS_META[status] ?? RUN_STATUS_META.queued;
  return (
    <span
      className={`inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider font-medium ${cfg.text}`}
    >
      <span
        className={`h-2 w-2 rounded-[1px] shrink-0 ${cfg.marker} ${
          cfg.pulse ? 'animate-pulse' : ''
        }`}
        aria-hidden="true"
      />
      <span>{cfg.label}</span>
    </span>
  );
}

export function StageStatusBadge({ status }: { status: StageStatus }) {
  const cfg = STAGE_STATUS_META[status] ?? STAGE_STATUS_META.pending;
  return (
    <span
      className={`inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider font-medium ${cfg.text}`}
    >
      <span className={`h-1.5 w-1.5 rounded-[1px] shrink-0 ${cfg.marker}`} aria-hidden="true" />
      <span>{cfg.label}</span>
    </span>
  );
}

export function ConfidenceBadge({ level }: { level: 'high' | 'medium' | 'low' }) {
  return <Meter level={level} />;
}

export function SourceTypeBadge({ type }: { type: string }) {
  const formatted = type.replace(/_/g, ' ');
  return <Tag tone="neutral">{formatted}</Tag>;
}
