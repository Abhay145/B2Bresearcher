import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { RefreshCw } from 'lucide-react';
import { apiClient, ApiClientError } from '../api/client';
import { Button } from '../components/ui/Button';
import { Sheet } from '../components/ui/Sheet';
import { IntegrationBanner } from '../components/ui/States';
import { RunStatusBadge } from '../components/ui/StatusBadge';
import { Tag } from '../components/ui/Tag';
import { useToast } from '../components/ui/ToastProvider';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import type { HealthResponse, RunStatus, SamplePreset } from '../types';
import { formatRelativeTime } from '../utils/formatters';

const formSchema = z.object({
  companyName: z.string().trim().min(2, 'Give us at least two characters for the company name.'),
  fullName: z.string().trim().optional(),
  companyWebsite: z
    .string()
    .trim()
    .optional()
    .refine(
      (val) => !val || /^https?:\/\/.+\..+/i.test(val) || /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(val),
      'That URL looks incomplete — try https://company.com or leave it blank to auto-resolve.'
    ),
  jobTitle: z.string().trim().optional(),
  productDescription: z.string().trim().optional(),
  targetIndustryOrObjective: z.string().trim().optional(),
});

type IntakeForm = {
  fullName: string;
  companyName: string;
  companyWebsite: string;
  jobTitle: string;
  productDescription: string;
  targetIndustryOrObjective: string;
};

const EMPTY_FORM: IntakeForm = {
  fullName: '',
  companyName: '',
  companyWebsite: '',
  jobTitle: '',
  productDescription: '',
  targetIndustryOrObjective: '',
};

