import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { apiClient } from '../api/client';
import { Button } from '../components/ui/Button';
import { LedgerList, LedgerRow } from '../components/ui/Ledger';
import { Meter } from '../components/ui/Meter';
import { Sheet, SheetHeader } from '../components/ui/Sheet';
import { Stamp } from '../components/ui/Stamp';
import { EmptyState, ErrorState, LoadingState } from '../components/ui/States';
import { RunStatusBadge, SourceTypeBadge } from '../components/ui/StatusBadge';
import { Tag } from '../components/ui/Tag';
import { useToast } from '../components/ui/ToastProvider';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import type { OutreachOpportunity, RunDetailsResponse } from '../types';
import { extractDomain, formatShortDate } from '../utils/formatters';

function MiniRadar4({
  breakdown,
  onSelectAxis,
}: {
  breakdown: OutreachOpportunity['scoreBreakdown'];
  onSelectAxis?: (axis: string | null) => void;
}) {
  const cx = 56;
  const cy = 56;
  const maxR = 40;
  const axes = [
    { key: 'recency', label: 'REC', full: 'Recency', val: breakdown.recency, dx: 0, dy: -1, lx: 56, ly: 10 },
    { key: 'specificity', label: 'SPC', full: 'Specificity', val: breakdown.specificity, dx: 1, dy: 0, lx: 103, ly: 59 },
    { key: 'roleAlignment', label: 'ROL', full: 'Role Alignment', val: breakdown.roleAlignment, dx: 0, dy: 1, lx: 56, ly: 108 },
    { key: 'productFit', label: 'FIT', full: 'Product Fit', val: breakdown.productFit, dx: -1, dy: 0, lx: 9, ly: 59 },
  ];

  const polygonPoints = axes
    .map((a) => {
      const r = (Math.max(0, Math.min(25, a.val)) / 25) * maxR;
      return `${(cx + a.dx * r).toFixed(1)},${(cy + a.dy * r).toFixed(1)}`;
    })
    .join(' ');

  const outerPoints = axes
    .map((a) => `${cx + a.dx * maxR},${cy + a.dy * maxR}`)
    .join(' ');
  const midPoints = axes
    .map((a) => `${cx + a.dx * (maxR * 0.5)},${cy + a.dy * (maxR * 0.5)}`)
    .join(' ');

  return (
    <svg viewBox="0 0 112 112" className="h-28 w-28 shrink-0" role="img" aria-label="4-axis score radar">
      <polygon points={outerPoints} fill="none" stroke="var(--token-rule-strong)" strokeWidth="1" />
      <polygon points={midPoints} fill="none" stroke="var(--token-rule)" strokeWidth="1" strokeDasharray="2 2" />
      <line x1={cx} y1={cy - maxR} x2={cx} y2={cy + maxR} stroke="var(--token-rule)" strokeWidth="1" />
      <line x1={cx - maxR} y1={cy} x2={cx + maxR} y2={cy} stroke="var(--token-rule)" strokeWidth="1" />
      <polygon
        points={polygonPoints}
        fill="var(--token-signal-soft)"
        stroke="var(--token-signal)"
        strokeWidth="1.5"
      />
      {axes.map((a) => {
        const r = (Math.max(0, Math.min(25, a.val)) / 25) * maxR;
        const px = cx + a.dx * r;
        const py = cy + a.dy * r;
        return (
          <g
            key={a.key}
            onMouseEnter={() => onSelectAxis?.(`${a.full}: ${a.val}/25`)}
            onMouseLeave={() => onSelectAxis?.(null)}
            className="cursor-help"
          >
            <circle cx={px} cy={py} r="3" fill="var(--token-signal)" />
            <text
              x={a.lx}
              y={a.ly}
              textAnchor="middle"
              className="fill-ink-faint font-mono text-[8px]"
            >
              {a.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function SegmentedRuler({
  breakdown,
  onHoverAxis,
}: {
  breakdown: OutreachOpportunity['scoreBreakdown'];
  onHoverAxis: (text: string | null) => void;
}) {
  const segments = [
    { key: 'recency', label: 'Recency', val: breakdown.recency, tone: 'bg-ink' },
    { key: 'specificity', label: 'Specificity', val: breakdown.specificity, tone: 'bg-signal' },
    { key: 'roleAlignment', label: 'Role', val: breakdown.roleAlignment, tone: 'bg-moss' },
    { key: 'productFit', label: 'Product Fit', val: breakdown.productFit, tone: 'bg-ochre' },
  ];

  return (
    <div className="space-y-2">
      <div className="flex h-2.5 w-full overflow-hidden rounded-[1px] border border-rule-strong bg-paper-sunken">
        {segments.map((seg) => (
          <div
            key={seg.key}
            style={{ width: `${seg.val}%` }}
            className={`${seg.tone} border-r border-paper/40 last:border-r-0 transition-opacity hover:opacity-80 cursor-help`}
            onMouseEnter={() => onHoverAxis(`${seg.label}: ${seg.val}/25`)}
            onMouseLeave={() => onHoverAxis(null)}
            title={`${seg.label}: ${seg.val}/25`}
          />
        ))}
      </div>
      <div className="grid grid-cols-2 gap-x-3 gap-y-1 font-mono text-[10px] text-ink-muted tabular-nums">
        {segments.map((seg) => (
          <button
            key={seg.key}
            type="button"
            onMouseEnter={() => onHoverAxis(`${seg.label}: ${seg.val}/25`)}
            onMouseLeave={() => onHoverAxis(null)}
            onFocus={() => onHoverAxis(`${seg.label}: ${seg.val}/25`)}
            onBlur={() => onHoverAxis(null)}
            className="flex items-center justify-between text-left hover:text-ink cursor-help"
          >
            <span className="flex items-center gap-1.5">
              <span className={`h-2 w-2 rounded-[1px] ${seg.tone}`} aria-hidden="true" />
              <span>{seg.label}</span>
            </span>
            <span className="text-ink font-medium">{seg.val}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function OpportunityCard({
  opp,
  isSelected,
  generating,
  onGenerate,
}: {
  opp: OutreachOpportunity;
  isSelected: boolean;
  generating: boolean;
  onGenerate: () => void;
}) {
  const [hoveredAxis, setHoveredAxis] = useState<string | null>(null);
  const [showRationale, setShowRationale] = useState(false);

  return (
    <Sheet className={`p-5 sm:p-6 ${isSelected ? 'border-l-4 border-l-signal' : ''}`}>
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6">
        <div className="flex-1 min-w-0 space-y-4">
          <div className="flex items-baseline gap-3 flex-wrap">
            <span className="font-serif text-2xl font-semibold text-ink-faint tabular-nums leading-none">
              #{String(opp.rank).padStart(2, '0')}
            </span>
            <h3 className="font-serif text-xl font-semibold tracking-tight text-ink">
              {opp.title}
            </h3>
            {isSelected && <Stamp label="Primary Angle" tone="signal" tilted={false} />}
            <Meter level={opp.confidenceLevel} />
            {opp.temporalBasis === 'undated' && (
              <Tag tone="ochre">Undated · Recency capped</Tag>
            )}
            {opp.temporalBasis === 'stale' && (
              <Tag tone="ochre">&gt;12m Stale · Recency capped</Tag>
            )}
            {opp.outreachStrategy === 'internal_routing' && (
              <Tag tone="signal">Strategy · Internal Routing</Tag>
            )}
            {opp.outreachStrategy === 'sensitive_advisory' && (
              <Tag tone="ochre">Tone Guard · Sensitive Context</Tag>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1 border-t border-rule text-xs">
            <div className="pt-2">
              <p className="font-mono text-[10px] uppercase tracking-wider text-ink-faint mb-1">
                Supporting Evidence
              </p>
              <p className="text-ink-muted leading-relaxed">{opp.supportingEvidence}</p>
            </div>
            <div className="pt-2">
              <p className="font-mono text-[10px] uppercase tracking-wider text-ink-faint mb-1">
                Business Implication
              </p>
              <p className="text-ink-muted leading-relaxed">{opp.businessImplication}</p>
            </div>
            <div className="pt-2">
              <p className="font-mono text-[10px] uppercase tracking-wider text-ink-faint mb-1">
                Prospect Relevance
              </p>
              <p className="text-ink-muted leading-relaxed">{opp.whyItMattersToProspect}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="font-mono text-[10px] uppercase tracking-wider text-ink-faint">
              Grounded Sources:
            </span>
            {opp.supportingSourceUrls.map((url, idx) => (
              <a
                key={url}
                href={url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-xs border border-rule bg-paper-sunken/70 px-2 py-0.5 font-mono text-[11px] text-ink hover:border-signal hover:text-signal transition-colors"
              >
                <span>[{idx + 1}]</span>
                <span>{extractDomain(url).toUpperCase()}</span>
                <ArrowUpRight className="h-3 w-3" strokeWidth={1.5} />
              </a>
            ))}
          </div>
        </div>

        {/* Radar + Segmented Ruler Score Panel */}
        <div
          className="lg:w-72 shrink-0 border border-rule bg-paper rounded-sm p-4 space-y-3"
          onMouseEnter={() => setShowRationale(true)}
          onMouseLeave={() => {
            setShowRationale(false);
            setHoveredAxis(null);
          }}
        >
          <div className="flex items-center justify-between gap-3">
            <div>
              <span className="font-mono text-[10px] uppercase tracking-wider text-ink-faint block">
                Total Score
              </span>
              <div className="flex items-baseline gap-1 mt-0.5">
                <span className="font-serif text-4xl font-semibold tracking-tight text-ink tabular-nums leading-none">
                  {opp.relevanceScore}
                </span>
                <span className="font-mono text-xs text-ink-faint">/100</span>
              </div>
            </div>
            <MiniRadar4 breakdown={opp.scoreBreakdown} onSelectAxis={setHoveredAxis} />
          </div>

          <SegmentedRuler breakdown={opp.scoreBreakdown} onHoverAxis={setHoveredAxis} />

          <div className="border-t border-rule pt-2.5">
            <p className="font-mono text-[10px] uppercase tracking-wider text-signal mb-1">
              {hoveredAxis ?? (showRationale ? 'Scoring Rationale' : 'Hover axes for rationale')}
            </p>
            <p className="text-[11px] text-ink-muted leading-relaxed">
              {opp.scoreBreakdown.rationale}
            </p>
          </div>

          <Button
            variant={isSelected ? 'signal' : 'primary'}
            size="md"
            disabled={generating}
            onClick={onGenerate}
            className="w-full"
          >
            {generating ? 'Drafting...' : 'Generate draft'}
          </Button>
        </div>
      </div>
    </Sheet>
  );
}

export function ResearchResultsPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { pushToast } = useToast();

  const [details, setDetails] = useState<RunDetailsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sourceFilter, setSourceFilter] = useState<string>('all');
  const [hideNonMatching, setHideNonMatching] = useState(false);
  const [generatingForOpp, setGeneratingForOpp] = useState<string | null>(null);
  const [pinningDomain, setPinningDomain] = useState<string | null>(null);
  const [guardrailBusy, setGuardrailBusy] = useState(false);

  useDocumentTitle(
    details?.prospect?.companyName ? `${details.prospect.companyName} · Dossier` : 'The Dossier'
  );

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.getResearchResults(id);
      setDetails(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dossier.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleGenerateFromOpportunity = async (opportunityId: string) => {
    if (!id) return;
    setGeneratingForOpp(opportunityId);
    try {
      await apiClient.regenerateEmail(id, { opportunityId });
      pushToast({
        title: 'Draft ready on The Desk',
        description: 'Review and approve before sending.',
        variant: 'success',
      });
      navigate(`/research/${id}/email`);
    } catch (err) {
      pushToast({
        title: 'Drafting failed',
        description: err instanceof Error ? err.message : 'Unable to generate email draft.',
        variant: 'error',
      });
    } finally {
      setGeneratingForOpp(null);
    }
  };

  const handleResolveDepartureGuardrail = async (pivotToAccountOutreach: boolean) => {
    if (!id) return;
    setGuardrailBusy(true);
    try {
      await apiClient.regenerateEmail(id, {
        pivotToAccountOutreach,
        overrideDepartureGuardrail: !pivotToAccountOutreach,
      });
      pushToast({
        title: pivotToAccountOutreach
          ? 'Account-level draft composed'
          : 'Individual draft composed',
        description: 'Review guardrails on The Desk before approval.',
        variant: 'success',
      });
      navigate(`/research/${id}/email`);
    } catch (err) {
      pushToast({
        title: 'Drafting failed',
        description: err instanceof Error ? err.message : 'Unable to generate email draft.',
        variant: 'error',
      });
    } finally {
      setGuardrailBusy(false);
    }
  };

  const handlePinDomainRerun = async (domainUrl: string) => {
    if (!details?.prospect) return;
    setPinningDomain(domainUrl);
    try {
      const started = await apiClient.startResearch({
        fullName: details.prospect.fullName,
        companyName: details.prospect.companyName,
        companyWebsite: domainUrl,
        jobTitle: details.prospect.jobTitle,
        productDescription: details.prospect.productDescription,
        targetIndustryOrObjective: details.prospect.targetIndustryOrObjective,
        forceRefresh: true,
      });
      pushToast({
        title: 'Pinned domain & started re-investigation',
        description: `Isolating sources to ${extractDomain(domainUrl)}.`,
        variant: 'info',
      });
      navigate(`/research/${started.researchRunId}/live`);
    } catch (err) {
      pushToast({
        title: 'Re-investigation failed',
        description: err instanceof Error ? err.message : 'Could not start pinned run.',
        variant: 'error',
      });
    } finally {
      setPinningDomain(null);
    }
  };

  if (loading) return <LoadingState message="Assembling investigation dossier..." variant="dossier" />;
  if (error) return <ErrorState title="Dossier unavailable" message={error} onRetry={load} />;
  if (!details) return null;

  const { run, prospect, findings, opportunities, latestDraft } = details;
  const selectedOpp =
    opportunities.find((o) => o.selectedForOutreach) ?? opportunities[0] ?? null;

  const sourceTypes = ['all', ...Array.from(new Set(findings.map((f) => f.sourceType)))];
  const visibleFindings =
    sourceFilter !== 'all' && hideNonMatching
      ? findings.filter((f) => f.sourceType === sourceFilter)
      : findings;
  const datedCount = findings.filter((f) => f.publicationDateAvailable && f.publicationDate).length;

  return (
    <div className="space-y-7 animate-dossier-enter">
      {/* Masthead */}
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-rule-strong">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink-faint">
              Case Dossier · #{run._id.slice(-6)}
            </span>
            <RunStatusBadge status={run.status} />
          </div>
          <h1 className="mt-1.5 font-serif text-3xl sm:text-4xl font-semibold tracking-tight text-ink leading-[1.08]">
            {prospect?.companyName ?? 'Research Dossier'}
          </h1>
          <p className="mt-1.5 text-sm text-ink-muted">
            {prospect?.fullName ? prospect.fullName : 'Account-level intelligence'}
            {prospect?.jobTitle ? ` · ${prospect.jobTitle}` : ''}
            {run.completedAt ? ` · Filed ${formatShortDate(run.completedAt)}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Link to={`/research/${run._id}/live`}>
            <Button variant="secondary" size="md">
              Wire Log
            </Button>
          </Link>
          {(latestDraft || opportunities.length > 0) && (
            <Link to={`/research/${run._id}/email`}>
              <Button variant="signal" size="md">
                {latestDraft ? 'Open The Desk →' : 'Draft Outreach →'}
              </Button>
            </Link>
          )}
        </div>
      </header>

      {/* Edge case notices */}
      {run.outreachGuardrail?.blocked && run.outreachGuardrail.reasonCode === 'prospect_departed' && (
        <div className="border border-crimson/40 border-l-4 border-l-crimson bg-crimson-soft/45 rounded-sm p-4 space-y-3">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-crimson font-semibold">
              Guardrail Triggered · Prospect Departure / Role Change Detected
            </p>
            <p className="mt-1 text-sm text-ink leading-relaxed">
              {run.outreachGuardrail.message}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              variant="signal"
              size="sm"
              disabled={guardrailBusy}
              onClick={() => void handleResolveDepartureGuardrail(true)}
            >
              {guardrailBusy ? 'Pivoting...' : 'Pivot to Account-Level Leadership Outreach'}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={guardrailBusy}
              onClick={() => void handleResolveDepartureGuardrail(false)}
            >
              Override &amp; Draft Anyway
            </Button>
          </div>
        </div>
      )}

      {run.status === 'insufficient_data' && (
        <div className="border border-ochre/40 border-l-4 border-l-ochre bg-ochre-soft/50 rounded-sm p-4">
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ochre font-semibold">
            {run.outreachGuardrail?.reasonCode === 'entity_ambiguity'
              ? 'Investigation Halted · Entity Disambiguation Required'
              : 'Investigation Halted · Insufficient Public Evidence'}
          </p>
          <p className="mt-1 text-sm text-ink leading-relaxed">
            {run.insufficientDataReason ??
              'Public search did not yield enough verifiable developments to draft a grounded email. Nothing was fabricated.'}
          </p>
        </div>
      )}

      {run.entityDisambiguation &&
        (run.entityDisambiguation.ambiguousDomainsDetected ||
          run.entityDisambiguation.quarantinedSources.length > 0) && (
          <div className="border border-ochre/40 border-l-4 border-l-ochre bg-ochre-soft/40 rounded-sm p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ochre font-semibold">
                Entity Disambiguation ·{' '}
                {run.entityDisambiguation.status.replace(/_/g, ' ')}
              </p>
              {run.entityDisambiguation.quarantinedSources.length > 0 && (
                <Tag tone="ochre">
                  {run.entityDisambiguation.quarantinedSources.length} namesake source(s) quarantined
                </Tag>
              )}
            </div>

            {run.entityDisambiguation.candidateDomains.length > 1 && (
              <div className="space-y-2">
                <p className="text-xs text-ink-muted">
                  Multiple candidate domains matched &ldquo;{prospect?.companyName}&rdquo;. Pin the
                  exact company domain to isolate research:
                </p>
                <div className="flex flex-wrap gap-2">
                  {run.entityDisambiguation.candidateDomains.map((cand) => (
                    <Button
                      key={cand.domain}
                      variant="secondary"
                      size="sm"
                      disabled={pinningDomain !== null}
                      onClick={() => void handlePinDomainRerun(cand.url)}
                    >
                      {pinningDomain === cand.url
                        ? 'Re-running...'
                        : `Pin ${cand.domain} & Re-investigate`}
                    </Button>
                  ))}
                </div>
              </div>
            )}

            {run.entityDisambiguation.quarantinedSources.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-1">
                {run.entityDisambiguation.quarantinedSources.map((qs, idx) => (
                  <div
                    key={`${qs.url}-${idx}`}
                    className="border border-rule bg-paper-elevated rounded-xs p-2.5 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] uppercase text-ochre font-semibold">
                        Quarantined · {qs.suspectedEntity}
                      </span>
                      <span className="font-mono text-[10px] text-ink-faint">
                        {extractDomain(qs.url)}
                      </span>
                    </div>
                    {qs.title && <p className="font-medium text-ink">{qs.title}</p>}
                    <p className="text-ink-muted">{qs.reason}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

      {run.sensitivityFlags && run.sensitivityFlags.length > 0 && (
        <div className="border border-rule-strong bg-paper-sunken/70 rounded-sm px-4 py-3 flex flex-wrap items-center gap-2">
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-faint">
            Investigator Advisories:
          </span>
          {run.sensitivityFlags.map((flag) => (
            <Tag key={flag} tone="ochre">
              {flag.replace(/_/g, ' ')}
            </Tag>
          ))}
        </div>
      )}

      {run.conflictingInformation && run.conflictingInformation.length > 0 && (
        <div className="border border-ochre/40 border-l-4 border-l-ochre bg-ochre-soft/45 rounded-sm p-4 space-y-3">
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ochre font-semibold">
            Cross-Source Discrepancies ({run.conflictingInformation.length})
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {run.conflictingInformation.map((conflict, idx) => (
              <div
                key={idx}
                className="border border-rule bg-paper-elevated rounded-xs p-3 text-xs space-y-1.5"
              >
                <p className="font-semibold text-ink">{conflict.topic}</p>
                <p className="text-ink-muted leading-relaxed">{conflict.description}</p>
                {conflict.sourceUrls.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {conflict.sourceUrls.map((u, uIdx) => (
                      <a
                        key={u}
                        href={u}
                        target="_blank"
                        rel="noreferrer"
                        className="font-mono text-[11px] text-signal hover:underline"
                      >
                        [{uIdx + 1}] {extractDomain(u)} ↗
                      </a>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Two-Column Editorial Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
        {/* Main Reading Column */}
        <div className="lg:col-span-8 xl:col-span-9 space-y-8">
          {/* 01 Subject Sheet */}
          <section id="subject-sheet" className="scroll-mt-16">
            <Sheet>
              <SheetHeader
                index="01"
                title="Subject Sheet"
                action={
                  run.companyOverview && (
                    <Meter level={run.companyOverview.informationConfidence} />
                  )
                }
              />
              <div className="p-5 sm:p-6 space-y-5">
                {run.companyOverview ? (
                  <>
                    <p className="font-serif text-lg leading-relaxed text-ink">
                      {run.companyOverview.summary}
                    </p>

                    <div className="border-l-2 border-rule-strong pl-4 py-0.5">
                      <p className="font-mono text-[10px] uppercase tracking-wider text-ink-faint">
                        Current Situation
                      </p>
                      <p className="mt-1 text-sm text-ink-muted leading-relaxed">
                        {run.companyOverview.currentSituation}
                      </p>
                    </div>

                    <LedgerList>
                      <LedgerRow term="Industry" value={run.companyOverview.industry} />
                      <LedgerRow
                        term="Markets / HQ"
                        value={run.companyOverview.headquartersOrMarkets}
                      />
                      <LedgerRow
                        term="Official Domain"
                        mono
                        value={
                          run.companyOverview.websiteUrl ? (
                            <span className="inline-flex flex-wrap items-center gap-2">
                              <a
                                href={run.companyOverview.websiteUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-signal hover:underline"
                              >
                                {extractDomain(run.companyOverview.websiteUrl)}
                                <ArrowUpRight className="h-3 w-3" strokeWidth={1.5} />
                              </a>
                              {run.companyOverview.redirectedToDomain && (
                                <Tag tone="ochre">
                                  Redirects → {run.companyOverview.redirectedToDomain}
                                </Tag>
                              )}
                            </span>
                          ) : (
                            'Unavailable'
                          )
                        }
                      />
                      {run.prospectProfile && (
                        <>
                          <LedgerRow
                            term="Target Subject"
                            value={
                              <span className="inline-flex flex-wrap items-center gap-2">
                                <span>
                                  {run.prospectProfile.name} — {run.prospectProfile.role}
                                </span>
                                {run.prospectProfile.tenureStatus &&
                                  run.prospectProfile.tenureStatus !== 'unverified' && (
                                    <Tag
                                      tone={
                                        run.prospectProfile.tenureStatus === 'departed_or_former'
                                          ? 'crimson'
                                          : run.prospectProfile.tenureStatus === 'role_changed'
                                            ? 'ochre'
                                            : 'moss'
                                      }
                                    >
                                      {run.prospectProfile.tenureStatus.replace(/_/g, ' ')}
                                    </Tag>
                                  )}
                              </span>
                            }
                          />
                          <LedgerRow
                            term="Role Focus"
                            value={run.prospectProfile.roleFocus}
                          />
                          <LedgerRow
                            term="Individual Signals"
                            value={
                              <span>
                                <strong className="font-medium text-ink">
                                  {run.prospectProfile.publicSignalsFound
                                    ? 'Observed publicly.'
                                    : 'None verified directly.'}
                                </strong>{' '}
                                {run.prospectProfile.notes}
                              </span>
                            }
                          />
                        </>
                      )}
                    </LedgerList>

                    {run.businessChallenges.length > 0 && (
                      <div className="pt-2 border-t border-rule">
                        <p className="font-mono text-[10px] uppercase tracking-wider text-ink-faint mb-2">
                          Identified Operational Priorities
                        </p>
                        <ul className="space-y-1.5 text-sm text-ink-muted">
                          {run.businessChallenges.map((c, idx) => (
                            <li key={idx} className="flex items-baseline gap-2.5">
                              <span className="font-mono text-[11px] text-signal tabular-nums">
                                {String(idx + 1).padStart(2, '0')}
                              </span>
                              <span>{c}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </>
                ) : (
                  <p className="font-mono text-xs text-ink-faint">
                    Subject overview unavailable for this run.
                  </p>
                )}
              </div>
            </Sheet>
          </section>

          {/* 02 Ranked Outreach Opportunities */}
          <section id="opportunities" className="scroll-mt-16 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 pb-2 border-b border-rule">
              <div className="flex items-baseline gap-2.5">
                <span className="font-mono text-xs text-ink-faint">02</span>
                <h2 className="font-serif text-2xl font-semibold tracking-tight text-ink">
                  Opportunity Leaderboard ({opportunities.length})
                </h2>
              </div>
              {run.selectionReasoning && (
                <p className="text-xs text-ink-muted max-w-xl">{run.selectionReasoning}</p>
              )}
            </div>

            {opportunities.length === 0 ? (
              <EmptyState
                illustration="dossier"
                title="No grounded outreach angles"
                description="No candidate opportunities passed source verification for this case."
              />
            ) : (
              <div className="space-y-4">
                {opportunities.map((opp) => (
                  <OpportunityCard
                    key={opp._id}
                    opp={opp}
                    isSelected={selectedOpp?._id === opp._id}
                    generating={generatingForOpp === opp._id}
                    onGenerate={() => void handleGenerateFromOpportunity(opp._id)}
                  />
                ))}
              </div>
            )}
          </section>

          {/* 03 Annotated Clippings */}
          <section id="clippings" className="scroll-mt-16 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-rule">
              <div className="flex items-baseline gap-2.5">
                <span className="font-mono text-xs text-ink-faint">03</span>
                <h2 className="font-serif text-2xl font-semibold tracking-tight text-ink">
                  Annotated Clippings ({findings.length})
                </h2>
              </div>
              {/* Mobile filter bar */}
              {findings.length > 0 && (
                <div className="flex lg:hidden flex-wrap items-center gap-1.5">
                  {sourceTypes.map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setSourceFilter(type)}
                      className={`rounded-xs border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider cursor-pointer ${
                        sourceFilter === type
                          ? 'bg-ink text-paper border-ink'
                          : 'bg-paper-elevated text-ink-muted border-rule'
                      }`}
                    >
                      {type.replace(/_/g, ' ')}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {visibleFindings.length === 0 ? (
              <EmptyState
                illustration="dossier"
                title="No matching clippings"
                description="No retrieved public records matched this filter."
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {visibleFindings.map((finding, idx) => {
                  const matchesFilter =
                    sourceFilter === 'all' || finding.sourceType === sourceFilter;
                  const domain = extractDomain(finding.sourceUrl).toUpperCase();

                  return (
                    <article
                      key={finding._id}
                      className={`border rounded-sm bg-paper-elevated p-5 flex flex-col justify-between gap-4 transition-all ${
                        matchesFilter
                          ? sourceFilter !== 'all'
                            ? 'border-signal shadow-folio'
                            : 'border-rule shadow-folio'
                          : 'border-rule opacity-35'
                      }`}
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[11px] text-signal font-semibold tabular-nums">
                              [{idx + 1}]
                            </span>
                            <SourceTypeBadge type={finding.sourceType} />
                          </div>
                          <span className="font-mono text-[10px] uppercase tracking-wider text-ink-faint">
                            {domain}
                          </span>
                        </div>

                        <h3 className="font-serif text-base font-semibold text-ink leading-snug">
                          {finding.title}
                        </h3>

                        <p className="text-xs text-ink-muted leading-relaxed">
                          {finding.description}
                        </p>

                        <div className="border-l-2 border-rule pl-3 py-0.5 text-[11px] text-ink-muted">
                          <span className="font-mono uppercase text-[10px] text-ink-faint block">
                            Relevance Note
                          </span>
                          {finding.relevanceToProspect}
                        </div>
                      </div>

                      <div className="pt-3 border-t border-rule flex items-center justify-between gap-2 font-mono text-[11px]">
                        <span className="text-ink-faint">
                          {finding.publicationDateAvailable && finding.publicationDate
                            ? formatShortDate(finding.publicationDate)
                            : 'Date unavailable'}
                        </span>
                        <a
                          href={finding.sourceUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-signal hover:underline shrink-0"
                        >
                          <span>Footnote [{idx + 1}]</span>
                          <ArrowUpRight className="h-3 w-3" strokeWidth={1.5} />
                        </a>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Sticky Margin Rail */}
        <aside className="lg:col-span-4 xl:col-span-3 lg:sticky lg:top-16 space-y-4">
          <Sheet className="p-4 space-y-4">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-faint mb-2">
                Dossier Index
              </p>
              <nav className="space-y-1 text-xs" aria-label="Dossier table of contents">
                <a
                  href="#subject-sheet"
                  className="flex items-center justify-between py-1 text-ink-muted hover:text-signal transition-colors"
                >
                  <span>01 · Subject Sheet</span>
                  <span className="font-mono text-[10px] text-ink-faint">§</span>
                </a>
                <a
                  href="#opportunities"
                  className="flex items-center justify-between py-1 text-ink-muted hover:text-signal transition-colors"
                >
                  <span>02 · Opportunities</span>
                  <span className="font-mono text-[10px] text-ink-faint tabular-nums">
                    {opportunities.length}
                  </span>
                </a>
                <a
                  href="#clippings"
                  className="flex items-center justify-between py-1 text-ink-muted hover:text-signal transition-colors"
                >
                  <span>03 · Verified Clippings</span>
                  <span className="font-mono text-[10px] text-ink-faint tabular-nums">
                    {findings.length}
                  </span>
                </a>
              </nav>
            </div>

            {run.companyOverview && (
              <div className="pt-3 border-t border-rule space-y-2">
                <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-faint">
                  Confidence Audit
                </p>
                <Meter level={run.companyOverview.informationConfidence} />
                <p className="font-mono text-[11px] text-ink-faint tabular-nums">
                  {datedCount}/{findings.length} clippings carry dates
                </p>
              </div>
            )}

            {findings.length > 0 && (
              <div className="pt-3 border-t border-rule space-y-2.5">
                <div className="flex items-center justify-between">
                  <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-faint">
                    Clipping Filter
                  </p>
                  {sourceFilter !== 'all' && (
                    <button
                      type="button"
                      onClick={() => setSourceFilter('all')}
                      className="font-mono text-[10px] text-signal hover:underline cursor-pointer"
                    >
                      Reset
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {sourceTypes.map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setSourceFilter(type)}
                      className={`rounded-xs border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider transition-colors cursor-pointer ${
                        sourceFilter === type
                          ? 'bg-ink text-paper border-ink'
                          : 'bg-paper text-ink-muted border-rule hover:border-rule-strong'
                      }`}
                    >
                      {type.replace(/_/g, ' ')}
                    </button>
                  ))}
                </div>
                {sourceFilter !== 'all' && (
                  <label className="flex items-center gap-2 pt-1 text-[11px] text-ink-muted cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={hideNonMatching}
                      onChange={(e) => setHideNonMatching(e.target.checked)}
                      className="accent-[var(--token-signal)]"
                    />
                    <span>Hide non-matching clippings</span>
                  </label>
                )}
              </div>
            )}
          </Sheet>
        </aside>
      </div>
    </div>
  );
}
