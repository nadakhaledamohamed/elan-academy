'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Inbox, RefreshCw, Search } from 'lucide-react';
import { cn } from '@/lib/cn';
import { admin, type Paged } from '@/lib/admin/client';
import { BTN_QUIET, CARD, INPUT, Spinner, useProblemText } from './ui';
import { useAdminText } from './text';

export type Column<T> = {
  key: string;
  header: string;
  /** The API's name for this sort order; leave out for columns that cannot be sorted. */
  sort?: string;
  /** Hidden on narrow screens; the row still opens the full details. */
  wide?: boolean;
  className?: string;
  cell: (row: T) => ReactNode;
};
export type Filter =
  | { kind?: 'select'; key: string; label: string; options: { value: string; label: string }[] }
  | { kind: 'date'; key: string; label: string };

const PAGE_SIZE = 20;

/**
 * A list read from the admin API. Searching, filtering, sorting and paging are all done by the
 * server: this component only sends the choices and shows the page that comes back.
 */
export function DataTable<T>({ path, columns, rowKey, filters = [], searchable = true, defaultSort, onRow, reload = 0, rowLabel }: {
  path: string;
  columns: Column<T>[];
  rowKey: (row: T) => string;
  filters?: Filter[];
  searchable?: boolean;
  defaultSort?: { key: string; desc: boolean };
  onRow?: (row: T) => void;
  /** Change this number to read the list again (after a save). */
  reload?: number;
  rowLabel?: (row: T) => string;
}) {
  const t = useAdminText();
  const problemText = useProblemText();
  const [typed, setTyped] = useState('');
  const [search, setSearch] = useState('');
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const [sort, setSort] = useState(defaultSort ?? null);
  const [page, setPage] = useState(1);
  const [state, setState] = useState<{ phase: 'loading' | 'ready' | 'error'; data: Paged<T> | null; error: string }>({ phase: 'loading', data: null, error: '' });
  const [again, setAgain] = useState(0);
  const latest = useRef(0);

  // Wait for a pause in typing before asking the server.
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(typed.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [typed]);

  const filterKey = JSON.stringify(chosen);
  useEffect(() => {
    const ticket = ++latest.current;
    setState((s) => ({ ...s, phase: 'loading', error: '' }));
    const q = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
    if (search) q.set('search', search);
    if (sort) {
      q.set('sort', sort.key);
      q.set('dir', sort.desc ? 'desc' : 'asc');
    }
    for (const [key, value] of Object.entries(JSON.parse(filterKey) as Record<string, string>)) {
      if (!value) continue;
      // A chosen day means the whole of that day in the admin's own time zone.
      if (key === 'from') q.set(key, new Date(`${value}T00:00:00`).toISOString());
      else if (key === 'to') q.set(key, new Date(new Date(`${value}T00:00:00`).getTime() + 86_400_000).toISOString());
      else q.set(key, value);
    }
    admin<Paged<T>>('GET', `${path}?${q}`).then((res) => {
      if (ticket !== latest.current) return; // an older answer arriving late
      if (res.ok) setState({ phase: 'ready', data: res.data, error: '' });
      else setState((s) => ({ phase: 'error', data: s.data, error: problemText(res.status, res.problem) || t.common.error }));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, page, search, sort, filterKey, reload, again]);

  const toggleSort = useCallback((key: string) => {
    setSort((s) => (s?.key === key ? { key, desc: !s.desc } : { key, desc: false }));
    setPage(1);
  }, []);

  const data = state.data;
  const pages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;
  const filtered = !!search || Object.values(chosen).some(Boolean);
  const clear = () => {
    setTyped('');
    setSearch('');
    setChosen({});
    setPage(1);
  };

  return (
    <div className={cn(CARD, 'overflow-hidden')}>
      <div className="flex flex-wrap items-end gap-3 border-b border-line/20 p-4">
        {searchable && (
          <label className="relative min-w-[200px] flex-1">
            <span className="sr-only">{t.common.search}</span>
            <Search size={16} aria-hidden="true" className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-muted" />
            <input type="search" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={t.common.search} maxLength={100} className={cn(INPUT, '!ps-10')} />
          </label>
        )}
        {filters.map((f) => (
          <label key={f.key} className="min-w-[150px]">
            <span className="mb-1 block text-[0.78rem] font-semibold text-muted">{f.label}</span>
            {f.kind === 'date' ? (
              <input type="date" value={chosen[f.key] ?? ''} onChange={(e) => { setChosen((c) => ({ ...c, [f.key]: e.target.value })); setPage(1); }} className={INPUT} />
            ) : (
              <select value={chosen[f.key] ?? ''} onChange={(e) => { setChosen((c) => ({ ...c, [f.key]: e.target.value })); setPage(1); }} className={INPUT}>
                <option value="">{t.common.all}</option>
                {f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            )}
          </label>
        ))}
        <button type="button" className={cn(BTN_QUIET, '!px-3')} onClick={() => setAgain((n) => n + 1)} aria-label={t.common.retry} title={t.common.retry}>
          <RefreshCw size={16} aria-hidden="true" className={state.phase === 'loading' ? 'animate-spin' : ''} />
        </button>
      </div>

      {state.phase === 'error' && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 border-b border-line/20 bg-[#d9654f]/10 px-4 py-3 text-[0.92rem] font-medium">
          <span>{state.error}</span>
          <button type="button" className={BTN_QUIET} onClick={() => setAgain((n) => n + 1)}>{t.common.retry}</button>
        </div>
      )}

      <div className="overflow-x-auto" aria-busy={state.phase === 'loading'}>
        <table className="w-full border-collapse text-start text-[0.92rem]">
          <thead>
            <tr className="border-b border-line/20 text-[0.78rem] uppercase tracking-wide text-muted">
              {columns.map((c) => (
                <th key={c.key} scope="col" aria-sort={c.sort && sort?.key === c.sort ? (sort.desc ? 'descending' : 'ascending') : undefined} className={cn('whitespace-nowrap px-4 py-3 text-start font-semibold', c.wide && 'hidden md:table-cell', c.className)}>
                  {c.sort ? (
                    <button type="button" onClick={() => toggleSort(c.sort!)} className="inline-flex items-center gap-1.5 uppercase tracking-wide hover:text-ink" title={`${t.common.sortBy}: ${c.header}`}>
                      {c.header}
                      {sort?.key === c.sort ? (sort.desc ? <ArrowDown size={13} aria-hidden="true" /> : <ArrowUp size={13} aria-hidden="true" />) : <span className="w-[13px]" />}
                    </button>
                  ) : c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {!data && state.phase === 'loading' && Array.from({ length: 6 }, (_, i) => (
              <tr key={i} className="border-b border-line/10">
                {columns.map((c) => (
                  <td key={c.key} className={cn('px-4 py-4', c.wide && 'hidden md:table-cell')}><span className="block h-3.5 w-full max-w-[140px] animate-pulse rounded bg-ink/10" /></td>
                ))}
              </tr>
            ))}
            {data?.items.map((row) => (
              <tr
                key={rowKey(row)}
                tabIndex={onRow ? 0 : undefined}
                role={onRow ? 'button' : undefined}
                aria-label={onRow && rowLabel ? `${t.common.details}: ${rowLabel(row)}` : undefined}
                onClick={onRow ? () => onRow(row) : undefined}
                onKeyDown={onRow ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onRow(row); } } : undefined}
                className={cn('border-b border-line/10 last:border-0', onRow && 'cursor-pointer hover:bg-ink/[0.04] focus-visible:bg-ink/[0.06] focus-visible:outline-none', state.phase === 'loading' && 'opacity-60')}
              >
                {columns.map((c) => <td key={c.key} className={cn('px-4 py-3.5 align-middle', c.wide && 'hidden md:table-cell', c.className)}>{c.cell(row)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
        {data && data.items.length === 0 && state.phase !== 'loading' && (
          <div className="flex flex-col items-center gap-3 px-6 py-14 text-center text-muted">
            <Inbox size={30} aria-hidden="true" />
            <p className="font-medium">{filtered ? t.common.emptyFiltered : t.common.empty}</p>
            {filtered && <button type="button" className={BTN_QUIET} onClick={clear}>{t.common.clear}</button>}
          </div>
        )}
        {!data && state.phase === 'loading' && <p className="sr-only" role="status">{t.common.loading}</p>}
      </div>

      {data && data.total > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line/20 px-4 py-3 text-[0.88rem] text-muted">
          <span className="flex items-center gap-2">
            {state.phase === 'loading' && <Spinner />}
            <bdi>{data.total}</bdi> {t.common.results}
          </span>
          <div className="flex items-center gap-2">
            <button type="button" className={cn(BTN_QUIET, '!min-h-[38px] !px-2.5')} disabled={page <= 1} onClick={() => setPage((p) => p - 1)} aria-label={t.common.prev}>
              <ChevronLeft size={17} aria-hidden="true" className="rtl:rotate-180" />
            </button>
            <span>{t.common.page} <bdi>{data.pageNumber}</bdi> {t.common.of} <bdi>{pages}</bdi></span>
            <button type="button" className={cn(BTN_QUIET, '!min-h-[38px] !px-2.5')} disabled={page >= pages} onClick={() => setPage((p) => p + 1)} aria-label={t.common.next}>
              <ChevronRight size={17} aria-hidden="true" className="rtl:rotate-180" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