export function NewResearchPage({ health }: { health: HealthResponse | null }) {
  useDocumentTitle('Case Intake');

  const navigate = useNavigate();
  const { pushToast } = useToast();

  const [presets, setPresets] = useState<SamplePreset[]>([]);
  const [activePresetId, setActivePresetId] = useState<string | null>(null);
  const [form, setForm] = useState<IntakeForm>(EMPTY_FORM);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [duplicateRun, setDuplicateRun] = useState<{
    existingRunId: string;
    message: string;
    status?: RunStatus;
    recordedAt?: string;
  } | null>(null);

  const typingTimersRef = useRef<number[]>([]);

  const clearTypingTimers = () => {
    for (const id of typingTimersRef.current) {
      window.clearTimeout(id);
    }
    typingTimersRef.current = [];
  };

  useEffect(() => {
    apiClient
      .getSamplePresets()
      .then(setPresets)
      .catch(() => {
        // Non-fatal if presets fail
      });
    return () => clearTypingTimers();
  }, []);

  const validateSingle = (nextForm: IntakeForm, field: keyof IntakeForm) => {
    const parsed = formSchema.safeParse(nextForm);
    if (parsed.success) {
      setFieldErrors((prev) => {
        const copy = { ...prev };
        delete copy[field];
        return copy;
      });
      return;
    }
    const matching = parsed.error.issues.find((i) => i.path[0] === field);
    setFieldErrors((prev) => {
      const copy = { ...prev };
      if (matching) {
        copy[field] = matching.message;
      } else {
        delete copy[field];
      }
      return copy;
    });
  };

  const updateField = (field: keyof IntakeForm, value: string) => {
    clearTypingTimers();
    const next = { ...form, [field]: value };
    setForm(next);
    if (touched[field]) {
      validateSingle(next, field);
    }
  };

  const applyPreset = (preset: SamplePreset) => {
    clearTypingTimers();
    setActivePresetId(preset.id);
    setFieldErrors({});
    setSubmitError(null);
    setDuplicateRun(null);

    const target: IntakeForm = {
      companyName: preset.companyName,
      companyWebsite: preset.companyWebsite ?? '',
      fullName: preset.fullName ?? '',
      jobTitle: preset.jobTitle ?? '',
      targetIndustryOrObjective: preset.targetIndustryOrObjective ?? '',
      productDescription: preset.productDescription ?? '',
    };

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (reducedMotion) {
      setForm(target);
      return;
    }

    setForm(EMPTY_FORM);
    const fields = Object.keys(target) as Array<keyof IntakeForm>;
    let stepDelay = 0;

    fields.forEach((key) => {
      const fullText = target[key];
      if (!fullText) return;
      const chunkSize = Math.max(1, Math.ceil(fullText.length / 10));
      for (let i = chunkSize; i <= fullText.length + chunkSize; i += chunkSize) {
        const slice = fullText.slice(0, Math.min(i, fullText.length));
        const timerId = window.setTimeout(() => {
          setForm((prev) => ({ ...prev, [key]: slice }));
        }, stepDelay);
        typingTimersRef.current.push(timerId);
        stepDelay += 16;
      }
      stepDelay += 28;
    });
  };

  const submitResearch = async (forceRefresh = false) => {
    clearTypingTimers();
    setSubmitError(null);
    setFieldErrors({});
    setDuplicateRun(null);

    const parsed = formSchema.safeParse(form);
    if (!parsed.success) {
      const errs: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'companyName');
        errs[key] = issue.message;
      }
      setFieldErrors(errs);
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiClient.startResearch({
        ...parsed.data,
        forceRefresh,
      });
      pushToast({
        title: 'Wire opened',
        description: `Live investigation running for ${parsed.data.companyName}.`,
        variant: 'success',
      });
      navigate(`/research/${res.researchRunId}/live`);
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'DUPLICATE_RESEARCH_RUN') {
        const existingRunId = String(err.details?.existingRunId ?? '');
        const status = err.details?.status as RunStatus | undefined;
        const recordedAt =
          (err.details?.completedAt as string | undefined) ??
          (err.details?.startedAt as string | undefined);
        setDuplicateRun({
          existingRunId,
          message: err.message,
          status,
          recordedAt,
        });
      } else {
        const msg = err instanceof Error ? err.message : 'Unable to open investigation.';
        setSubmitError(msg);
        pushToast({
          title: 'Intake rejected',
          description: msg,
          variant: 'error',
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void submitResearch(false);
  };

  const inputBase =
    'w-full bg-transparent border-0 border-b border-rule-strong px-0 py-2 text-sm text-ink placeholder:text-ink-faint focus:border-signal focus:outline-none transition-colors';

  return (
    <div className="space-y-7 animate-dossier-enter">
      {/* Masthead */}
      <header className="pb-5 border-b border-rule-strong">
        <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink-faint">
          02 · Case Intake Sheet
        </p>
        <h1 className="mt-1.5 font-serif text-3xl sm:text-4xl font-semibold tracking-tight text-ink leading-[1.08]">
          Open an Investigation
        </h1>
        <p className="mt-1.5 text-sm text-ink-muted max-w-2xl">
          Supply an account and target contact. Our pipeline searches live public records, scores
          verifiable angles, and drafts a grounded note for your desk.
        </p>
      </header>

      <IntegrationBanner health={health} />

      {/* Sample Presets as Paper-Tab Case Files */}
      {presets.length > 0 && (
        <section aria-label="Sample case files">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink-faint">
              Sample Case Files (click to populate)
            </span>
            <span className="font-mono text-[10px] text-ink-faint">
              {presets.length} presets ready
            </span>
          </div>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {presets.map((preset, idx) => {
              const selected = activePresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset)}
                  className={`shrink-0 text-left border border-rule rounded-t-sm rounded-b-xs px-3.5 py-2 transition-colors cursor-pointer ${
                    selected
                      ? 'bg-paper-elevated border-t-2 border-t-signal text-ink shadow-folio'
                      : 'bg-paper-sunken/70 hover:bg-paper-elevated text-ink-muted hover:text-ink'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10px] text-ink-faint tabular-nums">
                      F-{String(idx + 1).padStart(2, '0')}
                    </span>
                    <span className="text-xs font-medium">{preset.label}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Duplicate Run Panel */}
      {duplicateRun && (
        <Sheet className="border-l-4 border-l-ochre bg-ochre-soft/45 p-5" elevated>
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2.5 flex-wrap">
                <Tag tone="ochre">We&apos;ve seen this one</Tag>
                {duplicateRun.status && <RunStatusBadge status={duplicateRun.status} />}
                {duplicateRun.recordedAt && (
                  <span className="font-mono text-[11px] text-ink-faint">
                    Filed {formatRelativeTime(duplicateRun.recordedAt)} (
                    {new Date(duplicateRun.recordedAt).toLocaleDateString()})
                  </span>
                )}
              </div>
              <p className="text-sm text-ink leading-relaxed">{duplicateRun.message}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {duplicateRun.existingRunId && (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => navigate(`/research/${duplicateRun.existingRunId}`)}
                >
                  Open existing file
                </Button>
              )}
              <Button
                variant="secondary"
                size="sm"
                disabled={submitting}
                onClick={() => void submitResearch(true)}
              >
                <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.5} />
                Reopen investigation
              </Button>
            </div>
          </div>
        </Sheet>
      )}

      {submitError && (
        <div
          className="border border-crimson/40 border-l-4 border-l-crimson bg-crimson-soft/50 rounded-sm p-4 text-sm text-ink"
          role="alert"
        >
          <span className="font-mono text-[10px] uppercase tracking-wider text-crimson font-semibold block mb-1">
            Intake Blocked
          </span>
          {submitError}
        </div>
      )}

      {/* Asymmetric Intake Sheet + Margin Guide */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form onSubmit={handleSubmit} className="lg:col-span-8">
          <Sheet className="p-6 sm:p-7 space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div>
                <label className="flex items-baseline gap-2 font-mono text-[11px] uppercase tracking-wider text-ink-muted">
                  <span className="text-signal">01</span>
                  <span>Company Name *</span>
                </label>
                <input
                  type="text"
                  value={form.companyName}
                  onChange={(e) => updateField('companyName', e.target.value)}
                  onBlur={() => {
                    setTouched((t) => ({ ...t, companyName: true }));
                    validateSingle(form, 'companyName');
                  }}
                  placeholder="Linear"
                  className={inputBase}
                />
                {fieldErrors.companyName && (
                  <p className="mt-1.5 text-xs text-ochre font-medium">{fieldErrors.companyName}</p>
                )}
              </div>

              <div>
                <label className="flex items-baseline gap-2 font-mono text-[11px] uppercase tracking-wider text-ink-muted">
                  <span className="text-ink-faint">02</span>
                  <span>Company Website</span>
                </label>
                <input
                  type="text"
                  value={form.companyWebsite}
                  onChange={(e) => updateField('companyWebsite', e.target.value)}
                  onBlur={() => {
                    setTouched((t) => ({ ...t, companyWebsite: true }));
                    validateSingle(form, 'companyWebsite');
                  }}
                  placeholder="https://linear.app (or leave blank)"
                  className={inputBase}
                />
                {fieldErrors.companyWebsite && (
                  <p className="mt-1.5 text-xs text-ochre font-medium">
                    {fieldErrors.companyWebsite}
                  </p>
                )}
              </div>

              <div>
                <label className="flex items-baseline gap-2 font-mono text-[11px] uppercase tracking-wider text-ink-muted">
                  <span className="text-ink-faint">03</span>
                  <span>Prospect Full Name</span>
                </label>
                <input
                  type="text"
                  value={form.fullName}
                  onChange={(e) => updateField('fullName', e.target.value)}
                  placeholder="Karri Saarinen (optional)"
                  className={inputBase}
                />
              </div>

              <div>
                <label className="flex items-baseline gap-2 font-mono text-[11px] uppercase tracking-wider text-ink-muted">
                  <span className="text-ink-faint">04</span>
                  <span>Role / Designation</span>
                </label>
                <input
                  type="text"
                  value={form.jobTitle}
                  onChange={(e) => updateField('jobTitle', e.target.value)}
                  placeholder="VP of Engineering"
                  className={inputBase}
                />
              </div>
            </div>

            <div>
              <label className="flex items-baseline gap-2 font-mono text-[11px] uppercase tracking-wider text-ink-muted">
                <span className="text-ink-faint">05</span>
                <span>Target Industry or Outreach Objective</span>
              </label>
              <input
                type="text"
                value={form.targetIndustryOrObjective}
                onChange={(e) => updateField('targetIndustryOrObjective', e.target.value)}
                placeholder="Enterprise security compliance & release velocity"
                className={inputBase}
              />
            </div>

            <div>
              <label className="flex items-baseline gap-2 font-mono text-[11px] uppercase tracking-wider text-ink-muted">
                <span className="text-ink-faint">06</span>
                <span>Your Product or Service Context</span>
              </label>
              <textarea
                rows={3}
                value={form.productDescription}
                onChange={(e) => updateField('productDescription', e.target.value)}
                placeholder="What you sell and the concrete operational problem it solves..."
                className={`${inputBase} resize-y`}
              />
            </div>

            <div className="pt-4 border-t border-rule flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <p className="font-mono text-[11px] text-ink-faint">
                Pipeline halts rather than fabricating if public evidence is thin.
              </p>
              <Button type="submit" variant="signal" size="lg" disabled={submitting}>
                {submitting ? 'Opening Wire...' : 'Launch Investigation →'}
              </Button>
            </div>
          </Sheet>
        </form>

        {/* Margin Helper Notes */}
        <aside className="lg:col-span-4 space-y-4">
          <div className="border border-rule bg-paper-elevated rounded-sm p-5 space-y-4">
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-signal font-semibold">
              Margin Notes · Intake Tips
            </p>
            <div className="space-y-3 text-xs text-ink-muted leading-relaxed">
              <div>
                <p className="font-mono text-[11px] text-ink font-medium">01–02 · Account Identity</p>
                <p className="mt-0.5">
                  Including the official domain anchors site metadata retrieval and narrows search
                  queries to first-party announcements.
                </p>
              </div>
              <div className="pt-3 border-t border-rule">
                <p className="font-mono text-[11px] text-ink font-medium">03–04 · Subject Role</p>
                <p className="mt-0.5">
                  Leave Prospect Name blank for account-level research, or include their title so the
                  scoring rubric weights <span className="font-mono">roleAlignment</span> accurately.
                </p>
              </div>
              <div className="pt-3 border-t border-rule">
                <p className="font-mono text-[11px] text-ink font-medium">05–06 · Product Fit</p>
                <p className="mt-0.5">
                  Concrete product context lets the analyst score <span className="font-mono">productFit</span>{' '}
                  against real company triggers without inventing claims.
                </p>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
