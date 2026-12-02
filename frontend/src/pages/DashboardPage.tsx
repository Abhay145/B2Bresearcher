import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { apiClient } from '../api/client';
import { Button } from '../components/ui/Button';
import { Sheet, SheetHeader } from '../components/ui/Sheet';
import { EmptyState, ErrorState, IntegrationBanner, LoadingState } from '../components/ui/States';
import { RunStatusBadge } from '../components/ui/StatusBadge';
import { Tag } from '../components/ui/Tag';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import type { DashboardSummary, HealthResponse } from '../types';
import { extractDomain, formatRelativeTime, useCountUp } from '../utils/formatters';

function MicroSparkline({ points }: { points: number[] }) {
  if (points.length < 2) {
    return (
      <svg viewBox="0 0 64 16" className="h-4 w-16 text-rule-strong" fill="none" aria-hidden="true">
        <line x1="0" y1="12" x2="64" y2="12" stroke="currentColor" strokeWidth="1.25" strokeDasharray="3 2" />
      </svg>
    );
  }

  const max = Math.max(...points, 1);
  const stepX = 64 / (points.length - 1);
  const coords = points
    .map((val, idx) => {
      const x = (idx * stepX).toFixed(1);
      const y = (14 - (val / max) * 11).toFixed(1);
      return `${x},${y}`;
    })
    .join(' ');

  return (
    <svg viewBox="0 0 64 16" className="h-4 w-16 text-signal" fill="none" aria-hidden="true">
      <polyline
        points={coords}
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function KpiTickerItem({
  index,
  label,
  value,
  caption,
  points,
}: {
  index: string;
  label: string;
  value: number;
  caption: string;
  points: number[];
}) {
  const animated = useCountUp(value);
  return (
    <div className="px-4 py-4 sm:px-5">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-faint">
          {index} · {label}
        </span>
        <MicroSparkline points={points} />
      </div>
      <p className="mt-2 font-serif text-4xl font-semibold tracking-tight text-ink tabular-nums leading-none">
        {animated}
      </p>
      <p className="mt-2 text-xs text-ink-muted truncate">{caption}</p>
    </div>
  );
}

export function DashboardPage({ health }: { health: HealthResponse | null }) {
  useDocumentTitle('Morning Briefing');

  const [data, setData] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const summary = await apiClient.getDashboard();
      setData(summary);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load briefing desk.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const recentScores = useMemo(() => {
    if (!data?.recentActivity) return [];
    return [...data.recentActivity]
      .reverse()
      .map((item) => item.selectedOpportunityScore ?? (item.status === 'completed' ? 60 : 20));
  }, [data]);

  const recentSuccessTrend = useMemo(() => {
    if (!data?.recentActivity) return [];
    return [...data.recentActivity]
      .reverse()
      .map((item) => (item.status === 'completed' ? 3 : item.status === 'partial' ? 2 : 1));
  }, [data]);

  const leadStory = data?.recentActivity[0] ?? null;
  const timelineItems = data?.recentActivity.slice(1) ?? [];

  const todayLabel = new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  return (
    <div className="space-y-7 animate-dossier-enter">
      {/* Masthead */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-rule-strong">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink-faint">
            01 · Desk Edition · {todayLabel}
          </p>
          <h1 className="mt-1.5 font-serif text-3xl sm:text-4xl font-semibold tracking-tight text-ink leading-[1.08]">
            Morning Briefing
          </h1>
          <p className="mt-1.5 text-sm text-ink-muted max-w-xl">
            Live field investigations, scored outreach angles, and drafts awaiting sign-off.
          </p>
        </div>
        <Link to="/research/new" className="shrink-0">
          <Button variant="signal" size="lg">
            Open New Case
          </Button>
        </Link>
      </header>

      <IntegrationBanner health={health} />

      {loading ? (
        <LoadingState message="Compiling morning briefing..." variant="briefing" />
      ) : error ? (
        <ErrorState title="Briefing desk unreachable" message={error} onRetry={load} />
      ) : data ? (
        <>
          {/* KPI Ticker Strip */}
          <div className="border-y border-rule bg-paper-elevated grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-rule">
            <KpiTickerItem
              index="A"
              label="Subjects Filed"
              value={data.metrics.totalProspects}
              caption="Unique prospects & accounts logged"
              points={recentScores}
            />
            <KpiTickerItem
              index="B"
              label="Cases Closed"
              value={data.metrics.successfulRuns}
              caption="Completed end-to-end briefings"
              points={recentSuccessTrend}
            />
            <KpiTickerItem
              index="C"
              label="Letters Drafted"
              value={data.metrics.generatedDrafts}
              caption="Grounded drafts queued for review"
              points={recentSuccessTrend}
            />
            <KpiTickerItem
              index="D"
              label="Total Runs"
              value={data.metrics.totalRuns}
              caption="All active, partial & archived runs"
              points={recentScores}
            />
          </div>

          {/* Asymmetric Front-Page Layout */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Main Column (Lead Story + Timeline) */}
            <div className="lg:col-span-8 space-y-6">
              {!leadStory ? (
                <EmptyState
                  illustration="briefing"
                  title="The desk is clear"
                  description="No investigations have been filed yet. Open a new case with a company and prospect name to start building your first dossier."
                  action={
                    <Link to="/research/new">
                      <Button variant="signal" size="md">
                        Open First Case
                      </Button>
                    </Link>
                  }
                />
              ) : (
                <>
                  {/* Lead Story */}
                  <Sheet className="p-6 border-t-2 border-t-signal">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-rule">
                      <div className="flex items-center gap-2.5">
                        <Tag tone="signal">Lead Dispatch</Tag>
                        <RunStatusBadge status={leadStory.status} />
                      </div>
                      <span className="font-mono text-[11px] text-ink-faint tabular-nums">
                        {formatRelativeTime(leadStory.completedAt ?? leadStory.createdAt)} ·{' '}
                        {leadStory.runId.slice(-6)}
                      </span>
                    </div>

                    <div className="mt-4">
                      <h2 className="font-serif text-2xl sm:text-3xl font-semibold tracking-tight text-ink leading-tight">
                        <Link
                          to={
                            leadStory.status === 'queued' || leadStory.status === 'running'
                              ? `/research/${leadStory.runId}/live`
                              : `/research/${leadStory.runId}`
                          }
                          className="hover:text-signal transition-colors"
                        >
                          {leadStory.companyName}
                        </Link>
                      </h2>
                      {(leadStory.prospectName || leadStory.jobTitle) && (
                        <p className="mt-1 text-sm text-ink-muted">
                          Subject:{' '}
                          <span className="font-medium text-ink">
                            {leadStory.prospectName ?? 'Company-level brief'}
                          </span>
                          {leadStory.jobTitle ? ` — ${leadStory.jobTitle}` : ''}
                        </p>
                      )}

                      {leadStory.selectedOpportunityTitle ? (
                        <div className="mt-4 border-l-2 border-signal pl-3.5 py-0.5">
                          <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-ink-faint">
                            <span>Top Selected Angle</span>
                            {leadStory.selectedOpportunityScore !== null && (
                              <span className="text-signal font-semibold tabular-nums">
                                · {leadStory.selectedOpportunityScore}/100
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-sm font-medium text-ink leading-snug">
                            {leadStory.selectedOpportunityTitle}
                          </p>
                        </div>
                      ) : (
                        <p className="mt-3 text-xs text-ink-muted font-mono">
                          Dispatch initiated {new Date(leadStory.createdAt).toLocaleString()}
                        </p>
                      )}

                      <div className="mt-5 pt-4 border-t border-rule flex flex-wrap items-center justify-between gap-3">
                        <span className="font-mono text-[11px] text-ink-faint">
                          {leadStory.emailStatus
                            ? `Draft status: ${leadStory.emailStatus}`
                            : 'Awaiting email stage'}
                        </span>
                        <div className="flex items-center gap-2">
                          <Link
                            to={
                              leadStory.status === 'queued' || leadStory.status === 'running'
                                ? `/research/${leadStory.runId}/live`
                                : `/research/${leadStory.runId}`
                            }
                          >
                            <Button variant="secondary" size="sm">
                              {leadStory.status === 'queued' || leadStory.status === 'running'
                                ? 'Follow Wire'
                                : 'Read Dossier'}
                            </Button>
                          </Link>
                          {(leadStory.status === 'completed' || leadStory.status === 'partial') && (
                            <Link to={`/research/${leadStory.runId}/email`}>
                              <Button variant="primary" size="sm">
                                Open Desk
                              </Button>
                            </Link>
                          )}
                        </div>
                      </div>
                    </div>
                  </Sheet>

                  {/* Vertical Dispatch Timeline */}
                  <Sheet>
                    <SheetHeader
                      index="02"
                      title="Recent Wire Dispatches"
                      action={
                        <Link
                          to="/history"
                          className="font-mono text-[11px] uppercase tracking-wider text-ink-muted hover:text-signal transition-colors"
                        >
                          Full Archive →
                        </Link>
                      }
                    />
                    {timelineItems.length === 0 ? (
                      <div className="px-5 py-6 text-xs text-ink-faint font-mono">
                        Only one dispatch filed so far. Additional runs will chronicle here.
                      </div>
                    ) : (
                      <ol className="px-5 py-4 space-y-0">
                        {timelineItems.map((item, idx) => {
                          const targetLink =
                            item.status === 'queued' || item.status === 'running'
                              ? `/research/${item.runId}/live`
                              : `/research/${item.runId}`;
                          const isLast = idx === timelineItems.length - 1;

                          return (
                            <li key={item.runId} className="relative pl-6 pb-5 last:pb-1">
                              {!isLast && (
                                <span
                                  className="absolute left-[5px] top-2.5 bottom-0 w-px bg-rule"
                                  aria-hidden="true"
                                />
                              )}
                              <span
                                className={`absolute left-0 top-1.5 h-[11px] w-[11px] rounded-[1px] border border-rule-strong ${
                                  item.status === 'running'
                                    ? 'bg-signal border-signal animate-pulse'
                                    : item.status === 'completed'
                                      ? 'bg-moss border-moss'
                                      : item.status === 'failed'
                                        ? 'bg-crimson border-crimson'
                                        : 'bg-paper-elevated'
                                }`}
                                aria-hidden="true"
                              />

                              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <Link
                                      to={targetLink}
                                      className="font-serif text-base font-semibold text-ink hover:text-signal transition-colors"
                                    >
                                      {item.companyName}
                                    </Link>
                                    {item.prospectName && (
                                      <span className="text-xs text-ink-muted">
                                        {item.prospectName}
                                        {item.jobTitle ? ` · ${item.jobTitle}` : ''}
                                      </span>
                                    )}
                                  </div>
                                  <p className="mt-0.5 text-xs text-ink-muted truncate">
                                    {item.selectedOpportunityTitle
                                      ? `${item.selectedOpportunityScore}/100 · ${item.selectedOpportunityTitle}`
                                      : 'Investigation logged'}
                                  </p>
                                </div>

                                <div className="flex items-center gap-3 shrink-0">
                                  <RunStatusBadge status={item.status} />
                                  <span className="font-mono text-[11px] text-ink-faint tabular-nums">
                                    {formatRelativeTime(item.completedAt ?? item.createdAt)}
                                  </span>
                                  {(item.status === 'completed' || item.status === 'partial') && (
                                    <Link
                                      to={`/research/${item.runId}/email`}
                                      className="font-mono text-[11px] text-signal hover:underline"
                                    >
                                      Desk
                                    </Link>
                                  )}
                                </div>
                              </div>
                            </li>
                          );
                        })}
                      </ol>
                    )}
                  </Sheet>
                </>
              )}
            </div>

            {/* Narrow Margin Column: Subject Index */}
            <aside className="lg:col-span-4 space-y-4">
              <Sheet>
                <SheetHeader index="03" title="Subject Directory" />
                {data.recentProspects.length === 0 ? (
                  <div className="p-5 font-mono text-xs text-ink-faint">
                    Subjects appear here once an intake is submitted.
                  </div>
                ) : (
                  <ul className="divide-y divide-rule">
                    {data.recentProspects.map((prospect, idx) => (
                      <li key={prospect._id} className="px-5 py-3.5">
                        <div className="flex items-baseline justify-between gap-2">
                          <p className="text-sm font-semibold text-ink truncate">
                            {prospect.fullName || 'Company-Level Brief'}
                          </p>
                          <span className="font-mono text-[10px] text-ink-faint tabular-nums">
                            #{String(idx + 1).padStart(2, '0')}
                          </span>
                        </div>
                        <p className="text-xs text-ink-muted mt-0.5">
                          {prospect.companyName}
                          {prospect.jobTitle ? ` · ${prospect.jobTitle}` : ''}
                        </p>
                        {prospect.companyWebsite && (
                          <a
                            href={prospect.companyWebsite}
                            target="_blank"
                            rel="noreferrer"
                            className="mt-1.5 inline-flex items-center gap-1 font-mono text-[11px] text-ink-faint hover:text-signal transition-colors"
                          >
                            <span>{extractDomain(prospect.companyWebsite)}</span>
                            <ArrowUpRight className="h-3 w-3" strokeWidth={1.5} />
                          </a>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </Sheet>

              <div className="border border-rule bg-paper-sunken/50 rounded-sm p-4">
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-faint">
                  Editorial Protocol
                </p>
                <p className="mt-1.5 text-xs text-ink-muted leading-relaxed">
                  Every opportunity is scored deterministically across 4×25 criteria and anchored to
                  retrieved URLs. No outreach leaves without your stamp.
                </p>
              </div>
            </aside>
          </div>
        </>
      ) : null}
    </div>
  );
}
