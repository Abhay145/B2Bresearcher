import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { Sheet, SheetHeader } from '../components/ui/Sheet';
import { ErrorState, LoadingState } from '../components/ui/States';
import { RunStatusBadge, StageStatusBadge } from '../components/ui/StatusBadge';
import { Tag } from '../components/ui/Tag';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { useResearchStream } from '../hooks/useResearchStream';
import type { StageStatus, WorkflowStage } from '../types';
import { formatDurationMs } from '../utils/formatters';

interface TapeEntry {
  id: string;
  ts: string;
  stageNum: string;
  label: string;
  text: string;
  tone: 'info' | 'ok' | 'err' | 'live';
}

function durationMs(start?: string, end?: string): number {
  if (!start || !end) return 0;
  const ms = new Date(end).getTime() - new Date(start).getTime();
  return Number.isNaN(ms) || ms < 0 ? 0 : ms;
}

function WireNodeDot({ status }: { status: StageStatus }) {
  if (status === 'completed') {
    return (
      <span
        className="flex h-5 w-5 items-center justify-center rounded-[2px] border border-ink bg-ink text-paper font-mono text-[10px] font-semibold"
        aria-hidden="true"
      >
        ✓
      </span>
    );
  }
  if (status === 'running') {
    return (
      <span
        className="flex h-5 w-5 items-center justify-center rounded-[2px] border border-signal bg-signal text-signal-ink animate-pulse"
        aria-hidden="true"
      >
        <span className="h-1.5 w-1.5 rounded-full bg-signal-ink" />
      </span>
    );
  }
  if (status === 'failed') {
    return (
      <span
        className="flex h-5 w-5 items-center justify-center rounded-[2px] border border-crimson bg-crimson text-paper font-mono text-[10px] font-semibold"
        aria-hidden="true"
      >
        ×
      </span>
    );
  }
  return (
    <span
      className="flex h-5 w-5 items-center justify-center rounded-[2px] border border-dashed border-rule-strong bg-paper"
      aria-hidden="true"
    />
  );
}

