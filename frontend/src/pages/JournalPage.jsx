import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  getPaginationRowModel,
  flexRender,
} from '@tanstack/react-table';
import {
  Search,
  PlusCircle,
  ArrowUpDown,
  ArrowUpRight,
  ArrowDownRight,
  Pencil,
  Eye,
  ChevronLeft,
  ChevronRight,
  X,
} from 'lucide-react';
import { apiRequest, getCachedResponse } from '../services/api.js';
import { useApp } from '../hooks/useApp.jsx';
import TradeDetailDrawer from '../components/TradeDetailDrawer.jsx';
import EmptyState from '../components/EmptyState.jsx';
import {
  SESSIONS,
  ENTRY_MODELS,
  formatCurrency,
  formatR,
  formatPrice,
  pnlColorClass,
} from '../utils/format.js';

export default function JournalPage() {
  const navigate = useNavigate();
  const { settings, instrumentsMap, notify, refreshTick, triggerRefresh } = useApp();
  const currency = settings?.account_currency || 'USD';

  const [trades, setTrades] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedTrade, setSelectedTrade] = useState(null);
  const [sorting, setSorting] = useState([{ id: 'trade_date', desc: true }]);

  const [filters, setFilters] = useState({
    search: '',
    instrument: 'all',
    session: 'all',
    setup: 'all',
    result: 'all',
    status: 'all',
    from: '',
    to: '',
  });
  const [debouncedSearch, setDebouncedSearch] = useState('');

  // Debounce search text to avoid firing an API request on every keystroke
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(filters.search), 200);
    return () => clearTimeout(t);
  }, [filters.search]);

  const loadTrades = useCallback(async () => {
    const params = new URLSearchParams();
    params.set('includeScreenshots', 'false');
    Object.entries({ ...filters, search: debouncedSearch }).forEach(([k, v]) => {
      if (v && v !== 'all') params.set(k, v);
    });
    const url = `/api/trades?${params.toString()}`;
    const cached = getCachedResponse(url);
    if (cached?.data) {
      setTrades(cached.data);
      setLoading(false);
    } else if (trades.length === 0) {
      setLoading(true);
    }
    try {
      const res = await apiRequest(url);
      setTrades(res.data || []);
    } catch (err) {
      notify(err.message || 'Failed to load trades', 'error');
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters.instrument, filters.session, filters.setup, filters.result, filters.status, filters.from, filters.to, debouncedSearch, notify]);

  useEffect(() => {
    loadTrades();
  }, [loadTrades, refreshTick]);

  const instrumentOptions = useMemo(() => {
    const set = new Set(trades.map((t) => t.instrument).filter(Boolean));
    return Array.from(set).sort();
  }, [trades]);

  const hasActiveFilters = Object.entries(filters).some(
    ([k, v]) => (k === 'search' || k === 'from' || k === 'to' ? Boolean(v) : v !== 'all')
  );

  const resetFilters = () =>
    setFilters({
      search: '',
      instrument: 'all',
      session: 'all',
      setup: 'all',
      result: 'all',
      status: 'all',
      from: '',
      to: '',
    });

  const columns = useMemo(
    () => [
      {
        accessorKey: 'trade_ref',
        header: 'Ref',
        cell: ({ getValue, row }) => (
          <div className="flex items-center gap-1.5">
            <span className="font-mono text-[11px] text-gold whitespace-nowrap">{getValue()}</span>
            {row.original.is_demo && (
              <span className="text-[8.5px] font-mono px-1 border border-gold/40 text-gold rounded-xs">D</span>
            )}
          </div>
        ),
      },
      {
        accessorKey: 'trade_date',
        header: 'Date',
        cell: ({ getValue }) => (
          <span className="font-mono text-[11px] text-muted whitespace-nowrap">{getValue()}</span>
        ),
      },
      {
        accessorKey: 'instrument',
        header: 'Pair',
        cell: ({ getValue }) => <span className="font-medium text-ink">{getValue()}</span>,
      },
      {
        accessorKey: 'direction',
        header: 'Dir',
        cell: ({ getValue }) => {
          const isBuy = getValue() === 'buy';
          return (
            <span
              className={`inline-flex items-center gap-0.5 text-[10.5px] font-mono uppercase ${
                isBuy ? 'text-profit' : 'text-loss'
              }`}
            >
              {isBuy ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
              {isBuy ? 'Buy' : 'Sell'}
            </span>
          );
        },
      },
      {
        accessorKey: 'session',
        header: 'Session',
        cell: ({ getValue }) => (
          <span className="text-[11.5px] text-muted whitespace-nowrap">{getValue()}</span>
        ),
      },
      {
        accessorKey: 'entry_model',
        header: 'Setup',
        cell: ({ getValue }) => (
          <span className="text-[11.5px] text-ink/90 whitespace-nowrap">{getValue() || '—'}</span>
        ),
      },
      {
        accessorKey: 'entry_price',
        header: () => <span className="block text-right">Entry</span>,
        cell: ({ row }) => {
          const digits = instrumentsMap[row.original.instrument]?.digits ?? (row.original.instrument?.includes('XAU') ? 2 : 5);
          return <span className="block text-right font-fin text-[11.5px] text-ink">{formatPrice(row.original.entry_price, digits)}</span>;
        },
      },
      {
        id: 'exit_price',
        accessorFn: (row) => row.computed?.weighted_exit_price ?? row.exit_price,
        header: () => <span className="block text-right">Exit</span>,
        cell: ({ row, getValue }) => {
          const digits = instrumentsMap[row.original.instrument]?.digits ?? (row.original.instrument?.includes('XAU') ? 2 : 5);
          return <span className="block text-right font-fin text-[11.5px] text-muted">{formatPrice(getValue(), digits)}</span>;
        },
      },
      {
        accessorKey: 'lot_size',
        header: () => <span className="block text-right">Lots</span>,
        cell: ({ getValue }) => (
          <span className="block text-right font-fin text-[11.5px] text-ink">
            {Number(getValue()).toFixed(2)}
          </span>
        ),
      },
      {
        id: 'planned_rr',
        accessorFn: (row) => row.computed?.planned_rr ?? -Infinity,
        header: () => <span className="block text-right">Plan R:R</span>,
        cell: ({ row }) => {
          const rr = row.original.computed?.planned_rr;
          return (
            <span className="block text-right font-fin text-[11.5px] text-muted">
              {rr !== null && rr !== undefined ? `${rr}R` : '—'}
            </span>
          );
        },
      },
      {
        id: 'actual_r',
        accessorFn: (row) => row.computed?.actual_r ?? -Infinity,
        header: () => <span className="block text-right">Actual R</span>,
        cell: ({ row }) => {
          const ar = row.original.computed?.actual_r;
          return (
            <span className={`block text-right font-fin text-[11.5px] ${pnlColorClass(ar)}`}>
              {formatR(ar)}
            </span>
          );
        },
      },
      {
        id: 'net_pnl',
        accessorFn: (row) => row.computed?.net_pnl ?? -Infinity,
        header: () => <span className="block text-right">Net P&L</span>,
        cell: ({ row }) => {
          const c = row.original.computed || {};
          if (row.original.status === 'open') {
            return <span className="block text-right font-mono text-[11px] text-gold">OPEN</span>;
          }
          return (
            <span className={`block text-right font-fin text-[11.5px] font-medium whitespace-nowrap ${pnlColorClass(c.net_pnl)}`}>
              {formatCurrency(c.net_pnl, currency, true)}
            </span>
          );
        },
      },
      {
        id: 'result',
        accessorFn: (row) => row.computed?.result || row.status,
        header: 'Result',
        cell: ({ getValue }) => {
          const r = String(getValue()).toLowerCase();
          const cls =
            r === 'win'
              ? 'text-profit border-profit/30 bg-profit/10'
              : r === 'loss'
                ? 'text-loss border-loss/30 bg-loss/10'
                : r === 'breakeven'
                  ? 'text-muted border-line bg-elevated'
                  : 'text-gold border-gold/30 bg-gold/10';
          return (
            <span className={`inline-block font-mono uppercase text-[9.5px] px-1.5 py-0.5 border rounded-xs ${cls}`}>
              {r === 'breakeven' ? 'BE' : r}
            </span>
          );
        },
      },
      {
        id: 'actions',
        header: '',
        enableSorting: false,
        cell: ({ row }) => (
          <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setSelectedTrade(row.original)}
              className="p-1 text-muted hover:text-ink rounded-xs hover:bg-elevated"
              title="Inspect"
            >
              <Eye className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => navigate(`/trades/${row.original.id}/edit`)}
              className="p-1 text-muted hover:text-gold rounded-xs hover:bg-elevated"
              title="Edit"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
          </div>
        ),
      },
    ],
    [currency, instrumentsMap, navigate]
  );

  const table = useReactTable({
    data: trades,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize: 20 } },
  });

  const closedSum = useMemo(
    () => trades.filter((t) => t.status === 'closed' && t.computed?.net_pnl !== null)
      .reduce((acc, t) => acc + t.computed.net_pnl, 0),
    [trades]
  );

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line pb-4">
        <div>
          <h1 className="text-[20px] font-medium tracking-[-0.02em] text-ink">Trade Journal</h1>
          <p className="text-[12px] text-muted mt-0.5 font-mono">
            {trades.length} records · Filtered Net P&L:{' '}
            <span className={pnlColorClass(closedSum)}>
              {formatCurrency(closedSum, currency, true)}
            </span>
          </p>
        </div>
        <button type="button" onClick={() => navigate('/new-trade')} className="ej-btn-primary">
          <PlusCircle className="w-3.5 h-3.5" />
          New Trade
        </button>
      </div>

      {/* Filter Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
        <div className="col-span-2 relative">
          <Search className="w-3.5 h-3.5 text-muted absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={filters.search}
            onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
            placeholder="Search ref, pair, setup, notes…"
            className="ej-input pl-8"
          />
        </div>

        <select
          value={filters.instrument}
          onChange={(e) => setFilters((f) => ({ ...f, instrument: e.target.value }))}
          className="ej-select"
        >
          <option value="all">All Pairs</option>
          {instrumentOptions.map((sym) => (
            <option key={sym} value={sym}>{sym}</option>
          ))}
        </select>

        <select
          value={filters.session}
          onChange={(e) => setFilters((f) => ({ ...f, session: e.target.value }))}
          className="ej-select"
        >
          <option value="all">All Sessions</option>
          {SESSIONS.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>

        <select
          value={filters.setup}
          onChange={(e) => setFilters((f) => ({ ...f, setup: e.target.value }))}
          className="ej-select"
        >
          <option value="all">All Setups</option>
          {ENTRY_MODELS.map((m) => (
            <option key={m} value={m}>{m}</option>
          ))}
        </select>

        <select
          value={filters.result}
          onChange={(e) => setFilters((f) => ({ ...f, result: e.target.value }))}
          className="ej-select"
        >
          <option value="all">All Results</option>
          <option value="win">Win</option>
          <option value="loss">Loss</option>
          <option value="breakeven">Breakeven</option>
          <option value="open">Open</option>
        </select>

        <input
          type="date"
          value={filters.from}
          onChange={(e) => setFilters((f) => ({ ...f, from: e.target.value }))}
          className="ej-input text-[11.5px]"
          title="From date"
        />

        <div className="flex gap-1.5">
          <input
            type="date"
            value={filters.to}
            onChange={(e) => setFilters((f) => ({ ...f, to: e.target.value }))}
            className="ej-input text-[11.5px] min-w-0"
            title="To date"
          />
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="ej-btn-secondary px-2 shrink-0"
              title="Clear filters"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Data Table */}
      {loading && !trades.length ? (
        <div className="py-16 text-center text-[12px] font-mono text-muted">Loading executions…</div>
      ) : !trades.length ? (
        <EmptyState
          title={hasActiveFilters ? 'No matching trades' : 'No trades logged yet'}
          description={
            hasActiveFilters
              ? 'Adjust or clear your active filters to view more executions.'
              : 'Record your first Forex or Gold execution to start building your journal.'
          }
          action={
            hasActiveFilters ? (
              <button type="button" onClick={resetFilters} className="ej-btn-secondary">
                Clear Filters
              </button>
            ) : (
              <button type="button" onClick={() => navigate('/new-trade')} className="ej-btn-primary">
                <PlusCircle className="w-3.5 h-3.5" />
                Log Trade
              </button>
            )
          }
        />
      ) : (
        <div className="border border-line rounded-xs overflow-hidden bg-bg">
          <div className="overflow-x-auto">
            <table className="w-full text-[12px] border-collapse">
              <thead className="bg-surface border-b border-line text-[10px] font-mono uppercase tracking-[0.06em] text-muted">
                {table.getHeaderGroups().map((hg) => (
                  <tr key={hg.id}>
                    {hg.headers.map((header) => {
                      const canSort = header.column.getCanSort();
                      return (
                        <th
                          key={header.id}
                          onClick={canSort ? header.column.getToggleSortingHandler() : undefined}
                          className={`px-2.5 py-2 font-medium whitespace-nowrap text-left ${
                            canSort ? 'cursor-pointer select-none hover:text-ink' : ''
                          }`}
                        >
                          <div className="inline-flex items-center gap-1 w-full">
                            {flexRender(header.column.columnDef.header, header.getContext())}
                            {canSort && header.column.getIsSorted() && (
                              <ArrowUpDown className="w-2.5 h-2.5 text-gold shrink-0" />
                            )}
                          </div>
                        </th>
                      );
                    })}
                  </tr>
                ))}
              </thead>
              <tbody className="divide-y divide-line/60">
                {table.getRowModel().rows.map((row) => (
                  <tr
                    key={row.id}
                    onClick={() => setSelectedTrade(row.original)}
                    className="hover:bg-elevated/70 cursor-pointer transition-colors"
                  >
                    {row.getVisibleCells().map((cell) => (
                      <td key={cell.id} className="px-2.5 py-[7px]">
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="flex items-center justify-between px-3 py-2 border-t border-line bg-surface/60 text-[11px] font-mono text-muted">
            <span>
              Page {table.getState().pagination.pageIndex + 1} of {table.getPageCount()} ({trades.length} total)
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => table.previousPage()}
                disabled={!table.getCanPreviousPage()}
                className="ej-btn-ghost p-1"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => table.nextPage()}
                disabled={!table.getCanNextPage()}
                className="ej-btn-ghost p-1"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      <TradeDetailDrawer
        trade={selectedTrade}
        onClose={() => setSelectedTrade(null)}
        onDeleted={() => triggerRefresh()}
        onUpdated={() => triggerRefresh()}
      />
    </div>
  );
}
