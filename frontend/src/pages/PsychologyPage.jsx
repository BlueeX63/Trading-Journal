import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info } from 'lucide-react';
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

export default function PsychologyPage() {
  const { settings, notify, refreshTick } = useApp();
  const currency = settings?.account_currency || 'USD';
  const [range, setRange] = useState('all');
  const [psych, setPsych] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const { from, to } = getDateRangeBounds(range);
    const params = new URLSearchParams();
    if (from) params.set('from', from);
    if (to) params.set('to', to);
    const url = `/api/analytics?${params.toString()}`;
    const cached = getCachedResponse(url);
    if (cached?.data?.psychology) {
      setPsych(cached.data.psychology);
      setLoading(false);
    } else {
      setLoading(true);
    }
    try {
      const res = await apiRequest(url);
      setPsych(res.data?.psychology || null);
    } catch (err) {
      notify(err.message || 'Failed to load psychology metrics', 'error');
    } finally {
      setLoading(false);
    }
  }, [range, notify]);

  useEffect(() => {
    load();
  }, [load, refreshTick]);

  const dc = psych?.disciplined_comparison;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-4">
        <div>
          <h1 className="text-[20px] font-medium tracking-[-0.02em] text-ink">
            Psychology & Discipline
          </h1>
          <p className="text-[12px] text-muted mt-0.5">
            Measure the direct financial cost of emotional execution versus disciplined adherence.
          </p>
        </div>
        <DateRangeControl range={range} onChange={setRange} />
      </div>

      {loading && !psych ? (
        <div className="py-16 text-center font-mono text-[12px] text-muted">Analysing execution behaviour…</div>
      ) : !psych || psych.total_closed === 0 ? (
        <EmptyState
          title="No closed behavioural records yet"
          description="Log trades with confidence ratings, emotional states, and plan adherence flags to uncover behavioural patterns."
        />
      ) : (
        <>
          {/* Headline Discipline Strip */}
          <section className="grid grid-cols-2 sm:grid-cols-4 border border-line bg-surface/50 rounded-xs divide-y sm:divide-y-0 sm:divide-x divide-line">
            <div className="p-4">
              <div className="text-[10px] font-mono uppercase tracking-wider text-muted">Plan Adherence</div>
              <div className="font-fin text-[24px] font-medium text-ink mt-1">
                {psych.plan_adherence_pct !== null ? `${psych.plan_adherence_pct}%` : '—'}
              </div>
              <div className="text-[10.5px] font-mono text-muted mt-1">
                {psych.plan_followed_count} followed · {psych.plan_broken_count} broken
              </div>
            </div>
            <div className="p-4">
              <div className="text-[10px] font-mono uppercase tracking-wider text-muted">Stop-Loss Discipline</div>
              <div className="font-fin text-[24px] font-medium text-ink mt-1">
                {psych.sl_discipline_pct !== null ? `${psych.sl_discipline_pct}%` : '—'}
              </div>
              <div className="text-[10.5px] font-mono text-muted mt-1">
                {psych.sl_violated_count} violations logged
              </div>
            </div>
            <div className="p-4">
              <div className="text-[10px] font-mono uppercase tracking-wider text-muted">Avg Confidence</div>
              <div className="font-fin text-[24px] font-medium text-ink mt-1">
                {psych.avg_confidence !== null ? `${psych.avg_confidence} / 10` : '—'}
              </div>
              <div className="text-[10.5px] font-mono text-muted mt-1">
                Across {psych.total_closed} closed trades
              </div>
            </div>
            <div className="p-4">
              <div className="text-[10px] font-mono uppercase tracking-wider text-muted">Top Mistake</div>
              <div className="font-mono text-[15px] font-medium text-loss mt-2 truncate">
                {psych.most_common_mistake ? psych.most_common_mistake.label : 'None'}
              </div>
              <div className="text-[10.5px] font-mono text-muted mt-1">
                {psych.most_common_mistake
                  ? `${psych.most_common_mistake.count} trades (${psych.most_common_mistake.pct}%)`
                  : 'Zero flagged errors'}
              </div>
            </div>
          </section>

          {/* Disciplined vs Undisciplined Comparison */}
          <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="border border-profit/30 bg-profit/[0.04] rounded-xs p-5">
              <div className="flex items-center justify-between border-b border-profit/20 pb-2.5 mb-3">
                <span className="flex items-center gap-2 text-[12px] font-medium text-profit">
                  <CheckCircle2 className="w-4 h-4" />
                  Disciplined Trades (Plan Followed)
                </span>
                <span className="font-mono text-[11px] text-muted">{dc.disciplined.trades} trades</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-fin">
                <div>
                  <div className="text-[10px] font-sans uppercase text-muted">Net P&L</div>
                  <div className={`text-[15px] font-medium mt-0.5 ${pnlColorClass(dc.disciplined.net_pnl)}`}>
                    {formatCurrency(dc.disciplined.net_pnl, currency, true)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-sans uppercase text-muted">Win Rate</div>
                  <div className="text-[15px] text-ink mt-0.5">
                    {dc.disciplined.win_rate !== null ? `${dc.disciplined.win_rate}%` : '—'}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-sans uppercase text-muted">Avg R</div>
                  <div className={`text-[15px] mt-0.5 ${pnlColorClass(dc.disciplined.avg_r)}`}>
                    {formatR(dc.disciplined.avg_r)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-sans uppercase text-muted">PF</div>
                  <div className="text-[15px] text-ink mt-0.5">{formatProfitFactor(dc.disciplined.profit_factor)}</div>
                </div>
              </div>
            </div>

            <div className="border border-loss/30 bg-loss/[0.04] rounded-xs p-5">
              <div className="flex items-center justify-between border-b border-loss/20 pb-2.5 mb-3">
                <span className="flex items-center gap-2 text-[12px] font-medium text-loss">
                  <AlertTriangle className="w-4 h-4" />
                  Undisciplined Trades (Plan Broken)
                </span>
                <span className="font-mono text-[11px] text-muted">{dc.undisciplined.trades} trades</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-fin">
                <div>
                  <div className="text-[10px] font-sans uppercase text-muted">Net P&L</div>
                  <div className={`text-[15px] font-medium mt-0.5 ${pnlColorClass(dc.undisciplined.net_pnl)}`}>
                    {formatCurrency(dc.undisciplined.net_pnl, currency, true)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-sans uppercase text-muted">Win Rate</div>
                  <div className="text-[15px] text-ink mt-0.5">
                    {dc.undisciplined.win_rate !== null ? `${dc.undisciplined.win_rate}%` : '—'}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-sans uppercase text-muted">Avg R</div>
                  <div className={`text-[15px] mt-0.5 ${pnlColorClass(dc.undisciplined.avg_r)}`}>
                    {formatR(dc.undisciplined.avg_r)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-sans uppercase text-muted">PF</div>
                  <div className="text-[15px] text-ink mt-0.5">{formatProfitFactor(dc.undisciplined.profit_factor)}</div>
                </div>
              </div>
            </div>
          </section>

          {/* Rule-Based Behavioural Insights */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted">
                Rule-Based Insights
              </h2>
              <span className="text-[10.5px] font-mono text-muted">
                Min cohort threshold: n ≥ {psych.min_sample_threshold}
              </span>
            </div>

            {psych.insights.length === 0 ? (
              <div className="border border-line bg-surface/40 px-4 py-4 rounded-xs text-[12px] text-muted flex items-center gap-2.5">
                <Info className="w-4 h-4 shrink-0 text-gold" />
                <span>
                  Insufficient sample size to generate statistically meaningful insights yet. Continue
                  logging at least {psych.min_sample_threshold} trades per behavioural cohort.
                </span>
              </div>
            ) : (
              <div className="space-y-2">
                {psych.insights.map((ins, i) => (
                  <div
                    key={i}
                    className={`border px-4 py-3 rounded-xs flex items-start gap-3 text-[12.5px] ${
                      ins.severity === 'warning'
                        ? 'border-loss/40 bg-loss/[0.06] text-ink'
                        : ins.severity === 'positive'
                          ? 'border-profit/40 bg-profit/[0.06] text-ink'
                          : 'border-line bg-surface text-ink'
                    }`}
                  >
                    {ins.severity === 'warning' ? (
                      <AlertTriangle className="w-4 h-4 text-loss shrink-0 mt-0.5" />
                    ) : ins.severity === 'positive' ? (
                      <CheckCircle2 className="w-4 h-4 text-profit shrink-0 mt-0.5" />
                    ) : (
                      <Info className="w-4 h-4 text-gold shrink-0 mt-0.5" />
                    )}
                    <div>
                      <span className="font-mono text-[10.5px] uppercase tracking-wider text-muted mr-2">
                        {ins.category}
                      </span>
                      <span>{ins.message}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Mistake Frequency Bars + Emotional State Chart */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-2">
            <div>
              <h2 className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted mb-3">
                Mistake Frequency & Impact
              </h2>
              <div className="border border-line rounded-xs divide-y divide-line/60 bg-surface/40">
                {psych.frequencies.map((f) => (
                  <div key={f.key} className="px-3.5 py-2.5 space-y-1.5">
                    <div className="flex items-center justify-between text-[12px]">
                      <span className="text-ink font-medium">{f.label}</span>
                      <div className="flex items-center gap-3 font-fin text-[11.5px]">
                        <span className="text-muted">{f.count} ({f.pct}%)</span>
                        <span className={`w-14 text-right ${pnlColorClass(f.avg_r)}`}>
                          {formatR(f.avg_r)}
                        </span>
                        <span className={`w-20 text-right ${pnlColorClass(f.net_pnl)}`}>
                          {formatCurrency(f.net_pnl, currency, true)}
                        </span>
                      </div>
                    </div>
                    <div className="h-1 bg-bg rounded-none overflow-hidden">
                      <div
                        className="h-full bg-loss/80"
                        style={{ width: `${Math.min(100, f.pct)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h2 className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted mb-3">
                Emotional State vs Net P&L
              </h2>
              <div className="border border-line bg-surface/40 rounded-xs p-4">
                <BreakdownBarChart
                  data={psych.emotional_states}
                  metric="net_pnl"
                  currency={currency}
                  height={240}
                />
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
