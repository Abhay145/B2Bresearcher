import React from 'react';
import { RefreshCw } from 'lucide-react';
import type { HealthResponse } from '../../types';
import { Button } from './Button';

export type EmptyIllustration = 'briefing' | 'archive' | 'dossier' | 'desk';

function EmptySvg({ kind }: { kind: EmptyIllustration }) {
  if (kind === 'archive') {
    return (
      <svg viewBox="0 0 96 64" className="h-14 w-20 text-ink-faint" fill="none" aria-hidden="true">
        <rect x="14" y="10" width="68" height="44" rx="2" stroke="currentColor" strokeWidth="1.25" />
        <line x1="14" y1="22" x2="82" y2="22" stroke="currentColor" strokeWidth="1.25" />
        <line x1="22" y1="31" x2="54" y2="31" stroke="currentColor" strokeWidth="1.25" strokeDasharray="3 2" />
        <line x1="22" y1="40" x2="68" y2="40" stroke="currentColor" strokeWidth="1.25" strokeDasharray="3 2" />
        <circle cx="72" cy="16" r="2.5" className="fill-signal" />
      </svg>
    );
  }
  if (kind === 'desk') {
    return (
      <svg viewBox="0 0 96 64" className="h-14 w-20 text-ink-faint" fill="none" aria-hidden="true">
        <path d="M22 10h38l14 14v30H22V10z" stroke="currentColor" strokeWidth="1.25" />
        <path d="M60 10v14h14" stroke="currentColor" strokeWidth="1.25" />
        <line x1="31" y1="32" x2="64" y2="32" stroke="currentColor" strokeWidth="1.25" />
        <line x1="31" y1="40" x2="56" y2="40" stroke="currentColor" strokeWidth="1.25" />
        <rect x="48" y="43" width="18" height="7" stroke="var(--token-signal)" strokeWidth="1.25" />
      </svg>
    );
  }
  if (kind === 'dossier') {
    return (
      <svg viewBox="0 0 96 64" className="h-14 w-20 text-ink-faint" fill="none" aria-hidden="true">
        <path d="M16 14h24l5 5h35v35H16V14z" stroke="currentColor" strokeWidth="1.25" />
        <circle cx="48" cy="36" r="8" stroke="currentColor" strokeWidth="1.25" />
        <line x1="54" y1="42" x2="61" y2="49" stroke="var(--token-signal)" strokeWidth="1.5" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 96 64" className="h-14 w-20 text-ink-faint" fill="none" aria-hidden="true">
      <rect x="14" y="10" width="68" height="44" rx="2" stroke="currentColor" strokeWidth="1.25" />
      <line x1="14" y1="20" x2="82" y2="20" stroke="currentColor" strokeWidth="1.25" />
      <rect x="22" y="27" width="24" height="18" stroke="currentColor" strokeWidth="1.25" />
      <line x1="52" y1="29" x2="74" y2="29" stroke="currentColor" strokeWidth="1.25" />
      <line x1="52" y1="36" x2="70" y2="36" stroke="currentColor" strokeWidth="1.25" />
      <circle cx="34" cy="36" r="3" className="fill-signal" />
    </svg>
  );
}

export function LoadingState({
  message = 'Assembling dossier...',
  variant = 'default',
}: {
  message?: string;
  variant?: 'default' | 'briefing' | 'dossier' | 'archive' | 'desk';
}) {
  return (
    <div className="space-y-4 animate-dossier-enter" role="status" aria-live="polite">
      <div className="flex items-center gap-2 font-mono text-xs text-ink-faint">
        <span className="h-2 w-2 rounded-[1px] bg-signal animate-pulse" aria-hidden="true" />
        <span>{message}</span>
      </div>

      {variant === 'briefing' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 border-y border-rule py-5">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="space-y-2">
                <div className="h-3 w-20 bg-paper-sunken rounded-xs animate-pulse" />
                <div className="h-8 w-16 bg-paper-sunken rounded-xs animate-pulse" />
              </div>
            ))}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 h-64 border border-rule bg-paper-elevated rounded-sm animate-pulse" />
            <div className="h-64 border border-rule bg-paper-elevated rounded-sm animate-pulse" />
          </div>
        </div>
      ) : variant === 'archive' ? (
        <div className="border border-rule bg-paper-elevated rounded-sm divide-y divide-rule">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="flex items-center justify-between px-4 py-3.5 gap-4">
              <div className="h-4 w-44 bg-paper-sunken rounded-xs animate-pulse" />
              <div className="h-3 w-24 bg-paper-sunken rounded-xs animate-pulse" />
              <div className="h-3 w-16 bg-paper-sunken rounded-xs animate-pulse" />
            </div>
          ))}
        </div>
      ) : (
        <div className="border border-rule bg-paper-elevated rounded-sm p-6 space-y-4">
          <div className="h-5 w-1/3 bg-paper-sunken rounded-xs animate-pulse" />
          <div className="h-3 w-2/3 bg-paper-sunken rounded-xs animate-pulse" />
          <div className="h-24 w-full bg-paper-sunken rounded-xs animate-pulse" />
        </div>
      )}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
  illustration = 'briefing',
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
  illustration?: EmptyIllustration;
}) {
  return (
    <div className="flex flex-col items-center justify-center border border-dashed border-rule-strong bg-paper-elevated/60 rounded-sm py-12 px-6 text-center">
      <EmptySvg kind={illustration} />
      <h3 className="mt-4 font-serif text-lg font-semibold text-ink tracking-tight">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm text-ink-muted leading-relaxed">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({
  title = 'Transmission interrupted',
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      className="border border-crimson/40 border-l-4 border-l-crimson bg-crimson-soft/50 rounded-sm p-5"
      role="alert"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-crimson font-semibold">
            Field Error
          </p>
          <h3 className="font-serif text-base font-semibold text-ink">{title}</h3>
          <p className="text-sm text-ink-muted leading-relaxed">{message}</p>
        </div>
        {onRetry && (
          <Button variant="secondary" size="sm" onClick={onRetry} className="shrink-0">
            <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.5} />
            Retry
          </Button>
        )}
      </div>
    </div>
  );
}

