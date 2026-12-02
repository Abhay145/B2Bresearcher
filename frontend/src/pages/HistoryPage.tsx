import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { apiClient } from '../api/client';
import { Button } from '../components/ui/Button';
import { KeyCap } from '../components/ui/KeyCap';
import { Sheet } from '../components/ui/Sheet';
import { EmptyState, ErrorState, LoadingState } from '../components/ui/States';
import { RunStatusBadge } from '../components/ui/StatusBadge';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import type { HistoryItem } from '../types';
import { extractDomain, formatRelativeTime } from '../utils/formatters';

export function HistoryPage() {
  useDocumentTitle('The Archive');

  const [searchParams, setSearchParams] = useSearchParams();
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [items, setItems] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState(() => searchParams.get('q') ?? '');
  const [statusFilter, setStatusFilter] = useState(() => searchParams.get('status') ?? 'all');
  const [peekItem, setPeekItem] = useState<HistoryItem | null>(null);

  // Persist filters into URL query params
  useEffect(() => {
    const next = new URLSearchParams();
    if (search.trim()) next.set('q', search.trim());
    if (statusFilter && statusFilter !== 'all') next.set('status', statusFilter);
    setSearchParams(next, { replace: true });
  }, [search, statusFilter, setSearchParams]);

  // "/" focuses archive search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== '/') return;
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isTyping) return;
      e.preventDefault();
      searchInputRef.current?.focus();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiClient.getHistory({
        status: statusFilter,
        search: search.trim() || undefined,
      });
      setItems(data);
      setPeekItem((prev) => (prev ? data.find((d) => d.id === prev.id) ?? data[0] ?? null : data[0] ?? null));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch archive ledger.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 180);
    return () => window.clearTimeout(timer);
  }, [load]);

  const hasFilters = Boolean(search.trim()) || statusFilter !== 'all';

  return (
    <div className="space-y-6 animate-dossier-enter">
      {/* Masthead */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-rule-strong">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink-faint">
            03 · Permanent Ledger
          </p>
          <h1 className="mt-1.5 font-serif text-3xl sm:text-4xl font-semibold tracking-tight text-ink leading-[1.08]">
            The Archive
          </h1>
          <p className="mt-1.5 text-sm text-ink-muted">
            Every active, partial, and closed investigation persisted in MongoDB.
          </p>
        </div>
        <Link to="/research/new" className="shrink-0">
          <Button variant="signal" size="md">
            Open New Case
          </Button>
        </Link>
      </header>

      {/* Single Filter Toolbar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-0 border border-rule-strong bg-paper-elevated rounded-sm overflow-hidden">
        <div className="relative flex-1 flex items-center border-b sm:border-b-0 sm:border-r border-rule">
          <span className="pl-3.5 font-mono text-[10px] uppercase tracking-wider text-ink-faint shrink-0">
            Find
          </span>
          <input
            ref={searchInputRef}
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Company, subject, or outreach angle..."
            className="w-full bg-transparent px-3 py-2.5 text-sm text-ink placeholder:text-ink-faint focus:outline-none"
          />
          <div className="pr-3 shrink-0 hidden sm:flex items-center">
            <KeyCap>/</KeyCap>
          </div>
        </div>

        <div className="flex items-center px-3 py-2 sm:py-0 gap-2 bg-paper-sunken/40">
          <label
            htmlFor="archive-status"
            className="font-mono text-[10px] uppercase tracking-wider text-ink-faint shrink-0"
          >
            Status
          </label>
          <select
            id="archive-status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="bg-transparent py-2 pr-2 font-mono text-xs text-ink focus:outline-none cursor-pointer"
          >
            <option value="all">All ({items.length})</option>
            <option value="completed">Filed (Completed)</option>
            <option value="running">Live Wire</option>
            <option value="partial">Partial</option>
            <option value="insufficient_data">Thin Signal</option>
            <option value="failed">Halted</option>
          </select>
        </div>
      </div>

      {loading ? (
        <LoadingState message="Scanning archive ledger..." variant="archive" />
      ) : error ? (
        <ErrorState title="Archive ledger unreachable" message={error} onRetry={load} />
      ) : items.length === 0 ? (
        <EmptyState
          illustration="archive"
          title={hasFilters ? 'No matching dossiers' : 'The archive is empty'}
          description={
            hasFilters
              ? 'No filed cases match your current search or status filter.'
              : 'Once you run your first investigation, every dossier and draft will be indexed here.'
          }
          action={
            hasFilters ? (
              <Button
                variant="secondary"
                size="md"
                onClick={() => {
                  setSearch('');
                  setStatusFilter('all');
                }}
              >
                Clear filters
              </Button>
            ) : (
              <Link to="/research/new">
                <Button variant="signal" size="md">
                  Open First Case
                </Button>
              </Link>
            )
          }
        />
      ) : (
        <div className="space-y-4">
          {/* Row Quick-Peek Strip */}
          {peekItem && (
            <div className="border border-rule bg-paper-sunken/50 rounded-sm px-4 py-3 flex flex-col md:flex-row md:items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
                <span className="font-mono text-[10px] uppercase tracking-wider text-signal font-semibold">
                  Quick-Peek #{peekItem.id.slice(-6)}
                </span>
                <span className="font-serif text-sm font-semibold text-ink">
                  {peekItem.companyName}
                </span>
                {peekItem.companyWebsite && (
                  <span className="font-mono text-[11px] text-ink-faint">
                    {extractDomain(peekItem.companyWebsite)}
                  </span>
                )}
                {peekItem.selectedOpportunity ? (
                  <span className="text-ink-muted truncate">
                    Angle ({peekItem.selectedOpportunity.relevanceScore}/100):{' '}
                    {peekItem.selectedOpportunity.title}
                  </span>
                ) : peekItem.error ? (
                  <span className="text-crimson truncate">{peekItem.error}</span>
                ) : (
                  <span className="font-mono text-[11px] text-ink-faint">
                    Filed {formatRelativeTime(peekItem.completedAt ?? peekItem.createdAt)}
                  </span>
                )}
              </div>

              <span className="font-mono text-[11px] text-ink-faint shrink-0">
                {peekItem.emailDraft
                  ? peekItem.emailDraft.humanApproved
                    ? 'Email stamped APPROVED'
                    : `Draft: ${peekItem.emailDraft.status.replace(/_/g, ' ')}`
                  : 'No draft yet'}
              </span>
            </div>
          )}

          {/* Dense Ledger Table */}
          <Sheet className="overflow-hidden">
            <div className="overflow-x-auto max-h-[65vh]">
              <table className="w-full text-left border-collapse">
                <thead className="sticky top-0 z-10 bg-paper-sunken border-b border-rule-strong">
                  <tr className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-faint">
                    <th className="py-3 px-4">Case ID</th>
                    <th className="py-3 px-4">Account &amp; Subject</th>
                    <th className="py-3 px-4">Filed</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Primary Angle</th>
                    <th className="py-3 px-4">Desk</th>
                    <th className="py-3 px-4 text-right">Files</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-rule text-xs">
                  {items.map((item) => {
                    const isPeeked = peekItem?.id === item.id;
                    return (
                      <tr
                        key={item.id}
                        onMouseEnter={() => setPeekItem(item)}
                        onFocus={() => setPeekItem(item)}
                        className={`transition-colors ${
                          isPeeked ? 'bg-paper-sunken/55' : 'hover:bg-paper-sunken/35'
                        }`}
                      >
                        <td className="py-3 px-4 font-mono text-[11px] text-ink-faint tabular-nums whitespace-nowrap">
                          {item.id.slice(-6)}
                        </td>
                        <td className="py-3 px-4 min-w-[180px]">
                          <p className="font-serif text-sm font-semibold text-ink">
                            {item.companyName}
                          </p>
                          <p className="text-[11px] text-ink-muted">
                            {item.prospectName ?? 'Account-level'}
                            {item.jobTitle ? ` · ${item.jobTitle}` : ''}
                          </p>
                        </td>
                        <td className="py-3 px-4 font-mono text-[11px] text-ink-muted whitespace-nowrap tabular-nums">
                          {new Date(item.createdAt).toLocaleDateString()}
                          <span className="block text-[10px] text-ink-faint">
                            {new Date(item.createdAt).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <RunStatusBadge status={item.status} />
                        </td>
                        <td className="py-3 px-4 max-w-xs">
                          {item.selectedOpportunity ? (
                            <div>
                              <span className="font-mono text-[11px] font-semibold text-signal tabular-nums">
                                {item.selectedOpportunity.relevanceScore}/100
                              </span>
                              <p className="text-ink-muted truncate mt-0.5">
                                {item.selectedOpportunity.title}
                              </p>
                            </div>
                          ) : (
                            <span className="font-mono text-[11px] text-ink-faint">—</span>
                          )}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap font-mono text-[11px]">
                          {item.emailDraft ? (
                            <span
                              className={
                                item.emailDraft.humanApproved
                                  ? 'text-moss font-semibold'
                                  : item.emailDraft.status === 'generation_failed'
                                    ? 'text-crimson'
                                    : 'text-ink-muted'
                              }
                            >
                              {item.emailDraft.humanApproved
                                ? 'APPROVED'
                                : item.emailDraft.status.replace(/_/g, ' ').toUpperCase()}
                            </span>
                          ) : (
                            <span className="text-ink-faint">—</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2 font-mono text-[11px]">
                            {item.status === 'running' || item.status === 'queued' ? (
                              <Link
                                to={`/research/${item.id}/live`}
                                className="text-signal hover:underline"
                              >
                                Wire →
                              </Link>
                            ) : (
                              <Link
                                to={`/research/${item.id}`}
                                className="inline-flex items-center gap-0.5 text-ink hover:text-signal hover:underline"
                              >
                                <span>Dossier</span>
                                <ArrowUpRight className="h-3 w-3" strokeWidth={1.5} />
                              </Link>
                            )}
                            {item.emailDraft && (
                              <Link
                                to={`/research/${item.id}/email`}
                                className="text-ink-muted hover:text-signal hover:underline"
                              >
                                Desk
                              </Link>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Sheet>
        </div>
      )}
    </div>
  );
}
