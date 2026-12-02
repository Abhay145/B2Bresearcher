import React, { useEffect, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../../hooks/useTheme';
import type { HealthResponse } from '../../types';
import { Button } from '../ui/Button';
import { KeyCap } from '../ui/KeyCap';
import { CommandPalette } from './CommandPalette';
import { ShortcutsModal } from './ShortcutsModal';

const NAV_ENTRIES = [
  { to: '/', index: '01', label: 'Morning Briefing', mobileLabel: 'Briefing' },
  { to: '/research/new', index: '02', label: 'Case Intake', mobileLabel: 'Intake' },
  { to: '/history', index: '03', label: 'The Archive', mobileLabel: 'Archive' },
];

function PressRoomLed({
  code,
  ok,
  detail,
  fixHint,
}: {
  code: string;
  ok: boolean;
  detail: string;
  fixHint: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div
      className="relative"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        onBlur={() => setOpen(false)}
        className="w-full flex items-center justify-between gap-2 py-1 px-1.5 rounded-xs hover:bg-paper-sunken/70 transition-colors cursor-pointer text-left"
        aria-label={`${code} integration ${ok ? 'ready' : 'setup required'}`}
      >
        <span className="flex items-center gap-2">
          <span
            className={`h-2 w-2 rounded-full shrink-0 ${
              ok
                ? 'bg-moss shadow-[0_0_0_2px_var(--token-moss-soft)]'
                : 'bg-ochre shadow-[0_0_0_2px_var(--token-ochre-soft)] animate-pulse'
            }`}
            aria-hidden="true"
          />
          <span className="font-mono text-[10px] tracking-[0.12em] font-medium text-ink">
            {code}
          </span>
        </span>
        <span
          className={`font-mono text-[10px] uppercase tracking-wider ${
            ok ? 'text-moss' : 'text-ochre'
          }`}
        >
          {ok ? 'Ready' : 'Setup'}
        </span>
      </button>

      {open && (
        <div
          role="tooltip"
          className="absolute left-0 bottom-full mb-2 w-56 z-40 rounded-sm border border-rule-strong bg-paper-elevated p-3 shadow-folio text-xs"
        >
          <p className="font-mono text-[10px] uppercase tracking-wider text-ink-faint">
            Press-Room · {code}
          </p>
          <p className="mt-1 text-ink font-medium">{ok ? 'Live feed ready' : 'Configuration needed'}</p>
          <p className="mt-0.5 text-[11px] text-ink-muted leading-snug">{detail}</p>
          {!ok && (
            <p className="mt-2 pt-1.5 border-t border-rule font-mono text-[10px] text-ochre">
              Fix: {fixHint}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export function AppShell({
  health,
  children,
}: {
  health: HealthResponse | null;
  children: React.ReactNode;
}) {
  const { theme, toggleTheme } = useTheme();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
        return;
      }

      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (!isTyping && e.key === '?') {
        e.preventDefault();
        setShortcutsOpen((prev) => !prev);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const mongoOk = Boolean(health?.integrations.database.connected);
  const searchOk = Boolean(health?.integrations.search.configured);
  const aiOk = Boolean(health?.integrations.ai.configured);

  return (
    <div className="min-h-screen flex bg-paper text-ink pb-16 lg:pb-0">
      {/* Desktop Slim Spine */}
      <aside
        className="hidden lg:flex lg:flex-col lg:justify-between lg:w-56 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen border-r border-rule bg-paper-elevated px-4 py-5"
        aria-label="Primary dossier spine"
      >
        <div>
          <Link to="/" className="block pb-5 border-b border-rule group">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-signal font-semibold">
                Vol. 01
              </span>
              <svg
                viewBox="0 0 20 20"
                className="h-4 w-4 text-ink-faint group-hover:text-signal transition-colors"
                fill="none"
                aria-hidden="true"
              >
                <circle cx="10" cy="10" r="6.5" stroke="currentColor" strokeWidth="1.25" />
                <line x1="10" y1="1.5" x2="10" y2="5" stroke="currentColor" strokeWidth="1.25" />
                <line x1="10" y1="15" x2="10" y2="18.5" stroke="currentColor" strokeWidth="1.25" />
                <circle cx="10" cy="10" r="1.75" className="fill-signal" />
              </svg>
            </div>
            <p className="mt-2 font-serif text-xl font-semibold tracking-tight text-ink leading-none">
              SignalReach
            </p>
            <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.14em] text-ink-faint">
              Investigator&apos;s Dossier
            </p>
          </Link>

          <nav className="mt-5 space-y-1" aria-label="Dossier sections">
            {NAV_ENTRIES.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `relative flex items-baseline gap-3 py-2 pl-3 pr-2 rounded-xs transition-colors ${
                    isActive
                      ? 'text-ink font-semibold bg-paper-sunken/70'
                      : 'text-ink-muted hover:text-ink hover:bg-paper-sunken/40'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <span
                      className={`absolute left-0 top-1.5 bottom-1.5 w-0.5 transition-colors ${
                        isActive ? 'bg-signal' : 'bg-transparent'
                      }`}
                      aria-hidden="true"
                    />
                    <span
                      className={`font-mono text-[11px] tabular-nums ${
                        isActive ? 'text-signal' : 'text-ink-faint'
                      }`}
                    >
                      {item.index}
                    </span>
                    <span className="text-[13px] tracking-tight">{item.label}</span>
                  </>
                )}
              </NavLink>
            ))}
          </nav>
        </div>

        {/* Press-room status strip */}
        <div className="space-y-3">
          <div className="border border-rule bg-paper rounded-sm p-2.5">
            <div className="flex items-center justify-between pb-1.5 mb-1.5 border-b border-rule">
              <span className="font-mono text-[9px] uppercase tracking-[0.16em] text-ink-faint">
                Press-Room Status
              </span>
              <span className="font-mono text-[9px] text-ink-faint">
                {[mongoOk, searchOk, aiOk].filter(Boolean).length}/3
              </span>
            </div>
            <div className="space-y-0.5">
              <PressRoomLed
                code="MONGO"
                ok={mongoOk}
                detail={
                  mongoOk
                    ? 'Connected to MongoDB persistence.'
                    : health?.integrations.database.error ?? 'Database disconnected.'
                }
                fixHint="Set MONGODB_URI in .env"
              />
              <PressRoomLed
                code="SEARCH"
                ok={searchOk}
                detail={
                  searchOk
                    ? `Live via ${health?.integrations.search.provider ?? 'tavily'}.`
                    : health?.integrations.search.missingReason ?? 'Search API key missing.'
                }
                fixHint="Set TAVILY_API_KEY or SERPER_API_KEY in .env"
              />
              <PressRoomLed
                code="AI"
                ok={aiOk}
                detail={
                  aiOk
                    ? `${health?.integrations.ai.provider} · ${health?.integrations.ai.model}`
                    : health?.integrations.ai.missingReason ?? 'LLM key missing.'
                }
                fixHint="Set GEMINI_API_KEY or OPENAI_API_KEY in .env"
              />
            </div>
          </div>

          <p className="font-mono text-[10px] text-ink-faint leading-relaxed px-0.5">
            Human approval required. Nothing leaves this desk unverified.
          </p>
        </div>
      </aside>

      {/* Main Folio Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 flex h-12 items-center justify-between gap-3 border-b border-rule bg-paper/95 backdrop-blur-xs px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <Link to="/" className="lg:hidden font-serif text-base font-semibold text-ink shrink-0">
              SignalReach
            </Link>
            <span className="hidden sm:inline font-mono text-[11px] uppercase tracking-[0.12em] text-ink-faint truncate">
              Editorial Briefing · Source-Grounded Outreach
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="inline-flex items-center gap-2 rounded-xs border border-rule bg-paper-elevated px-2.5 py-1 text-xs text-ink-muted hover:text-ink hover:border-rule-strong transition-colors cursor-pointer"
              aria-label="Open command palette"
            >
              <span className="hidden sm:inline font-mono text-[11px]">Jump / Search</span>
              <KeyCap>⌘K</KeyCap>
            </button>

            <button
              type="button"
              onClick={() => setShortcutsOpen(true)}
              className="hidden sm:inline-flex items-center justify-center rounded-xs border border-rule bg-paper-elevated px-2 py-1 text-xs text-ink-muted hover:text-ink hover:border-rule-strong transition-colors cursor-pointer"
              aria-label="Keyboard shortcuts"
              title="Keyboard shortcuts (?)"
            >
              <KeyCap>?</KeyCap>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex items-center gap-1.5 rounded-xs border border-rule bg-paper-elevated px-2.5 py-1 font-mono text-[11px] text-ink-muted hover:text-ink hover:border-rule-strong transition-colors cursor-pointer"
              aria-label={`Switch to ${theme === 'dark' ? 'Day Paper' : 'Night Desk'} theme`}
              title={theme === 'dark' ? 'Switch to Day Paper' : 'Switch to Night Desk'}
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="h-3.5 w-3.5 text-ochre" strokeWidth={1.5} />
                  <span className="hidden md:inline">Day Paper</span>
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5" strokeWidth={1.5} />
                  <span className="hidden md:inline">Night Desk</span>
                </>
              )}
            </button>

            <Link to="/research/new" className="hidden sm:inline-block">
              <Button variant="signal" size="sm">
                New Case
              </Button>
            </Link>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-10 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Tab Bar */}
      <nav
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-rule bg-paper-elevated/95 backdrop-blur-xs grid grid-cols-3"
        aria-label="Mobile navigation"
      >
        {NAV_ENTRIES.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/'}
            className={({ isActive }) =>
              `relative flex flex-col items-center justify-center py-2.5 text-center transition-colors ${
                isActive ? 'text-ink font-semibold' : 'text-ink-muted'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <span
                  className={`absolute top-0 inset-x-6 h-0.5 ${
                    isActive ? 'bg-signal' : 'bg-transparent'
                  }`}
                  aria-hidden="true"
                />
                <span
                  className={`font-mono text-[10px] tabular-nums ${
                    isActive ? 'text-signal' : 'text-ink-faint'
                  }`}
                >
                  {item.index}
                </span>
                <span className="text-[11px] tracking-tight mt-0.5">{item.mobileLabel}</span>
              </>
            )}
          </NavLink>
        ))}
      </nav>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        theme={theme}
        onToggleTheme={toggleTheme}
        onOpenShortcuts={() => setShortcutsOpen(true)}
      />

      <ShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
    </div>
  );
}
