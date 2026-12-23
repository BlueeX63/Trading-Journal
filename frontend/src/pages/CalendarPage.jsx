import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  format,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
  addMonths,
  subMonths,
  isSameMonth,
} from 'date-fns';
import { ChevronLeft, ChevronRight, ArrowUpRight, ArrowDownRight } from 'lucide-react';
import { apiRequest, getCachedResponse } from '../services/api.js';
import { useApp } from '../hooks/useApp.jsx';
import TradeDetailDrawer from '../components/TradeDetailDrawer.jsx';
import { formatCurrency, formatR, pnlColorClass } from '../utils/format.js';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export default function CalendarPage() {
  const { settings, notify, refreshTick, triggerRefresh } = useApp();
  const currency = settings?.account_currency || 'USD';

  const [monthCursor, setMonthCursor] = useState(new Date());
  const [trades, setTrades] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedDate, setSelectedDate] = useState(null);
  const [selectedTrade, setSelectedTrade] = useState(null);

  const monthStart = startOfMonth(monthCursor);
  const monthEnd = endOfMonth(monthCursor);
  const fromStr = format(monthStart, 'yyyy-MM-dd');
  const toStr = format(monthEnd, 'yyyy-MM-dd');

  const loadMonth = useCallback(async () => {
    const url = `/api/trades?from=${fromStr}&to=${toStr}&includeScreenshots=false`;
    const cached = getCachedResponse(url);
    if (cached?.data) {
      setTrades(cached.data);
      setLoading(false);
    } else {
      setLoading(true);
    }
    try {
      const res = await apiRequest(url);
      setTrades(res.data || []);
    } catch (err) {
      notify(err.message || 'Failed to load calendar', 'error');
    } finally {
      setLoading(false);
    }
  }, [fromStr, toStr, notify]);

  useEffect(() => {
    loadMonth();
  }, [loadMonth, refreshTick]);

  const byDay = useMemo(() => {
    const map = new Map();
    for (const t of trades) {
      const key = String(t.trade_date || '').slice(0, 10);
      if (!map.has(key)) {
        map.set(key, { trades: [], pnl: 0, r: 0, closedCount: 0, openCount: 0 });
      }
      const b = map.get(key);
      b.trades.push(t);
      if (t.status === 'closed' && t.computed?.net_pnl !== null) {
        b.pnl += t.computed.net_pnl;
        b.r += t.computed.actual_r ?? 0;
        b.closedCount += 1;
      } else {
        b.openCount += 1;
      }
    }
    return map;
  }, [trades]);

  const monthSummary = useMemo(() => {
    let totalPnl = 0;
    let winningDays = 0;
    let losingDays = 0;
    let beDays = 0;
    let closedTrades = 0;
    for (const [, day] of byDay.entries()) {
      if (day.closedCount > 0) {
        totalPnl += day.pnl;
        closedTrades += day.closedCount;
        if (day.pnl > 0.01) winningDays += 1;
        else if (day.pnl < -0.01) losingDays += 1;
        else beDays += 1;
      }
    }
    return { totalPnl, winningDays, losingDays, beDays, tradingDays: winningDays + losingDays + beDays, closedTrades };
  }, [byDay]);

  const gridStart = startOfWeek(monthStart, { weekStartsOn: 1 });
  const gridEnd = endOfWeek(monthEnd, { weekStartsOn: 1 });
  const days = eachDayOfInterval({ start: gridStart, end: gridEnd });

  const activeDayTrades = selectedDate ? byDay.get(selectedDate)?.trades || [] : [];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-4">
        <div>
          <h1 className="text-[20px] font-medium tracking-[-0.02em] text-ink">Trading Calendar</h1>
          <p className="text-[12px] text-muted mt-0.5">
            Daily realized P&L distribution. Select any trading day to inspect executions.
          </p>
        </div>

        <div className="flex items-center gap-2 border border-line bg-surface rounded-xs p-0.5">
          <button
            type="button"
            onClick={() => setMonthCursor((d) => subMonths(d, 1))}
            className="ej-btn-ghost p-1.5"
            aria-label="Previous month"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="font-mono text-[12.5px] font-medium text-ink min-w-[130px] text-center">
            {format(monthCursor, 'MMMM yyyy')}
          </span>
          <button
            type="button"
            onClick={() => setMonthCursor((d) => addMonths(d, 1))}
            className="ej-btn-ghost p-1.5"
            aria-label="Next month"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Monthly Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 border border-line bg-surface/50 rounded-xs divide-y sm:divide-y-0 sm:divide-x divide-line">
        <div className="p-3.5">
          <div className="text-[10px] font-mono uppercase text-muted">Month Net P&L</div>
          <div className={`font-fin text-[18px] font-medium mt-0.5 ${pnlColorClass(monthSummary.totalPnl)}`}>
            {formatCurrency(monthSummary.totalPnl, currency, true)}
          </div>
        </div>
        <div className="p-3.5">
          <div className="text-[10px] font-mono uppercase text-muted">Trading Days</div>
          <div className="font-fin text-[18px] text-ink mt-0.5">{monthSummary.tradingDays}</div>
        </div>
        <div className="p-3.5">
          <div className="text-[10px] font-mono uppercase text-muted">Winning Days</div>
          <div className="font-fin text-[18px] text-profit mt-0.5">{monthSummary.winningDays}</div>
        </div>
        <div className="p-3.5">
          <div className="text-[10px] font-mono uppercase text-muted">Losing Days</div>
          <div className="font-fin text-[18px] text-loss mt-0.5">{monthSummary.losingDays}</div>
        </div>
        <div className="p-3.5 col-span-2 sm:col-span-1">
          <div className="text-[10px] font-mono uppercase text-muted">Closed Trades</div>
          <div className="font-fin text-[18px] text-ink mt-0.5">{monthSummary.closedTrades}</div>
        </div>
      </div>

      {/* Calendar Grid */}
      <div className="border border-line rounded-xs overflow-hidden bg-bg">
        <div className="grid grid-cols-7 bg-surface border-b border-line">
          {WEEKDAYS.map((wd) => (
            <div
              key={wd}
              className="py-2 text-center text-[10px] font-mono uppercase tracking-wider text-muted border-r border-line/60 last:border-r-0"
            >
              {wd}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7">
          {days.map((day) => {
            const key = format(day, 'yyyy-MM-dd');
            const inMonth = isSameMonth(day, monthCursor);
            const bucket = byDay.get(key);
            const isSelected = selectedDate === key;
            const hasClosed = (bucket?.closedCount ?? 0) > 0;
            const isWinDay = hasClosed && bucket.pnl > 0.01;
            const isLossDay = hasClosed && bucket.pnl < -0.01;

            const cellBg = !inMonth
              ? 'bg-bg/40 opacity-35'
              : isWinDay
                ? 'bg-profit/[0.08] hover:bg-profit/[0.14]'
                : isLossDay
                  ? 'bg-loss/[0.08] hover:bg-loss/[0.14]'
                  : 'bg-bg hover:bg-surface';

            return (
              <button
                key={key}
                type="button"
                onClick={() => setSelectedDate(key)}
                className={`min-h-[82px] sm:min-h-[96px] p-2 border-b border-r border-line/60 text-left flex flex-col justify-between transition-colors relative ${cellBg} ${
                  isSelected ? 'ring-1 ring-inset ring-gold z-10' : ''
                }`}
              >
                <div className="flex items-center justify-between w-full">
                  <span className={`font-mono text-[11px] ${inMonth ? 'text-muted' : 'text-muted/50'}`}>
                    {format(day, 'd')}
                  </span>
                  {bucket && (
                    <span className="text-[9.5px] font-mono text-muted">
                      {bucket.trades.length}T
                    </span>
                  )}
                </div>

                {bucket && inMonth && (
                  <div className="mt-1">
                    {hasClosed ? (
                      <>
                        <div className={`font-fin text-[11.5px] sm:text-[12.5px] font-medium truncate ${pnlColorClass(bucket.pnl)}`}>
                          {formatCurrency(bucket.pnl, currency, true)}
                        </div>
                        <div className="font-fin text-[10px] text-muted hidden sm:block">
                          {formatR(bucket.r)}
                        </div>
                      </>
                    ) : (
                      <div className="font-mono text-[10px] text-gold">
                        {bucket.openCount} open
                      </div>
                    )}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Day Panel */}
      {selectedDate && (
        <section className="border border-line bg-surface/50 rounded-xs overflow-hidden">
          <div className="px-4 py-2.5 bg-surface border-b border-line flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="font-mono text-[11px] text-gold uppercase">Selected Day</span>
              <span className="font-mono text-[12.5px] font-medium text-ink">{selectedDate}</span>
            </div>
            <span className="text-[11px] font-mono text-muted">
              {loading ? 'Loading…' : `${activeDayTrades.length} trades`}
            </span>
          </div>
          {!activeDayTrades.length ? (
            <div className="px-4 py-6 text-[12px] text-muted text-center">
              No trades executed on {selectedDate} (no-trade day).
            </div>
          ) : (
            <div className="divide-y divide-line/60">
              {activeDayTrades.map((t) => {
                const isBuy = t.direction === 'buy';
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedTrade(t)}
                    className="w-full px-4 py-2.5 flex items-center justify-between gap-4 hover:bg-elevated/70 transition-colors text-left"
                  >
                    <div className="flex items-center gap-3 text-[12px]">
                      <span className="font-mono text-gold text-[11px]">{t.trade_ref}</span>
                      <span className="font-medium text-ink">{t.instrument}</span>
                      <span className={`inline-flex items-center gap-0.5 text-[10.5px] font-mono uppercase ${isBuy ? 'text-profit' : 'text-loss'}`}>
                        {isBuy ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
                        {isBuy ? 'Long' : 'Short'}
                      </span>
                      <span className="text-muted text-[11px] hidden sm:inline">{t.session}</span>
                      <span className="text-muted text-[11px] hidden md:inline">{t.entry_model || '—'}</span>
                    </div>
                    <div className="flex items-center gap-4 font-fin text-[12px]">
                      <span className={pnlColorClass(t.computed?.actual_r)}>
                        {formatR(t.computed?.actual_r)}
                      </span>
                      <span className={t.status === 'open' ? 'text-gold' : pnlColorClass(t.computed?.net_pnl)}>
                        {t.status === 'open' ? 'OPEN' : formatCurrency(t.computed?.net_pnl, currency, true)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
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