export function IntegrationBanner({ health }: { health: HealthResponse | null }) {
  if (!health || health.status === 'ready') return null;

  const missing: Array<{ service: string; detail: string; envKey: string }> = [];
  if (!health.integrations.database.connected) {
    missing.push({
      service: 'MongoDB',
      detail: health.integrations.database.error ?? 'Connection unavailable.',
      envKey: 'MONGODB_URI',
    });
  }
  if (!health.integrations.search.configured) {
    missing.push({
      service: `Search (${health.integrations.search.provider})`,
      detail: health.integrations.search.missingReason ?? 'API key missing.',
      envKey:
        health.integrations.search.provider === 'serper' ? 'SERPER_API_KEY' : 'TAVILY_API_KEY',
    });
  }
  if (!health.integrations.ai.configured) {
    missing.push({
      service: `LLM (${health.integrations.ai.provider})`,
      detail: health.integrations.ai.missingReason ?? 'API key missing.',
      envKey:
        health.integrations.ai.provider === 'gemini' ? 'GEMINI_API_KEY' : 'OPENAI_API_KEY',
    });
  }

  if (missing.length === 0) return null;

  return (
    <aside
      className="border border-ochre/40 border-l-4 border-l-ochre bg-ochre-soft/55 rounded-sm p-4 mb-6"
      aria-label="Editor's Note: Integration configuration"
    >
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="space-y-1.5">
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ochre font-semibold">
            Editor&apos;s Note · Desk Setup Incomplete
          </p>
          <p className="text-sm text-ink leading-snug">
            We refuse to fabricate research when live feeds are offline. Configure the missing keys
            in <code className="font-mono text-xs bg-paper-sunken px-1.5 py-0.5 rounded-xs">.env</code>{' '}
            and restart the API server:
          </p>
          <ul className="pt-1 space-y-1 text-xs text-ink-muted">
            {missing.map((item) => (
              <li key={item.envKey} className="flex items-baseline gap-2 flex-wrap">
                <span className="font-mono text-[11px] font-medium text-ink bg-paper-elevated border border-rule px-1.5 py-0.5 rounded-xs">
                  {item.envKey}
                </span>
                <span>
                  <strong className="font-medium text-ink">{item.service}:</strong> {item.detail}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </aside>
  );
}
