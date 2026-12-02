import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiClient } from '../../api/client';
import type { HistoryItem } from '../../types';
import type { ThemeMode } from '../../hooks/useTheme';
import { KeyCap } from '../ui/KeyCap';
import { RunStatusBadge } from '../ui/StatusBadge';

interface PaletteAction {
  id: string;
  group: 'Navigation' | 'Desk Controls' | 'Filed Runs';
  title: string;
  subtitle?: string;
  hint?: string;
  runStatus?: HistoryItem['status'];
  onSelect: () => void;
}

export function CommandPalette({
  open,
  onClose,
  theme,
  onToggleTheme,
  onOpenShortcuts,
}: {
  open: boolean;
  onClose: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenShortcuts: () => void;
}) {
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [runs, setRuns] = useState<HistoryItem[]>([]);
  const [loadingRuns, setLoadingRuns] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActiveIndex(0);
    window.setTimeout(() => inputRef.current?.focus(), 10);

    let cancelled = false;
    setLoadingRuns(true);
    apiClient
      .getHistory()
      .then((items) => {
        if (!cancelled) setRuns(items.slice(0, 20));
      })
      .catch(() => {
        if (!cancelled) setRuns([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingRuns(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open]);

  const actions = useMemo<PaletteAction[]>(() => {
    const q = query.trim().toLowerCase();

    const baseActions: PaletteAction[] = [
      {
        id: 'nav-dashboard',
        group: 'Navigation',
        title: '01 · Morning Briefing',
        subtitle: 'Dashboard overview & active dispatches',
        hint: '/',
        onSelect: () => {
          navigate('/');
          onClose();
        },
      },
      {
        id: 'nav-new',
        group: 'Navigation',
        title: '02 · Case Intake',
        subtitle: 'Open a new prospect investigation',
        hint: '/research/new',
        onSelect: () => {
          navigate('/research/new');
          onClose();
        },
      },
      {
        id: 'nav-history',
        group: 'Navigation',
        title: '03 · The Archive',
        subtitle: 'Browse all filed and running investigations',
        hint: '/history',
        onSelect: () => {
          navigate('/history');
          onClose();
        },
      },
      {
        id: 'ctrl-theme',
        group: 'Desk Controls',
        title: theme === 'dark' ? 'Switch to Day Paper' : 'Switch to Night Desk',
        subtitle: 'Toggle editorial light/dark paper theme',
        onSelect: () => {
          onToggleTheme();
          onClose();
        },
      },
      {
        id: 'ctrl-shortcuts',
        group: 'Desk Controls',
        title: 'Field Manual · Keyboard Shortcuts',
        subtitle: 'View available key bindings',
        hint: '?',
        onSelect: () => {
          onClose();
          onOpenShortcuts();
        },
      },
    ];

    const runActions: PaletteAction[] = runs.map((r) => {
      const target =
        r.status === 'queued' || r.status === 'running'
          ? `/research/${r.id}/live`
          : `/research/${r.id}`;
      return {
        id: `run-${r.id}`,
        group: 'Filed Runs',
        title: r.companyName,
        subtitle: [r.prospectName, r.selectedOpportunity?.title].filter(Boolean).join(' · ') || 'Case file',
        runStatus: r.status,
        onSelect: () => {
          navigate(target);
          onClose();
        },
      };
    });

    const combined = [...baseActions, ...runActions];
    if (!q) return combined;
    return combined.filter(
      (a) =>
        a.title.toLowerCase().includes(q) ||
        (a.subtitle?.toLowerCase().includes(q) ?? false) ||
        a.group.toLowerCase().includes(q)
    );
  }, [query, runs, theme, navigate, onClose, onToggleTheme, onOpenShortcuts]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) return null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (actions.length === 0 ? 0 : (prev + 1) % actions.length));
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) =>
        actions.length === 0 ? 0 : (prev - 1 + actions.length) % actions.length
      );
      return;
    }
    if (e.key === 'Enter' && actions[activeIndex]) {
      e.preventDefault();
      actions[activeIndex].onSelect();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4 bg-ink/40 backdrop-blur-[1px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
    >
      <div
        className="w-full max-w-xl rounded-sm border border-rule-strong bg-paper-elevated shadow-folio overflow-hidden animate-dossier-enter"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <div className="flex items-center gap-3 border-b border-rule px-4 py-3">
          <span className="font-mono text-[11px] uppercase tracking-wider text-signal font-semibold">
            CMD
          </span>
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to page, search company or prospect..."
            className="flex-1 bg-transparent text-sm text-ink placeholder:text-ink-faint focus:outline-none"
          />
          <KeyCap>Esc</KeyCap>
        </div>

        <div className="max-h-80 overflow-y-auto divide-y divide-rule">
          {actions.length === 0 ? (
            <div className="px-4 py-8 text-center">
              <p className="font-mono text-xs text-ink-faint">
                {loadingRuns ? 'Checking filed dossiers...' : 'No matching page or case file.'}
              </p>
            </div>
          ) : (
            actions.map((action, idx) => {
              const active = idx === activeIndex;
              return (
                <button
                  key={action.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={action.onSelect}
                  className={`w-full text-left px-4 py-2.5 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                    active ? 'bg-paper-sunken' : 'hover:bg-paper-sunken/50'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[10px] uppercase tracking-wider text-ink-faint">
                        {action.group}
                      </span>
                      <span className="text-ink-faint text-xs">·</span>
                      <span className="text-sm font-medium text-ink truncate">{action.title}</span>
                    </div>
                    {action.subtitle && (
                      <p className="text-xs text-ink-muted truncate mt-0.5">{action.subtitle}</p>
                    )}
                  </div>
                  <div className="shrink-0 flex items-center gap-2">
                    {action.runStatus && <RunStatusBadge status={action.runStatus} />}
                    {action.hint && <KeyCap>{action.hint}</KeyCap>}
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between border-t border-rule bg-paper-sunken/60 px-4 py-2 font-mono text-[10px] text-ink-faint">
          <span>↑↓ Navigate · ↵ Open</span>
          <span>{loadingRuns ? 'Syncing archive...' : `${runs.length} recent cases indexed`}</span>
        </div>
      </div>
    </div>
  );
}
