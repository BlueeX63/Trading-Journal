import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PlusCircle, ArrowRight, ArrowUpRight, ArrowDownRight } from 'lucide-react';
import { apiRequest, getCachedResponse } from '../services/api.js';
import { useApp } from '../hooks/useApp.jsx';
import DateRangeControl from '../components/DateRangeControl.jsx';
import EmptyState from '../components/EmptyState.jsx';
import EquityCurveChart from '../charts/EquityCurveChart.jsx';
import BreakdownBarChart from '../charts/BreakdownBarChart.jsx';
import TradeDetailDrawer from '../components/TradeDetailDrawer.jsx';
import {
  formatCurrency,
  formatR,
  formatPct,
  formatProfitFactor,
  getDateRangeBounds,
  pnlColorClass,
} from '../utils/format.js';

export default function OverviewPage() {
  const { settings, notify, refreshTick, triggerRefresh } = useApp();
  const navigate = useNavigate();
  const [range, setRange] = useState('90d');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedTrade, setSelectedTrade] = useState(null);
  const [dayTrades, setDayTrades] = useState(null); // { date, trades }

  const currency = settings?.account_currency || 'USD';

  const buildAnalyticsUrl = useCallback((r) => {
    const { from, to } = getDateRangeBounds(r);
    const params = new URLSearchParams();
    if (from) params.set('from', from);
    if (to) params.set('to', to);
    return `/api/analytics?${params.toString()}`;
  }, []);

  const loadAnalytics = useCallback(async () => {
    const url = buildAnalyticsUrl(range);
    const cached = getCachedResponse(url);
    if (cached?.data) {
      setData(cached.data);
      setLoading(false);
    } else {
      setLoading(true);
    }
    try {
      const res = await apiRequest(url);
      setData(res.data);
    } catch (err) {
      notify(err.message || 'Failed to load dashboard', 'error');
    } finally {
      setLoading(false);
    }
  }, [range, buildAnalyticsUrl, notify]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics, refreshTick]);

  const handleInspectDay = async (date) => {
    try {
      const res = await apiRequest(`/api/trades?from=${date}&to=${date}&includeScreenshots=false`);
      setDayTrades({ date, trades: res.data || [] });
    } catch (err) {
      notify(err.message || 'Failed to load trades for day', 'error');
    }
  };

  const handleLoadDemo = async () => {
    try {
      await apiRequest('/api/demo/load', { method: 'POST' });
      notify('Isolated demo dataset loaded (tagged DEMO)');
      triggerRefresh();
    } catch (err) {
      notify(err.message || 'Could not load demo dataset', 'error');
    }
  };

  const handleClearDemo = async () => {
    try {
      await apiRequest('/api/demo/clear', { method: 'DELETE' });
      notify('Demo trades removed');
      triggerRefresh();
    } catch (err) {
      notify(err.message || 'Could not remove demo dataset', 'error');
    }
  };

  const s = data?.summary;
  const b = data?.breakdowns;
  const psych = data?.psychology;
  const recent = data?.recent_trades || [];
  const hasAnyTrades = (s?.total_trades ?? 0) > 0;

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-4">
        <div>
          <h1 className="text-[20px] font-medium tracking-[-0.02em] text-ink">
            Performance Overview
          </h1>
          <p className="text-[12px] text-muted mt-0.5">
            {data?.has_demo_trades ? (
              <span className="inline-flex items-center gap-2">
                <span className="text-gold font-mono text-[11px]">
                  Isolated DEMO dataset active — remove anytime.
                </span>
                <button
                  type="button"
                  onClick={handleClearDemo}
                  className="underline text-muted hover:text-loss text-[11px]"
                >
                  Clear demo data
                </button>
              </span>
            ) : (
              'Real-time ledger metrics calculated directly from saved executions.'
            )}
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <DateRangeControl range={range} onChange={setRange} />
          <button
            type="button"
            onClick={() => navigate('/new-trade')}
            className="ej-btn-primary h-[30px]"
          >
            <PlusCircle className="w-3.5 h-3.5" />
            Add Trade
          </button>
        </div>
      </div>

      {loading && !data ? (
        <div className="py-20 text-center text-[12px] font-mono text-muted">
          Calculating ledger metrics…
        </div>
      ) : !hasAnyTrades ? (
        <EmptyState
          title="Your trading ledger is clean and ready"
          description="No trades recorded in this reporting period. Log your first Smart Money Concepts execution to unlock real performance curves, breakdowns, and behavioural insights."
          action={
            <>
              <button
                type="button"
                onClick={() => navigate('/new-trade')}
                className="ej-btn-primary"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                Log First Trade
              </button>
              <button
                type="button"
                onClick={handleLoadDemo}
                className="ej-btn-secondary"
              >
                Preview with Demo Dataset
              </button>
            </>
          }
        />
      ) : (
        <>
          {/* Editorial Asymmetric Primary Performance Section */}
          <section className="grid grid-cols-1 lg:grid-cols-12 border border-line bg-surface/50 rounded-xs divide-y lg:divide-y-0 lg:divide-x divide-line">
            {/* Hero Metric: Net P&L */}
            <div className="lg:col-span-4 p-5 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-[10.5px] font-mono uppercase tracking-[0.09em] text-muted">
                  Net Realized P&L
                </span>
                <span className={`text-[11px] font-mono ${pnlColorClass(s.return_percent)}`}>
                  {s.return_percent !== null ? formatPct(s.return_percent, true) : '—'}
                </span>
              </div>
              <div className={`font-fin text-[34px] font-medium tracking-[-0.03em] leading-none mt-3 ${pnlColorClass(s.net_pnl)}`}>
                {formatCurrency(s.net_pnl, currency, true)}
              </div>
              <div className="mt-4 pt-3 border-t border-line/70 flex items-center justify-between text-[11px] font-mono text-muted">
                <span>Equity <span className="text-ink">{formatCurrency(s.current_equity, currency)}</span></span>
                <span>Gross W/L <span className="text-profit">{formatCurrency(s.gross_profit, currency)}</span> / <span className="text-loss">{formatCurrency(s.gross_loss, currency)}</span></span>
              </div>
            </div>

            {/* Secondary Primary Metrics Matrix */}
            <div className="lg:col-span-8 grid grid-cols-2 sm:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-line">
              <div className="p-4 flex flex-col justify-between">
                <span className="text-[10px] font-mono uppercase tracking-[0.08em] text-muted">Win Rate</span>
                <div className="font-fin text-[22px] font-medium text-ink mt-2">
                  {s.win_rate !== null ? `${s.win_rate}%` : '—'}
                </div>
                <span className="text-[10.5px] font-mono text-muted mt-2">
                  {s.wins}W · {s.losses}L · {s.breakevens}BE
                </span>
              </div>

              <div className="p-4 flex flex-col justify-between">
                <span className="text-[10px] font-mono uppercase tracking-[0.08em] text-muted">Profit Factor</span>
                <div className="font-fin text-[22px] font-medium text-ink mt-2">
                  {formatProfitFactor(s.profit_factor)}
                </div>
                <span className="text-[10.5px] font-mono text-muted mt-2">
                  EV {formatCurrency(s.expected_value, currency, true)}
                </span>
              </div>

              <div className="p-4 flex flex-col justify-between">
                <span className="text-[10px] font-mono uppercase tracking-[0.08em] text-muted">Total Trades</span>
                <div className="font-fin text-[22px] font-medium text-ink mt-2">
                  {s.total_trades}
                </div>
                <span className="text-[10.5px] font-mono text-muted mt-2">
                  {s.closed_trades} closed · {s.open_trades} open
                </span>
              </div>

              <div className="p-4 flex flex-col justify-between">
                <span className="text-[10px] font-mono uppercase tracking-[0.08em] text-muted">Average R</span>
                <div className={`font-fin text-[22px] font-medium mt-2 ${pnlColorClass(s.avg_r)}`}>
                  {formatR(s.avg_r)}
                </div>
                <span className="text-[10.5px] font-mono text-muted mt-2">
                  Total {formatR(s.total_r)}
                </span>
              </div>

              <div className="p-4 flex flex-col justify-between col-span-2 sm:col-span-1">
                <span className="text-[10px] font-mono uppercase tracking-[0.08em] text-muted">Max Drawdown</span>
                <div className="font-fin text-[22px] font-medium text-loss mt-2">
                  {s.max_drawdown > 0 ? `-${formatCurrency(s.max_drawdown, currency)}` : formatCurrency(0, currency)}
                </div>
                <span className="text-[10.5px] font-mono text-muted mt-2">
                  {s.max_drawdown_pct > 0 ? `-${s.max_drawdown_pct}% peak` : '0.0% peak'}
                </span>
              </div>
            </div>
          </section>

          {/* Centerpiece Equity Curve */}
          <section className="border-b border-line pb-6">
            <EquityCurveChart
              data={s.equity_curve}
              startingBalance={s.starting_balance}
              currency={currency}
              height={300}
              onInspectDay={handleInspectDay}
            />
          </section>

          {/* Inspected Trading Day Strip */}
          {dayTrades && (
            <section className="border border-gold/40 bg-surface rounded-xs p-4">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-mono uppercase text-gold">Day Inspection</span>
                  <span className="font-mono text-[12px] text-ink font-medium">{dayTrades.date}</span>
                  <span className="text-[11px] text-muted">({dayTrades.trades.length} trades)</span>
                </div>
                <button
                  type="button"
                  onClick={() => setDayTrades(null)}
                  className="text-[11px] font-mono text-muted hover:text-ink"
                >
                  Dismiss
                </button>
              </div>
              <div className="divide-y divide-line/60">
                {dayTrades.trades.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedTrade(t)}
                    className="w-full py-2 flex items-center justify-between gap-4 hover:bg-elevated/60 px-2 rounded-xs text-left transition-colors"
                  >
                    <div className="flex items-center gap-3 text-[12px]">
                      <span className="font-mono text-gold text-[11px]">{t.trade_ref}</span>
                      <span className="font-medium text-ink">{t.instrument}</span>
                      <span className="text-muted text-[11px] uppercase font-mono">{t.direction}</span>
                      <span className="text-muted text-[11px]">{t.entry_model || '—'}</span>
                    </div>
                    <div className="flex items-center gap-4 font-fin text-[12px]">
                      <span className={pnlColorClass(t.computed?.actual_r)}>{formatR(t.computed?.actual_r)}</span>
                      <span className={pnlColorClass(t.computed?.net_pnl)}>
                        {t.status === 'open' ? 'OPEN' : formatCurrency(t.computed?.net_pnl, currency, true)}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Secondary Analytical Grid: Instrument, Session, Setup */}
          <section className="grid grid-cols-1 lg:grid-cols-3 gap-6 border-b border-line pb-6">
            <div>
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted">
                  Performance by Instrument
                </h2>
              </div>
              <div className="divide-y divide-line/70 border-t border-line">
                {(b?.instrument || []).slice(0, 6).map((row) => (
                  <div key={row.key} className="py-2 flex items-center justify-between gap-3 text-[12px]">
                    <div className="min-w-0">
                      <span className="font-mono font-medium text-ink">{row.label}</span>
                      <span className="text-[10.5px] font-mono text-muted ml-2">
                        {row.trades}T · {row.win_rate !== null ? `${row.win_rate}%` : '—'}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 font-fin shrink-0">
                      <span className={`text-[11px] ${pnlColorClass(row.avg_r)}`}>{formatR(row.avg_r)}</span>
                      <span className={`w-20 text-right ${pnlColorClass(row.net_pnl)}`}>
                        {formatCurrency(row.net_pnl, currency, true)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted">
                  Session Analysis
                </h2>
              </div>
              <BreakdownBarChart data={b?.session || []} metric="net_pnl" currency={currency} height={190} />
            </div>

            <div>
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted">
                  Setup Analysis (SMC)
                </h2>
              </div>
              <div className="divide-y divide-line/70 border-t border-line">
                {(b?.setup || []).slice(0, 6).map((row) => (
                  <div key={row.key} className="py-2 flex items-center justify-between gap-3 text-[12px]">
                    <div className="min-w-0 truncate">
                      <span className="text-ink">{row.label}</span>
                      <span className="text-[10.5px] font-mono text-muted ml-2">{row.trades}T</span>
                    </div>
                    <div className="flex items-center gap-3 font-fin shrink-0">
                      <span className="text-[11px] text-muted">{row.win_rate !== null ? `${row.win_rate}%` : '—'}</span>
                      <span className={`w-20 text-right ${pnlColorClass(row.net_pnl)}`}>
                        {formatCurrency(row.net_pnl, currency, true)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* Bottom Split: Recent Trades + Trading Behaviour */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Recent 5 Trades */}
            <div className="lg:col-span-8">
              <div className="flex items-center justify-between mb-2.5">
                <h2 className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted">
                  Recent Trades
                </h2>
                <button
                  type="button"
                  onClick={() => navigate('/journal')}
                  className="text-[11px] font-mono text-gold hover:underline inline-flex items-center gap-1"
                >
                  Open full journal
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>
              <div className="overflow-x-auto border border-line rounded-xs">
                <table className="w-full text-[12px] border-collapse">
                  <thead className="bg-surface border-b border-line text-[10px] font-mono uppercase tracking-[0.06em] text-muted">
                    <tr>
                      <th className="text-left px-3 py-2 font-medium">Ref</th>
                      <th className="text-left px-3 py-2 font-medium">Date</th>
                      <th className="text-left px-3 py-2 font-medium">Instrument</th>
                      <th className="text-left px-3 py-2 font-medium">Dir</th>
                      <th className="text-left px-3 py-2 font-medium">Setup</th>
                      <th className="text-right px-3 py-2 font-medium">Actual R</th>
                      <th className="text-right px-3 py-2 font-medium">Net P&L</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line/60">
                    {recent.map((t) => {
                      const isBuy = t.direction === 'buy';
                      return (
                        <tr
                          key={t.id}
                          onClick={() => setSelectedTrade(t)}
                          className="hover:bg-elevated/70 cursor-pointer transition-colors"
                        >
                          <td className="px-3 py-2 font-mono text-[11px] text-gold">{t.trade_ref}</td>
                          <td className="px-3 py-2 font-mono text-[11px] text-muted whitespace-nowrap">
                            {t.trade_date}
                          </td>
                          <td className="px-3 py-2 font-medium text-ink">{t.instrument}</td>
                          <td className="px-3 py-2">
                            <span className={`inline-flex items-center gap-0.5 text-[10.5px] font-mono uppercase ${isBuy ? 'text-profit' : 'text-loss'}`}>
                              {isBuy ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
                              {isBuy ? 'Long' : 'Short'}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-muted truncate max-w-[140px]">
                            {t.entry_model || '—'}
                          </td>
                          <td className={`px-3 py-2 text-right font-fin ${pnlColorClass(t.computed?.actual_r)}`}>
                            {formatR(t.computed?.actual_r)}
                          </td>
                          <td className={`px-3 py-2 text-right font-fin whitespace-nowrap ${t.status === 'open' ? 'text-gold' : pnlColorClass(t.computed?.net_pnl)}`}>
                            {t.status === 'open'
                              ? 'OPEN'
                              : formatCurrency(t.computed?.net_pnl, currency, true)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Trading Behaviour */}
            <div className="lg:col-span-4">
              <div className="flex items-center justify-between mb-2.5">
                <h2 className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted">
                  Trading Behaviour
                </h2>
                <button
                  type="button"
                  onClick={() => navigate('/psychology')}
                  className="text-[11px] font-mono text-gold hover:underline inline-flex items-center gap-1"
                >
                  Deep dive
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>
              <div className="border border-line bg-surface/50 rounded-xs divide-y divide-line">
                <div className="p-3 flex items-center justify-between">
                  <span className="text-[12px] text-muted">Plan Adherence</span>
                  <span className="font-fin text-[14px] text-ink">
                    {psych?.plan_adherence_pct !== null && psych?.plan_adherence_pct !== undefined
                      ? `${psych.plan_adherence_pct}%`
                      : '—'}
                  </span>
                </div>
                <div className="p-3 flex items-center justify-between">
                  <span className="text-[12px] text-muted">Stop-Loss Discipline</span>
                  <span className="font-fin text-[14px] text-ink">
                    {psych?.sl_discipline_pct !== null && psych?.sl_discipline_pct !== undefined
                      ? `${psych.sl_discipline_pct}%`
                      : '—'}
                  </span>
                </div>
                <div className="p-3 flex items-center justify-between">
                  <span className="text-[12px] text-muted">Average Confidence</span>
                  <span className="font-fin text-[14px] text-ink">
                    {psych?.avg_confidence !== null && psych?.avg_confidence !== undefined
                      ? `${psych.avg_confidence} / 10`
                      : '—'}
                  </span>
                </div>
                <div className="p-3 flex items-center justify-between">
                  <span className="text-[12px] text-muted">Most Common Mistake</span>
                  <span className="font-mono text-[11.5px] text-loss">
                    {psych?.most_common_mistake
                      ? `${psych.most_common_mistake.label} (${psych.most_common_mistake.count})`
                      : 'None logged'}
                  </span>
                </div>
              </div>
            </div>
          </section>
        </>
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
