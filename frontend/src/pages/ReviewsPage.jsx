import { useCallback, useEffect, useState } from 'react';
import { format, startOfWeek, endOfWeek, subWeeks, addWeeks, subMonths, addMonths } from 'date-fns';
import { ChevronLeft, ChevronRight, Save } from 'lucide-react';
import { apiRequest, getCachedResponse } from '../services/api.js';
import { useApp } from '../hooks/useApp.jsx';
import { formatCurrency, formatR, formatProfitFactor, pnlColorClass } from '../utils/format.js';

const EMPTY_REFLECTION = {
  what_went_well: '',
  what_went_wrong: '',
  what_i_learned: '',
  what_to_change: '',
  next_focus: '',
};

export default function ReviewsPage() {
  const { settings, notify, refreshTick } = useApp();
  const currency = settings?.account_currency || 'USD';

  const [kind, setKind] = useState('weekly'); // 'weekly' | 'monthly'
  const [cursor, setCursor] = useState(new Date());
  const [summary, setSummary] = useState(null);
  const [reflection, setReflection] = useState(EMPTY_REFLECTION);
  const [savedList, setSavedList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const periodBounds = (() => {
    if (kind === 'weekly') {
      const s = startOfWeek(cursor, { weekStartsOn: 1 });
      const e = endOfWeek(cursor, { weekStartsOn: 1 });
      return {
        key: format(s, 'yyyy-MM-dd'),
        from: format(s, 'yyyy-MM-dd'),
        to: format(e, 'yyyy-MM-dd'),
        label: `${format(s, 'MMM d')} – ${format(e, 'MMM d, yyyy')}`,
        isoWeek: `${format(s, 'RRRR')}-W${format(s, 'II')}`,
      };
    }
    const y = cursor.getFullYear();
    const m = cursor.getMonth();
    const lastDay = new Date(y, m + 1, 0).getDate();
    const mk = format(cursor, 'yyyy-MM');
    return {
      key: mk,
      from: `${mk}-01`,
      to: `${mk}-${String(lastDay).padStart(2, '0')}`,
      label: format(cursor, 'MMMM yyyy'),
    };
  })();

  const loadData = useCallback(async () => {
    const sumUrl = `/api/analytics/period-summary?from=${periodBounds.from}&to=${periodBounds.to}`;
    const revUrl = `/api/reviews/${kind}`;
    const cachedSum = getCachedResponse(sumUrl);
    const cachedRev = getCachedResponse(revUrl);
    if (cachedSum?.data) setSummary(cachedSum.data.summary || null);
    if (cachedRev?.data) setSavedList(cachedRev.data);
    setLoading(!(cachedSum?.data && cachedRev?.data));
    try {
      const [sumRes, revRes] = await Promise.all([
        apiRequest(sumUrl),
        apiRequest(revUrl),
      ]);
      setSummary(sumRes.data?.summary || null);
      const list = revRes.data || [];
      setSavedList(list);

      const match = list.find((r) =>
        kind === 'weekly' ? r.week_start === periodBounds.key : r.month_key === periodBounds.key
      );
      if (match) {
        setReflection({
          what_went_well: match.what_went_well || '',
          what_went_wrong: match.what_went_wrong || '',
          what_i_learned: match.what_i_learned || '',
          what_to_change: match.what_to_change || '',
          next_focus: match.next_focus || '',
        });
      } else {
        setReflection(EMPTY_REFLECTION);
      }
    } catch (err) {
      notify(err.message || 'Failed to load review', 'error');
    } finally {
      setLoading(false);
    }
  }, [kind, periodBounds.from, periodBounds.to, periodBounds.key, notify]);

  useEffect(() => {
    loadData();
  }, [loadData, refreshTick]);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const url = `/api/reviews/${kind}/${periodBounds.key}`;
      const body = kind === 'weekly'
        ? { ...reflection, iso_week: periodBounds.isoWeek }
        : reflection;
      await apiRequest(url, { method: 'PUT', body: JSON.stringify(body) });
      notify(`${kind === 'weekly' ? 'Weekly' : 'Monthly'} review saved`);
      await loadData();
    } catch (err) {
      notify(err.message || 'Could not save review', 'error');
    } finally {
      setSaving(false);
    }
  };

  const shiftPeriod = (dir) => {
    setCursor((d) =>
      kind === 'weekly'
        ? dir > 0 ? addWeeks(d, 1) : subWeeks(d, 1)
        : dir > 0 ? addMonths(d, 1) : subMonths(d, 1)
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-4">
        <div>
          <h1 className="text-[20px] font-medium tracking-[-0.02em] text-ink">
            Structured Reviews
          </h1>
          <p className="text-[12px] text-muted mt-0.5">
            Automatically generated performance summaries paired with manual trading reflections.
          </p>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <div className="inline-flex border border-line bg-surface rounded-xs p-0.5 text-[11.5px] font-medium">
            <button
              type="button"
              onClick={() => setKind('weekly')}
              className={`px-3 py-1 rounded-xs ${kind === 'weekly' ? 'bg-elevated text-gold' : 'text-muted hover:text-ink'}`}
            >
              Weekly
            </button>
            <button
              type="button"
              onClick={() => setKind('monthly')}
              className={`px-3 py-1 rounded-xs ${kind === 'monthly' ? 'bg-elevated text-gold' : 'text-muted hover:text-ink'}`}
            >
              Monthly
            </button>
          </div>

          <div className="flex items-center gap-1 border border-line bg-surface rounded-xs p-0.5">
            <button type="button" onClick={() => shiftPeriod(-1)} className="ej-btn-ghost p-1">
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="font-mono text-[11.5px] text-ink min-w-[160px] text-center">
              {periodBounds.label}
            </span>
            <button type="button" onClick={() => shiftPeriod(1)} className="ej-btn-ghost p-1">
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Auto-generated Period Stats */}
      <section className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 border border-line bg-surface/50 rounded-xs divide-y sm:divide-y-0 sm:divide-x divide-line">
        <div className="p-3.5">
          <div className="text-[10px] font-mono uppercase text-muted">Trades</div>
          <div className="font-fin text-[18px] text-ink mt-1">{loading ? '…' : summary?.trades ?? 0}</div>
        </div>
        <div className="p-3.5">
          <div className="text-[10px] font-mono uppercase text-muted">Net P&L</div>
          <div className={`font-fin text-[18px] font-medium mt-1 ${pnlColorClass(summary?.net_pnl)}`}>
            {loading ? '…' : formatCurrency(summary?.net_pnl ?? 0, currency, true)}
          </div>
        </div>
        <div className="p-3.5">
          <div className="text-[10px] font-mono uppercase text-muted">Win Rate</div>
          <div className="font-fin text-[18px] text-ink mt-1">
            {summary?.win_rate !== null && summary?.win_rate !== undefined ? `${summary.win_rate}%` : '—'}
          </div>
        </div>
        <div className="p-3.5">
          <div className="text-[10px] font-mono uppercase text-muted">Profit Factor</div>
          <div className="font-fin text-[18px] text-ink mt-1">
            {formatProfitFactor(summary?.profit_factor)}
          </div>
        </div>
        <div className="p-3.5">
          <div className="text-[10px] font-mono uppercase text-muted">Average R</div>
          <div className={`font-fin text-[18px] mt-1 ${pnlColorClass(summary?.avg_r)}`}>
            {formatR(summary?.avg_r)}
          </div>
        </div>
        <div className="p-3.5">
          <div className="text-[10px] font-mono uppercase text-muted">Top Setup</div>
          <div className="text-[12.5px] font-medium text-ink mt-1.5 truncate">
            {summary?.top_setup?.label || '—'}
          </div>
        </div>
        <div className="p-3.5 col-span-2 sm:col-span-1">
          <div className="text-[10px] font-mono uppercase text-muted">Common Mistake</div>
          <div className="text-[12.5px] font-medium text-loss mt-1.5 truncate">
            {summary?.most_common_mistake?.label || 'None'}
          </div>
        </div>
      </section>

      {/* Best & Worst Trade Highlights */}
      {(summary?.best_trade || summary?.worst_trade) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-[12px]">
          <div className="border border-line bg-surface/40 px-4 py-3 rounded-xs flex items-center justify-between">
            <div>
              <span className="text-[10px] font-mono uppercase text-muted">Best Trade</span>
              <div className="text-ink mt-0.5">
                {summary.best_trade ? `${summary.best_trade.ref} · ${summary.best_trade.instrument}` : '—'}
              </div>
            </div>
            <div className="text-right font-fin">
              <div className="text-profit">{formatCurrency(summary.best_trade?.pnl, currency, true)}</div>
              <div className="text-[11px] text-muted">{formatR(summary.best_trade?.r)}</div>
            </div>
          </div>
          <div className="border border-line bg-surface/40 px-4 py-3 rounded-xs flex items-center justify-between">
            <div>
              <span className="text-[10px] font-mono uppercase text-muted">Worst Trade</span>
              <div className="text-ink mt-0.5">
                {summary.worst_trade ? `${summary.worst_trade.ref} · ${summary.worst_trade.instrument}` : '—'}
              </div>
            </div>
            <div className="text-right font-fin">
              <div className="text-loss">{formatCurrency(summary.worst_trade?.pnl, currency, true)}</div>
              <div className="text-[11px] text-muted">{formatR(summary.worst_trade?.r)}</div>
            </div>
          </div>
        </div>
      )}

      {/* Reflection Editor + Saved History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form onSubmit={handleSave} className="lg:col-span-8 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[
              ['what_went_well', 'What went well?', 'Execution habits, patience, setups that worked cleanly…'],
              ['what_went_wrong', 'What went wrong?', 'Rule breaks, forced entries, emotional friction…'],
              ['what_i_learned', 'What did I learn?', 'Key market or self-awareness insights…'],
              ['what_to_change', 'What should I change?', 'Specific adjustments to rules or routine…'],
            ].map(([field, label, placeholder]) => (
              <div key={field}>
                <label className="ej-label">{label}</label>
                <textarea
                  rows={4}
                  value={reflection[field]}
                  onChange={(e) => setReflection((r) => ({ ...r, [field]: e.target.value }))}
                  placeholder={placeholder}
                  className="ej-input resize-y"
                />
              </div>
            ))}
          </div>
          <div>
            <label className="ej-label">
              {kind === 'weekly' ? "Next Week's Focus" : "Next Month's Focus"}
            </label>
            <textarea
              rows={2}
              value={reflection.next_focus}
              onChange={(e) => setReflection((r) => ({ ...r, next_focus: e.target.value }))}
              placeholder="Single highest-leverage behavioural or technical objective…"
              className="ej-input resize-y"
            />
          </div>
          <div className="flex justify-end">
            <button type="submit" disabled={saving} className="ej-btn-primary">
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Saving…' : `Save ${kind === 'weekly' ? 'Weekly' : 'Monthly'} Review`}
            </button>
          </div>
        </form>

        <aside className="lg:col-span-4 space-y-2.5">
          <h2 className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted">
            Saved {kind === 'weekly' ? 'Weekly' : 'Monthly'} Reviews ({savedList.length})
          </h2>
          {savedList.length === 0 ? (
            <div className="border border-dashed border-line rounded-xs p-5 text-[12px] text-muted text-center">
              No saved reviews yet. Save your current reflection to build an archive.
            </div>
          ) : (
            <div className="border border-line rounded-xs divide-y divide-line/60 bg-surface/40">
              {savedList.map((rev) => {
                const snap = rev.stats_snapshot || {};
                const revKey = kind === 'weekly' ? rev.week_start : rev.month_key;
                const active = revKey === periodBounds.key;
                return (
                  <button
                    key={rev.id}
                    type="button"
                    onClick={() => {
                      if (kind === 'weekly') {
                        setCursor(new Date(`${rev.week_start}T12:00:00`));
                      } else {
                        setCursor(new Date(`${rev.month_key}-15T12:00:00`));
                      }
                    }}
                    className={`w-full px-3.5 py-2.5 text-left hover:bg-elevated transition-colors ${
                      active ? 'bg-elevated border-l-2 border-l-gold' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[11.5px] text-ink font-medium">{revKey}</span>
                      <span className={`font-fin text-[11.5px] ${pnlColorClass(snap.net_pnl)}`}>
                        {formatCurrency(snap.net_pnl ?? 0, currency, true)}
                      </span>
                    </div>
                    <div className="text-[10.5px] font-mono text-muted mt-0.5">
                      {snap.trades ?? 0} trades · WR {snap.win_rate !== null && snap.win_rate !== undefined ? `${snap.win_rate}%` : '—'}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