export function LiveExecutionPage() {
  useDocumentTitle('The Wire · Live Execution');

  const { id } = useParams<{ id: string }>();
  const { status, stages, error, connected, loading } = useResearchStream(id);

  const [tape, setTape] = useState<TapeEntry[]>([]);
  const seenSignaturesRef = useRef<Set<string>>(new Set());
  const tapeEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    seenSignaturesRef.current.clear();
    setTape([]);
  }, [id]);

  useEffect(() => {
    if (stages.length === 0) return;

    const additions: TapeEntry[] = [];
    stages.forEach((stage: WorkflowStage, idx: number) => {
      const stageNum = `0${idx + 1}`;
      const sig = `${stage.key}:${stage.status}:${stage.message ?? ''}:${stage.error ?? ''}:${stage.completedAt ?? ''}`;
      if (seenSignaturesRef.current.has(sig)) return;
      seenSignaturesRef.current.add(sig);

      if (stage.status === 'pending' && !stage.message) return;

      const rawTs = stage.completedAt ?? stage.startedAt;
      const ts = rawTs
        ? new Date(rawTs).toLocaleTimeString([], {
            hour12: false,
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          })
        : new Date().toLocaleTimeString([], {
            hour12: false,
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          });

      const text =
        stage.error ??
        stage.message ??
        (stage.status === 'running' ? `Executing ${stage.label}...` : stage.label);

      additions.push({
        id: sig,
        ts,
        stageNum,
        label: stage.label,
        text,
        tone:
          stage.status === 'failed'
            ? 'err'
            : stage.status === 'completed'
              ? 'ok'
              : stage.status === 'running'
                ? 'live'
                : 'info',
      });
    });

    if (additions.length > 0) {
      setTape((prev) => [...prev, ...additions]);
    }
  }, [stages]);

  useEffect(() => {
    tapeEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [tape.length]);

  const maxDurationMs = useMemo(() => {
    const durations = stages.map((s) => durationMs(s.startedAt, s.completedAt));
    return Math.max(...durations, 1);
  }, [stages]);

  if (loading && stages.length === 0) {
    return <LoadingState message="Tapping live dispatch wire..." />;
  }

  if (error && stages.length === 0) {
    return <ErrorState title="Dispatch wire unavailable" message={error} />;
  }

  const isTerminal = ['completed', 'partial', 'insufficient_data', 'failed'].includes(status);
  const completedCount = stages.filter((s) => s.status === 'completed').length;
  const isPollingFallback = !loading && !connected && !isTerminal;

  return (
    <div className="max-w-5xl mx-auto space-y-6 animate-dossier-enter">
      {/* Masthead */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-rule-strong">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink-faint">
              Wire · {id?.slice(-6) ?? 'LIVE'}
            </span>
            <RunStatusBadge status={status} />
            {connected && (
              <Tag tone="signal">
                <span className="h-1.5 w-1.5 rounded-full bg-signal animate-pulse" />
                SSE Connected
              </Tag>
            )}
            {isPollingFallback && (
              <Tag tone="ochre">
                <span className="h-1.5 w-1.5 rounded-full bg-ochre animate-pulse" />
                Reconnecting via polling
              </Tag>
            )}
          </div>
          <h1 className="mt-1.5 font-serif text-3xl font-semibold tracking-tight text-ink">
            The Wire — Live Pipeline
          </h1>
          <p className="mt-1 font-mono text-xs text-ink-muted tabular-nums" aria-live="polite">
            {completedCount} of {stages.length || 7} stages logged
          </p>
        </div>

        {/* Horizontal 7-node schematic wire (desktop) */}
        <div className="hidden md:flex items-center gap-1" aria-hidden="true">
          {stages.map((s, idx) => (
            <div key={s.key} className="flex items-center">
              <div
                className={`h-2.5 w-2.5 rounded-[1px] border ${
                  s.status === 'completed'
                    ? 'bg-ink border-ink'
                    : s.status === 'running'
                      ? 'bg-signal border-signal animate-pulse'
                      : s.status === 'failed'
                        ? 'bg-crimson border-crimson'
                        : 'border-dashed border-rule-strong bg-paper'
                }`}
                title={`0${idx + 1} ${s.label}`}
              />
              {idx < stages.length - 1 && (
                <div
                  className={`w-5 h-px ${
                    s.status === 'completed' ? 'bg-ink' : 'bg-rule-strong'
                  }`}
                />
              )}
            </div>
          ))}
        </div>
      </header>

      {/* Run-level notice */}
      {error && (
        <div
          className="border border-crimson/40 border-l-4 border-l-crimson bg-crimson-soft/50 rounded-sm p-4"
          role="alert"
        >
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-crimson font-semibold">
            Wire Interruption
          </p>
          <p className="mt-1 text-sm text-ink">{error}</p>
        </div>
      )}

      {/* Calm Completion Moment */}
      {isTerminal && id && (
        <Sheet className="p-5 sm:p-6 border-t-2 border-t-ink bg-paper-elevated">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-faint">
                Transmission Resolved · {status.replace(/_/g, ' ')}
              </p>
              <h2 className="mt-1 font-serif text-xl font-semibold text-ink">
                {status === 'completed'
                  ? 'Dossier compiled and draft queued for your desk.'
                  : status === 'partial'
                    ? 'Findings compiled — email drafting paused for guardrail review or manual retry.'
                    : status === 'insufficient_data'
                      ? 'Public evidence was too thin to justify outreach.'
                      : 'The pipeline halted before finishing.'}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <Link to={`/research/${id}`}>
                <Button variant="secondary" size="lg">
                  Read the dossier
                </Button>
              </Link>
              {(status === 'completed' || status === 'partial') && (
                <Link to={`/research/${id}/email`}>
                  <Button variant="signal" size="lg">
                    Go straight to the email →
                  </Button>
                </Link>
              )}
            </div>
          </div>
        </Sheet>
      )}

      {/* 7-Node Vertical Wire */}
      <Sheet className="p-5 sm:p-6">
        <ol className="space-y-0">
          {stages.map((stage, index) => {
            const elapsed = formatDurationMs(stage.startedAt, stage.completedAt);
            const rawMs = durationMs(stage.startedAt, stage.completedAt);
            const barWidthPct = rawMs > 0 ? Math.max(4, Math.round((rawMs / maxDurationMs) * 100)) : 0;
            const isLast = index === stages.length - 1;
            const metadataEntries = stage.details
              ? Object.entries(stage.details).filter(
                  ([, v]) => v !== null && v !== undefined && typeof v !== 'object'
                )
              : [];

            return (
              <li key={stage.key} className="relative pl-9 pb-7 last:pb-1">
                {!isLast && (
                  <span
                    className={`absolute left-[9px] top-6 bottom-0 w-px ${
                      stage.status === 'completed'
                        ? 'bg-ink'
                        : 'border-l border-dashed border-rule-strong'
                    }`}
                    aria-hidden="true"
                  />
                )}

                <div className="absolute left-0 top-0.5">
                  <WireNodeDot status={stage.status} />
                </div>

                <div className="space-y-2">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className="font-mono text-[11px] text-ink-faint tabular-nums">
                        0{index + 1}
                      </span>
                      <h3 className="font-serif text-base font-semibold text-ink">
                        {stage.label}
                      </h3>
                      <StageStatusBadge status={stage.status} />
                    </div>

                    <div className="flex items-center gap-3 font-mono text-[11px] text-ink-faint tabular-nums">
                      {elapsed && <span className="text-ink font-medium">{elapsed}</span>}
                      {stage.completedAt ? (
                        <span>{new Date(stage.completedAt).toLocaleTimeString()}</span>
                      ) : stage.startedAt ? (
                        <span>Started {new Date(stage.startedAt).toLocaleTimeString()}</span>
                      ) : null}
                    </div>
                  </div>

                  {/* Proportional duration hairline */}
                  {barWidthPct > 0 && (
                    <div className="h-1 w-full bg-paper-sunken rounded-[1px] overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 ${
                          stage.status === 'failed' ? 'bg-crimson' : 'bg-ink/70'
                        }`}
                        style={{ width: `${barWidthPct}%` }}
                      />
                    </div>
                  )}

                  {stage.message && (
                    <p className="text-xs text-ink-muted leading-relaxed">{stage.message}</p>
                  )}

                  {/* Inline telegram metadata strip */}
                  {metadataEntries.length > 0 && (
                    <div className="border border-rule bg-paper-sunken/70 rounded-xs px-3 py-1.5 font-mono text-[11px] text-ink-muted flex flex-wrap gap-x-4 gap-y-1">
                      {metadataEntries.map(([k, v]) => (
                        <span key={k}>
                          <span className="uppercase text-[10px] text-ink-faint">{k}:</span>{' '}
                          <span className="text-ink">{String(v)}</span>
                        </span>
                      ))}
                    </div>
                  )}

                  {stage.error && (
                    <div className="border border-crimson/40 bg-crimson-soft/50 rounded-xs px-3 py-2 font-mono text-xs text-crimson">
                      {stage.error}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </Sheet>

      {/* Running Log Tape */}
      <Sheet>
        <SheetHeader
          index="LOG"
          title="Wire Teleprinter Tape"
          action={
            <span className="font-mono text-[10px] text-ink-faint tabular-nums">
              {tape.length} events
            </span>
          }
        />
        <div
          className="bg-paper-sunken/80 px-4 py-3 max-h-52 overflow-y-auto font-mono text-[11px] space-y-1.5"
          aria-live="polite"
        >
          {tape.length === 0 ? (
            <p className="text-ink-faint">Awaiting wire frames...</p>
          ) : (
            tape.map((entry) => (
              <div key={entry.id} className="flex items-baseline gap-2.5 leading-relaxed">
                <span className="text-ink-faint shrink-0 tabular-nums">[{entry.ts}]</span>
                <span className="text-ink-faint shrink-0">{entry.stageNum}</span>
                <span
                  className={
                    entry.tone === 'err'
                      ? 'text-crimson'
                      : entry.tone === 'ok'
                        ? 'text-moss'
                        : entry.tone === 'live'
                          ? 'text-signal'
                          : 'text-ink-muted'
                  }
                >
                  {entry.text}
                </span>
              </div>
            ))
          )}
          <div ref={tapeEndRef} />
        </div>
      </Sheet>
    </div>
  );
}
