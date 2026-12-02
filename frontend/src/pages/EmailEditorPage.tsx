import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowUpRight, Check, RefreshCw, Trash2 } from 'lucide-react';
import { apiClient } from '../api/client';
import { Button } from '../components/ui/Button';
import { Sheet, SheetHeader } from '../components/ui/Sheet';
import { Stamp } from '../components/ui/Stamp';
import { EmptyState, ErrorState, LoadingState } from '../components/ui/States';
import { Tag } from '../components/ui/Tag';
import { useToast } from '../components/ui/ToastProvider';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import type { EmailDraft, RunDetailsResponse } from '../types';
import { computeWordDiff, extractDomain, formatShortDate } from '../utils/formatters';

const GUIDANCE_CHIPS = [
  { label: 'Shorter', instruction: 'Make the email noticeably shorter (under 110 words).' },
  { label: 'Warmer', instruction: 'Use a warmer, peer-to-peer conversational tone.' },
  { label: 'More direct', instruction: 'Open directly with the concrete observation and tighten the CTA.' },
  {
    label: 'Reference a source',
    instruction: 'Explicitly cite the recent public development from the retrieved sources.',
  },
];

export function EmailEditorPage() {
  const { id } = useParams<{ id: string }>();
  const { pushToast } = useToast();

  const [details, setDetails] = useState<RunDetailsResponse | null>(null);
  const [activeDraft, setActiveDraft] = useState<EmailDraft | null>(null);
  const [hoveredVersion, setHoveredVersion] = useState<EmailDraft | null>(null);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [guidance, setGuidance] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [copiedInline, setCopiedInline] = useState(false);
  const [safetyAcknowledged, setSafetyAcknowledged] = useState(false);

  useDocumentTitle(
    details?.prospect?.companyName ? `${details.prospect.companyName} · The Desk` : 'The Desk'
  );

  const selectDraft = (draft: EmailDraft | null) => {
    setActiveDraft(draft);
    setSubject(draft?.subject ?? '');
    setBody(draft?.body ?? '');
    setSafetyAcknowledged(false);
  };

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const data = await apiClient.getResearchResults(id);
      setDetails(data);
      selectDraft(data.latestDraft);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load draft desk.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCopy = async () => {
    const fullText = `Subject: ${subject}\n\n${body}`;
    try {
      await navigator.clipboard.writeText(fullText);
      setCopiedInline(true);
      window.setTimeout(() => setCopiedInline(false), 2200);
      pushToast({
        title: 'Copied to clipboard',
        description: 'Ready to paste into your mail client.',
        variant: 'success',
      });
    } catch {
      pushToast({
        title: 'Copy unavailable',
        description: 'Select and copy the letter text manually.',
        variant: 'error',
      });
    }
  };

  const handleSave = async (approveFlag?: boolean) => {
    if (!activeDraft) return;
    setSaving(true);
    try {
      const updated = await apiClient.updateDraft(activeDraft._id, {
        subject,
        body,
        ...(approveFlag !== undefined ? { humanApproved: approveFlag } : {}),
      });
      setDetails((prev) =>
        prev
          ? {
              ...prev,
              drafts: prev.drafts.map((d) => (d._id === updated._id ? updated : d)),
              latestDraft: prev.latestDraft?._id === updated._id ? updated : prev.latestDraft,
            }
          : prev
      );
      selectDraft(updated);
      pushToast({
        title:
          approveFlag === true
            ? 'Letter stamped APPROVED'
            : approveFlag === false
              ? 'Approval unlocked for editing'
              : 'Draft edits saved',
        description:
          approveFlag === true
            ? 'Sheet locked. Copy when ready to send manually.'
            : 'Saved to MongoDB.',
        variant: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Save failed',
        description: err instanceof Error ? err.message : 'Could not update draft.',
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleRegenerate = async (opts?: {
    pivotToAccountOutreach?: boolean;
    overrideDepartureGuardrail?: boolean;
  }) => {
    if (!id) return;
    setRegenerating(true);
    try {
      const newDraft = await apiClient.regenerateEmail(id, {
        guidance: guidance.trim() || undefined,
        ...(opts?.pivotToAccountOutreach ? { pivotToAccountOutreach: true } : {}),
        ...(opts?.overrideDepartureGuardrail ? { overrideDepartureGuardrail: true } : {}),
      });
      setGuidance('');
      await load();
      selectDraft(newDraft);
      pushToast({
        title: `Draft v${newDraft.version} composed`,
        description: 'Review citations before stamping approval.',
        variant: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Regeneration failed',
        description: err instanceof Error ? err.message : 'Unable to regenerate draft.',
        variant: 'error',
      });
    } finally {
      setRegenerating(false);
    }
  };

  const handleDelete = async () => {
    if (!activeDraft) return;
    setSaving(true);
    try {
      await apiClient.deleteDraft(activeDraft._id);
      pushToast({
        title: `Draft v${activeDraft.version} discarded`,
        variant: 'info',
      });
      await load();
    } catch (err) {
      pushToast({
        title: 'Delete failed',
        description: err instanceof Error ? err.message : 'Could not delete draft.',
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const appendGuidanceChip = (instruction: string) => {
    setGuidance((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return instruction;
      if (trimmed.includes(instruction)) return prev;
      return `${trimmed} ${instruction}`;
    });
  };

  const diffTokens = useMemo(() => {
    if (!hoveredVersion || !activeDraft || hoveredVersion._id === activeDraft._id) return null;
    return computeWordDiff(hoveredVersion.body, body);
  }, [hoveredVersion, activeDraft, body]);

  if (loading) return <LoadingState message="Setting up the correspondence desk..." variant="desk" />;
  if (error) return <ErrorState title="Desk unavailable" message={error} onRetry={load} />;
  if (!details) return null;

  const { run, prospect, opportunities, drafts } = details;
  const selectedOpp = opportunities.find(
    (o) => o._id === (activeDraft?.opportunityId ?? run.selectedOpportunityId)
  );
  const wordCount = body.trim() ? body.trim().split(/\s+/).length : 0;
  const readSeconds = wordCount > 0 ? Math.max(5, Math.round((wordCount / 200) * 60)) : 0;
  const subjectLen = subject.trim().length;
  const isApproved = Boolean(activeDraft?.humanApproved);
  const safetyWarnings = activeDraft?.safetyWarnings ?? [];
  const approvalLockedByChecklist = !isApproved && safetyWarnings.length > 0 && !safetyAcknowledged;

  return (
    <div className="space-y-6 animate-dossier-enter">
      {/* Masthead */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-rule-strong">
        <div>
          <Link
            to={`/research/${run._id}`}
            className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink-faint hover:text-signal transition-colors"
          >
            ← Back to {prospect?.companyName ?? 'Dossier'}
          </Link>
          <h1 className="mt-1.5 font-serif text-3xl sm:text-4xl font-semibold tracking-tight text-ink leading-[1.08]">
            The Desk
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            {prospect?.fullName ? `${prospect.fullName} · ` : ''}
            {prospect?.companyName}
            {prospect?.jobTitle ? ` (${prospect.jobTitle})` : ''}
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {activeDraft && activeDraft.status !== 'generation_failed' && (
            <Stamp
              label={isApproved ? 'APPROVED' : 'DRAFT · UNSTAMPED'}
              sublabel={isApproved ? formatShortDate(activeDraft.updatedAt) : 'Review required'}
              tone={isApproved ? 'moss' : 'ochre'}
              tilted={isApproved}
            />
          )}
        </div>
      </header>

      {!activeDraft ? (
        run.outreachGuardrail?.blocked && run.outreachGuardrail.reasonCode === 'prospect_departed' ? (
          <Sheet className="border-l-4 border-l-crimson bg-crimson-soft/40 p-6 space-y-4">
            <div className="space-y-1.5">
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-crimson font-semibold">
                Departure Guardrail · Auto-Drafting Blocked
              </p>
              <h2 className="font-serif text-xl font-semibold text-ink">
                {prospect?.fullName ?? 'Target prospect'} appears to have left or changed roles
              </h2>
              <p className="text-sm text-ink-muted leading-relaxed">
                {run.outreachGuardrail.message}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button
                variant="signal"
                size="md"
                disabled={regenerating}
                onClick={() => void handleRegenerate({ pivotToAccountOutreach: true })}
              >
                {regenerating ? 'Composing...' : 'Pivot to Account-Level Leadership Draft'}
              </Button>
              <Button
                variant="secondary"
                size="md"
                disabled={regenerating}
                onClick={() => void handleRegenerate({ overrideDepartureGuardrail: true })}
              >
                Override &amp; Draft for Named Prospect
              </Button>
            </div>
          </Sheet>
        ) : (
          <EmptyState
            illustration="desk"
            title="No letter on the desk"
            description={
              run.status === 'insufficient_data'
                ? 'Drafting was skipped because public evidence was insufficient to ground personalisation.'
                : 'Generate a letter from the top-ranked outreach opportunity.'
            }
            action={
              opportunities.length > 0 ? (
                <Button
                  variant="signal"
                  size="lg"
                  disabled={regenerating}
                  onClick={() => void handleRegenerate()}
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${regenerating ? 'animate-spin' : ''}`}
                    strokeWidth={1.5}
                  />
                  {regenerating ? 'Drafting...' : 'Generate Draft'}
                </Button>
              ) : undefined
            }
          />
        )
      ) : activeDraft.status === 'generation_failed' ? (
        <Sheet className="border-l-4 border-l-crimson bg-crimson-soft/45 p-6 space-y-4">
          <div className="space-y-1">
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-crimson font-semibold">
              Research Preserved · Drafting Halted
            </p>
            <h2 className="font-serif text-xl font-semibold text-ink">
              Dossier is intact, but email drafting failed
            </h2>
            <p className="text-sm text-ink-muted">
              {activeDraft.generationError ?? 'An error interrupted draft generation.'}
            </p>
          </div>
          <Button
            variant="signal"
            size="md"
            disabled={regenerating}
            onClick={() => void handleRegenerate()}
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${regenerating ? 'animate-spin' : ''}`}
              strokeWidth={1.5}
            />
            {regenerating ? 'Retrying...' : 'Retry Draft Generation'}
          </Button>
        </Sheet>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
          {/* Left: Paper Letter Sheet */}
          <div className="lg:col-span-7 xl:col-span-8">
            <Sheet
              className={`relative overflow-hidden transition-colors ${
                isApproved ? 'border-moss/50 bg-paper-sunken/35' : 'bg-paper-elevated'
              }`}
            >
              {/* Letterhead bar */}
              <div className="border-b border-rule px-6 py-4 flex flex-wrap items-center justify-between gap-3 bg-paper-sunken/40">
                <div className="font-mono text-[11px] space-y-0.5">
                  <p className="text-ink-faint">
                    TO:{' '}
                    <span className="text-ink font-medium">
                      {prospect?.fullName ?? prospect?.companyName ?? 'Recipient'}
                    </span>
                    {prospect?.companyName && prospect?.fullName ? ` · ${prospect.companyName}` : ''}
                  </p>
                  <p className="text-ink-faint">
                    DRAFT: <span className="text-ink">v{activeDraft.version}</span> ·{' '}
                    <span className="uppercase">{activeDraft.status.replace(/_/g, ' ')}</span>
                  </p>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {activeDraft.outreachStrategy && activeDraft.outreachStrategy !== 'direct_pitch' && (
                      <Tag tone="signal">
                        {activeDraft.outreachStrategy.replace(/_/g, ' ')}
                      </Tag>
                    )}
                    {activeDraft.temporalBasis && activeDraft.temporalBasis !== 'recent' && (
                      <Tag tone="ochre">
                        {activeDraft.temporalBasis} · evergreen framing
                      </Tag>
                    )}
                  </div>
                </div>

                {isApproved && (
                  <Stamp
                    label="APPROVED"
                    sublabel={formatShortDate(activeDraft.updatedAt)}
                    tone="moss"
                  />
                )}
              </div>

              <div className="p-6 sm:p-8 space-y-6">
                {/* Subject letterhead line */}
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label
                      htmlFor="desk-subject"
                      className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-faint"
                    >
                      Subject Line
                    </label>
                    <span
                      className={`font-mono text-[10px] tabular-nums ${
                        subjectLen > 65 ? 'text-ochre' : 'text-ink-faint'
                      }`}
                    >
                      {subjectLen} chars {subjectLen > 65 ? '(trim for mobile)' : '(ideal)'}
                    </span>
                  </div>
                  <input
                    id="desk-subject"
                    type="text"
                    readOnly={isApproved}
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    className={`w-full bg-transparent border-0 border-b px-0 py-2 font-serif text-lg font-medium text-ink focus:outline-none transition-colors ${
                      isApproved
                        ? 'border-rule text-ink-muted cursor-default'
                        : 'border-rule-strong focus:border-signal'
                    }`}
                  />
                </div>

                {/* Letter Body */}
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <label
                      htmlFor="desk-body"
                      className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-faint"
                    >
                      Correspondence Body
                    </label>
                    <div className="font-mono text-[11px] text-ink-faint tabular-nums flex items-center gap-3">
                      <span>{wordCount} words</span>
                      <span>·</span>
                      <span>~{readSeconds}s read</span>
                    </div>
                  </div>
                  <textarea
                    id="desk-body"
                    rows={13}
                    readOnly={isApproved}
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    className={`w-full bg-transparent border rounded-xs p-4 font-serif text-[15px] leading-[1.7] focus:outline-none transition-colors resize-y ${
                      isApproved
                        ? 'border-rule bg-paper/50 text-ink-muted cursor-default'
                        : 'border-rule-strong text-ink focus:border-signal'
                    }`}
                  />
                </div>

                {/* Desk Actions */}
                <div className="pt-4 border-t border-rule flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <Button variant="primary" size="md" onClick={() => void handleCopy()}>
                      {copiedInline && <Check className="h-3.5 w-3.5" strokeWidth={1.75} />}
                      {copiedInline ? 'Copied' : 'Copy Email'}
                    </Button>

                    {!isApproved && (
                      <Button
                        variant="secondary"
                        size="md"
                        disabled={saving}
                        onClick={() => void handleSave(undefined)}
                      >
                        {saving ? 'Saving...' : 'Save Draft'}
                      </Button>
                    )}
                  </div>

                  <Button
                    variant="danger"
                    size="sm"
                    disabled={saving}
                    onClick={() => void handleDelete()}
                  >
                    <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                    Discard
                  </Button>
                </div>
              </div>
            </Sheet>
          </div>

          {/* Right: Control Rail */}
          <aside className="lg:col-span-5 xl:col-span-4 space-y-5">
            {/* Approval Stamp Ritual */}
            <Sheet className="p-5 space-y-3 border-l-4 border-l-ink">
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-faint">
                Sign-Off Protocol
              </p>
              <p className="text-xs text-ink-muted leading-relaxed">
                Automated sending is permanently off. Stamp this draft once every claim checks out
                against the sources below.
              </p>

              {safetyWarnings.length > 0 && (
                <div className="border border-ochre/40 bg-ochre-soft/45 rounded-xs p-3 space-y-2">
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ochre font-semibold">
                    Guardrail Advisories ({safetyWarnings.length})
                  </p>
                  <ul className="space-y-1 text-[11px] text-ink leading-relaxed list-disc pl-4">
                    {safetyWarnings.map((w, idx) => (
                      <li key={idx}>{w}</li>
                    ))}
                  </ul>
                  {!isApproved && (
                    <label className="flex items-start gap-2 pt-1 text-[11px] text-ink cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={safetyAcknowledged}
                        onChange={(e) => setSafetyAcknowledged(e.target.checked)}
                        className="mt-0.5 accent-[var(--token-signal)]"
                      />
                      <span>I have verified these advisories against the dossier sources.</span>
                    </label>
                  )}
                </div>
              )}

              <Button
                variant={isApproved ? 'secondary' : 'signal'}
                size="lg"
                disabled={saving || approvalLockedByChecklist}
                onClick={() => void handleSave(!isApproved)}
                className="w-full"
              >
                {isApproved ? 'Unlock Sheet for Edits' : 'Stamp as Approved'}
              </Button>
            </Sheet>

            {/* Stacked Paper Version Tabs + Hover Diff */}
            {drafts.length > 0 && (
              <Sheet>
                <SheetHeader
                  index="VER"
                  title={`Revision Stack (${drafts.length})`}
                />
                <div className="p-4 space-y-3">
                  <div className="flex flex-wrap gap-1.5">
                    {drafts.map((d) => {
                      const active = d._id === activeDraft._id;
                      return (
                        <button
                          key={d._id}
                          type="button"
                          onClick={() => selectDraft(d)}
                          onMouseEnter={() => setHoveredVersion(d)}
                          onMouseLeave={() => setHoveredVersion(null)}
                          onFocus={() => setHoveredVersion(d)}
                          onBlur={() => setHoveredVersion(null)}
                          className={`border rounded-t-sm rounded-b-xs px-3 py-1.5 font-mono text-[11px] transition-colors cursor-pointer ${
                            active
                              ? 'bg-paper-elevated border-rule-strong border-t-2 border-t-signal text-ink font-semibold'
                              : 'bg-paper-sunken/70 border-rule text-ink-muted hover:text-ink'
                          }`}
                        >
                          v{d.version}
                          {d.humanApproved ? ' · ✓' : ''}
                        </button>
                      );
                    })}
                  </div>

                  {diffTokens && hoveredVersion && (
                    <div className="border border-rule bg-paper rounded-xs p-3 space-y-1.5">
                      <p className="font-mono text-[10px] uppercase tracking-wider text-signal">
                        Diff: v{hoveredVersion.version} → current v{activeDraft.version}
                      </p>
                      <p className="text-xs leading-relaxed text-ink-muted max-h-40 overflow-y-auto">
                        {diffTokens.map((tok, i) =>
                          tok.kind === 'added' ? (
                            <ins
                              key={i}
                              className="bg-moss-soft text-moss no-underline px-0.5 rounded-[1px]"
                            >
                              {tok.text}
                            </ins>
                          ) : tok.kind === 'removed' ? (
                            <del
                              key={i}
                              className="bg-crimson-soft text-crimson line-through px-0.5 rounded-[1px]"
                            >
                              {tok.text}
                            </del>
                          ) : (
                            <span key={i}>{tok.text}</span>
                          )
                        )}
                      </p>
                    </div>
                  )}
                </div>
              </Sheet>
            )}

            {/* Guided Regeneration */}
            <Sheet>
              <SheetHeader index="NEW" title="Rewrite with Guidance" />
              <div className="p-4 space-y-3">
                <div className="flex flex-wrap gap-1.5">
                  {GUIDANCE_CHIPS.map((chip) => (
                    <button
                      key={chip.label}
                      type="button"
                      onClick={() => appendGuidanceChip(chip.instruction)}
                      className="rounded-xs border border-rule bg-paper-sunken/70 px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-ink-muted hover:border-signal hover:text-signal transition-colors cursor-pointer"
                    >
                      + {chip.label}
                    </button>
                  ))}
                </div>
                <textarea
                  rows={3}
                  value={guidance}
                  onChange={(e) => setGuidance(e.target.value)}
                  placeholder="Optional note to the writer (e.g., open with hiring momentum)..."
                  className="w-full rounded-xs border border-rule-strong bg-paper px-3 py-2 text-xs text-ink placeholder:text-ink-faint focus:border-signal focus:outline-none"
                />
                <Button
                  variant="secondary"
                  size="md"
                  disabled={regenerating}
                  onClick={() => void handleRegenerate()}
                  className="w-full"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${regenerating ? 'animate-spin' : ''}`}
                    strokeWidth={1.5}
                  />
                  {regenerating ? 'Composing...' : 'Compose New Version'}
                </Button>
              </div>
            </Sheet>

            {/* Grounded Angle & Sources */}
            <Sheet>
              <SheetHeader index="SRC" title="Grounded Angle & Citations" />
              <div className="p-4 space-y-3 text-xs">
                {selectedOpp && (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <Tag tone="signal">Angle #{selectedOpp.rank}</Tag>
                      <span className="font-mono text-[11px] font-semibold text-ink tabular-nums">
                        {selectedOpp.relevanceScore}/100
                      </span>
                    </div>
                    <p className="font-serif text-sm font-semibold text-ink pt-1">
                      {selectedOpp.title}
                    </p>
                    <p className="text-ink-muted leading-relaxed">
                      {selectedOpp.supportingEvidence}
                    </p>
                  </div>
                )}

                {activeDraft.referencedDevelopment && (
                  <div className="border-l-2 border-rule-strong pl-3 py-0.5">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-ink-faint block">
                      Referenced Development
                    </span>
                    <p className="mt-0.5 text-ink-muted">{activeDraft.referencedDevelopment}</p>
                  </div>
                )}

                <div className="pt-2 border-t border-rule space-y-1.5">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-ink-faint block">
                    Citations ({activeDraft.supportingSourceUrls.length})
                  </span>
                  {activeDraft.supportingSourceUrls.map((url, idx) => (
                    <a
                      key={url}
                      href={url}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center justify-between gap-2 font-mono text-[11px] text-signal hover:underline"
                    >
                      <span className="truncate">
                        [{idx + 1}] {extractDomain(url)}
                      </span>
                      <ArrowUpRight className="h-3 w-3 shrink-0" strokeWidth={1.5} />
                    </a>
                  ))}
                </div>
              </div>
            </Sheet>
          </aside>
        </div>
      )}
    </div>
  );
}
