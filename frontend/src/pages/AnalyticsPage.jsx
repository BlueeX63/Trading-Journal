import { useCallback, useEffect, useState } from 'react';
import { apiRequest, getCachedResponse } from '../services/api.js';
import { useApp } from '../hooks/useApp.jsx';
import DateRangeControl from '../components/DateRangeControl.jsx';
import EmptyState from '../components/EmptyState.jsx';
import BreakdownBarChart from '../charts/BreakdownBarChart.jsx';
import {
  formatCurrency,
  formatR,
  formatProfitFactor,
  getDateRangeBounds,
  pnlColorClass,
} from '../utils/format.js';

const DIMENSIONS = [
  { key: 'instrument', label: 'Instrument' },
  { key: 'session', label: 'Session' },
  { key: 'weekday', label: 'Weekday' },
  { key: 'month', label: 'Month' },
  { key: 'setup', label: 'Entry Model' },
  { key: 'timeframe', label: 'Timeframe' },
  { key: 'direction', label: 'Direction' },
  { key: 'bias', label: 'HTF Bias' },
  { key: 'risk', label: 'Risk %' },
];

export default function AnalyticsPage() {
  const { settings, notify, refreshTick } = useApp();
  const currency = settings?.account_currency || 'USD';

  const [range, setRange] = useState('all');
  const [activeDim, setActiveDim] = useState('instrument');
  const [chartMetric, setChartMetric] = useState('net_pnl');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const { from, to } = getDateRangeBounds(range);
    const params = new URLSearchParams();
    if (from) params.set('from', from);
    if (to) params.set('to', to);
    const url = `/api/analytics?${params.toString()}`;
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
      notify(err.message || 'Failed to load analytics', 'error');
    } finally {
      setLoading(false);
    }
  }, [range, notify]);

  useEffect(() => {
    load();
  }, [load, refreshTick]);

  const s = data?.summary;
  const rows = data?.breakdowns?.[activeDim] || [];
  const psychRows = (data?.breakdowns?.psychology || []).map((f) => ({
    ...f,
    trades: f.count,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-4">
        <div>
          <h1 className="text-[20px] font-medium tracking-[-0.02em] text-ink">
            Performance Analytics
          </h1>
          <p className="text-[12px] text-muted mt-0.5">
            Multi-dimensional expectancy, drawdown, and execution edge breakdown.
          </p>
        </div>
        <DateRangeControl range={range} onChange={setRange} />
      </div>

      {loading && !data ? (
        <div className="py-16 text-center font-mono text-[12px] text-muted">Running analytics engine…</div>
      ) : !s || s.closed_trades === 0 ? (
        <EmptyState
          title="No closed trades in this period"
          description="Close at least one trade or expand your reporting window to inspect full performance analytics."
        />
      ) : (
        <>
          {/* Complete Core Metrics Matrix */}
          <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 border border-line bg-surface/50 rounded-xs">
            {[
              ['Win Rate', s.win_rate !== null ? `${s.win_rate}%` : '—', 'text-ink'],
              ['Profit Factor', formatProfitFactor(s.profit_factor), 'text-ink'],
              ['Expected Value', formatCurrency(s.expected_value, currency, true), pnlColorClass(s.expected_value)],
              ['Average R', formatR(s.avg_r), pnlColorClass(s.avg_r)],
              ['Avg Winning Trade', formatCurrency(s.avg_win, currency, true), 'text-profit'],
              ['Avg Losing Trade', formatCurrency(s.avg_loss, currency, true), 'text-loss'],
              ['Max Drawdown', s.max_drawdown > 0 ? `-${formatCurrency(s.max_drawdown, currency)}` : formatCurrency(0, currency), 'text-loss'],
              ['Largest Win', s.largest_win ? formatCurrency(s.largest_win.pnl, currency, true) : '—', 'text-profit'],
              ['Largest Loss', s.largest_loss ? formatCurrency(s.largest_loss.pnl, currency, true) : '—', 'text-loss'],
              ['Max Win Streak', `${s.max_win_streak}`, 'text-ink'],
              ['Max Loss Streak', `${s.max_loss_streak}`, 'text-ink'],
              ['Avg Holding Time', s.avg_duration_formatted || '—', 'text-ink'],
            ].map(([label, val, cls]) => (
              <div key={label} className="p-3.5 border-b border-r border-line/70">
                <div className="text-[10px] font-mono uppercase tracking-[0.06em] text-muted">{label}</div>
                <div className={`font-fin text-[17px] font-medium mt-1 ${cls}`}>{val}</div>
              </div>
            ))}
          </section>

          {/* Interactive Dimension Explorer */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1 border-b border-line pb-0.5">
                {DIMENSIONS.map((d) => (
                  <button
                    key={d.key}
                    type="button"
                    onClick={() => setActiveDim(d.key)}
                    className={`px-3 py-1.5 text-[11.5px] font-medium border-b-2 transition-colors ${
                      activeDim === d.key
                        ? 'border-gold text-ink'
                        : 'border-transparent text-muted hover:text-ink'
                    }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>

              <div className="inline-flex border border-line bg-surface rounded-xs p-0.5 text-[10.5px] font-mono">
                {[
                  ['net_pnl', 'Net P&L'],
                  ['avg_r', 'Avg R'],
                  ['win_rate', 'Win %'],
                ].map(([m, label]) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setChartMetric(m)}
                    className={`px-2 py-0.5 rounded-xs ${
                      chartMetric === m ? 'bg-elevated text-ink' : 'text-muted hover:text-ink'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="border border-line bg-surface/40 rounded-xs p-4">
              <BreakdownBarChart data={rows} metric={chartMetric} currency={currency} height={260} />
            </div>

            {/* Dimension Table */}
            <div className="border border-line rounded-xs overflow-x-auto">
              <table className="w-full text-[12px] border-collapse">
                <thead className="bg-surface border-b border-line text-[10px] font-mono uppercase tracking-[0.06em] text-muted">
                  <tr>
                    <th className="text-left px-3 py-2 font-medium">{DIMENSIONS.find((d) => d.key === activeDim)?.label}</th>
                    <th className="text-right px-3 py-2 font-medium">Trades</th>
                    <th className="text-right px-3 py-2 font-medium">W / L / BE</th>
                    <th className="text-right px-3 py-2 font-medium">Win Rate</th>
                    <th className="text-right px-3 py-2 font-medium">PF</th>
                    <th className="text-right px-3 py-2 font-medium">Avg R</th>
                    <th className="text-right px-3 py-2 font-medium">Expected Value</th>
                    <th className="text-right px-3 py-2 font-medium">Net P&L</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/60 font-fin">
                  {rows.map((r) => (
                    <tr key={r.key} className="hover:bg-elevated/50">
                      <td className="px-3 py-2 font-sans font-medium text-ink">{r.label}</td>
                      <td className="px-3 py-2 text-right text-muted">{r.trades}</td>
                      <td className="px-3 py-2 text-right text-muted">
                        {r.wins} / {r.losses} / {r.breakevens}
                      </td>
                      <td className="px-3 py-2 text-right text-ink">
                        {r.win_rate !== null ? `${r.win_rate}%` : '—'}
                      </td>
                      <td className="px-3 py-2 text-right text-ink">{formatProfitFactor(r.profit_factor)}</td>
                      <td className={`px-3 py-2 text-right ${pnlColorClass(r.avg_r)}`}>{formatR(r.avg_r)}</td>
                      <td className={`px-3 py-2 text-right ${pnlColorClass(r.expected_value)}`}>
                        {formatCurrency(r.expected_value, currency, true)}
                      </td>
                      <td className={`px-3 py-2 text-right font-medium ${pnlColorClass(r.net_pnl)}`}>
                        {formatCurrency(r.net_pnl, currency, true)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Psychology Cost Breakdown */}
          <section className="space-y-2.5 pt-2">
            <h2 className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted">
              Performance by Behavioural Flag
            </h2>
            <div className="border border-line rounded-xs overflow-x-auto">
              <table className="w-full text-[12px] border-collapse">
                <thead className="bg-surface border-b border-line text-[10px] font-mono uppercase tracking-[0.06em] text-muted">
                  <tr>
                    <th className="text-left px-3 py-2 font-medium">Behaviour Tag</th>
                    <th className="text-right px-3 py-2 font-medium">Occurrences</th>
                    <th className="text-right px-3 py-2 font-medium">Frequency</th>
                    <th className="text-right px-3 py-2 font-medium">Win Rate</th>
                    <th className="text-right px-3 py-2 font-medium">Avg R</th>
                    <th className="text-right px-3 py-2 font-medium">Net P&L</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/60 font-fin">
                  {psychRows.map((r) => (
                    <tr key={r.key} className="hover:bg-elevated/50">
                      <td className="px-3 py-2 font-sans text-ink">{r.label}</td>
                      <td className="px-3 py-2 text-right text-muted">{r.count}</td>
                      <td className="px-3 py-2 text-right text-muted">{r.pct}%</td>
                      <td className="px-3 py-2 text-right text-ink">{r.win_rate !== null ? `${r.win_rate}%` : '—'}</td>
                      <td className={`px-3 py-2 text-right ${pnlColorClass(r.avg_r)}`}>{formatR(r.avg_r)}</td>
                      <td className={`px-3 py-2 text-right ${pnlColorClass(r.net_pnl)}`}>
                        {formatCurrency(r.net_pnl, currency, true)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
