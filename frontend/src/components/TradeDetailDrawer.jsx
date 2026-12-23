import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  X,
  Pencil,
  Trash2,
  ArrowUpRight,
  ArrowDownRight,
  CheckCircle2,
  XCircle,
  AlertTriangle,
} from 'lucide-react';
import {
  formatCurrency,
  formatR,
  formatPrice,
  pnlColorClass,
} from '../utils/format.js';
import { apiRequest } from '../services/api.js';
import { useApp } from '../hooks/useApp.jsx';
import ScreenshotUploader from './ScreenshotUploader.jsx';

export default function TradeDetailDrawer({ trade, onClose, onDeleted, onUpdated }) {
  const navigate = useNavigate();
  const { settings, instrumentsMap, notify } = useApp();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [hydratedTrade, setHydratedTrade] = useState(trade);
  const [localScreenshots, setLocalScreenshots] = useState(trade?.screenshots || []);
  const [shotsLoading, setShotsLoading] = useState(false);

  useEffect(() => {
    setHydratedTrade(trade);
    setLocalScreenshots(trade?.screenshots || []);
    setConfirmDelete(false);
    if (!trade?.id) return;

    // If list query skipped signing screenshots for speed, lazily fetch full trade now
    const needsHydrate = !Array.isArray(trade.screenshots) || trade.screenshots.length === 0;
    if (!needsHydrate) return;

    let active = true;
    setShotsLoading(true);
    apiRequest(`/api/trades/${trade.id}`)
      .then((res) => {
        if (!active || !res?.data) return;
        setHydratedTrade(res.data);
        setLocalScreenshots(res.data.screenshots || []);
      })
      .catch(() => null)
      .finally(() => {
        if (active) setShotsLoading(false);
      });
    return () => { active = false; };
  }, [trade]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  if (!trade) return null;

  const c = trade.computed || {};
  const spec = instrumentsMap[String(trade.instrument).toUpperCase()];
  const digits = spec?.digits ?? (trade.instrument?.includes('XAU') ? 2 : 5);
  const currency = settings?.account_currency || 'USD';
  const isBuy = trade.direction === 'buy';

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await apiRequest(`/api/trades/${trade.id}`, { method: 'DELETE' });
      notify(`${trade.trade_ref} deleted`);
      onDeleted?.(trade.id);
      onClose?.();
    } catch (err) {
      notify(err.message || 'Delete failed', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const psychFlags = [
    { key: 'psych_fomo', label: 'FOMO' },
    { key: 'psych_revenge', label: 'Revenge Trading' },
    { key: 'psych_hesitation', label: 'Hesitation' },
    { key: 'psych_impatience', label: 'Impatience' },
    { key: 'psych_overconfidence', label: 'Overconfidence' },
    { key: 'psych_early_exit', label: 'Early Exit' },
  ].filter((f) => trade[f.key]);

  const resultBadgeClass =
    c.result === 'win'
      ? 'bg-profit/15 text-profit border-profit/30'
      : c.result === 'loss'
        ? 'bg-loss/15 text-loss border-loss/30'
        : c.result === 'breakeven'
          ? 'bg-elevated text-muted border-line'
          : 'bg-gold/10 text-gold border-gold/30';

  const notesSections = [
    { label: 'Reason for Entry', value: trade.reason_for_entry },
    { label: 'Market Analysis', value: trade.market_analysis },
    { label: 'POI Justification', value: trade.poi_justification },
    { label: 'Exit Reasoning', value: trade.exit_reasoning },
    { label: 'What Went Right', value: trade.what_went_right },
    { label: 'What Went Wrong', value: trade.what_went_wrong },
    { label: 'Lessons Learned', value: trade.lessons_learned },
  ].filter((s) => s.value && String(s.value).trim());

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="flex-1 bg-black/60" onClick={onClose} aria-hidden="true" />
      <div
        className="w-full max-w-[680px] h-full bg-bg border-l border-line flex flex-col overflow-hidden"
        role="dialog"
        aria-label={`Trade details ${trade.trade_ref}`}
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-line bg-sidebar flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="font-mono text-[11.5px] text-gold font-medium">{trade.trade_ref}</span>
              <span className="text-[15px] font-semibold text-ink tracking-tight">{trade.instrument}</span>
              <span
                className={`inline-flex items-center gap-0.5 text-[10.5px] font-mono uppercase px-1.5 py-0.5 border rounded-xs ${
                  isBuy
                    ? 'border-profit/30 text-profit bg-profit/10'
                    : 'border-loss/30 text-loss bg-loss/10'
                }`}
              >
                {isBuy ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
                {isBuy ? 'Long' : 'Short'}
              </span>
              <span className={`text-[10.5px] font-mono uppercase px-1.5 py-0.5 border rounded-xs ${resultBadgeClass}`}>
                {c.result || trade.status}
              </span>
              {trade.is_demo && (
                <span className="text-[9.5px] font-mono uppercase px-1.5 py-0.5 border border-gold/40 text-gold rounded-xs">
                  DEMO
                </span>
              )}
            </div>
            <div className="text-[11px] font-mono text-muted mt-1">
              {trade.trade_date} · {c.day_of_week || ''} · {trade.session}
              {c.duration_formatted && c.duration_formatted !== '—' ? ` · Held ${c.duration_formatted}` : ''}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => navigate(`/trades/${trade.id}/edit`)}
              className="ej-btn-secondary py-1 px-2.5 text-[11.5px]"
            >
              <Pencil className="w-3 h-3" />
              Edit
            </button>
            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="ej-btn-ghost p-1.5 text-muted hover:text-loss"
                title="Delete trade"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                type="button"
                disabled={deleting}
                onClick={handleDelete}
                className="ej-btn-danger py-1 px-2.5 text-[11.5px]"
              >
                {deleting ? 'Deleting…' : 'Confirm'}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="ej-btn-ghost p-1.5"
              aria-label="Close drawer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6">
          {/* Headline Financial Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 border border-line bg-surface rounded-xs divide-y sm:divide-y-0 sm:divide-x divide-line">
            <div className="p-3">
              <div className="text-[10px] font-mono uppercase tracking-wider text-muted">Net P&L</div>
              <div className={`font-fin text-[17px] font-medium mt-0.5 ${pnlColorClass(c.net_pnl)}`}>
                {trade.status === 'open'
                  ? 'OPEN'
                  : formatCurrency(c.net_pnl, currency, true)}
              </div>
              {c.is_manual_pnl && (
                <div className="text-[9.5px] font-mono text-gold mt-0.5 flex items-center gap-1">
                  <AlertTriangle className="w-2.5 h-2.5" /> Manual override
                </div>
              )}
            </div>
            <div className="p-3">
              <div className="text-[10px] font-mono uppercase tracking-wider text-muted">Actual R</div>
              <div className={`font-fin text-[17px] font-medium mt-0.5 ${pnlColorClass(c.actual_r)}`}>
                {formatR(c.actual_r)}
              </div>
              <div className="text-[10px] font-mono text-muted mt-0.5">
                Planned {c.planned_rr !== null && c.planned_rr !== undefined ? `${c.planned_rr}R` : '—'}
              </div>
            </div>
            <div className="p-3">
              <div className="text-[10px] font-mono uppercase tracking-wider text-muted">Initial Risk</div>
              <div className="font-fin text-[15px] text-ink mt-0.5">
                {formatCurrency(c.initial_risk, currency)}
              </div>
              <div className="text-[10px] font-mono text-muted mt-0.5">
                {c.risk_percent !== null && c.risk_percent !== undefined ? `${c.risk_percent}% of bal.` : '—'}
              </div>
            </div>
            <div className="p-3">
              <div className="text-[10px] font-mono uppercase tracking-wider text-muted">Position</div>
              <div className="font-fin text-[15px] text-ink mt-0.5">
                {Number(trade.lot_size).toFixed(2)} lots
              </div>
              <div className="text-[10px] font-mono text-muted mt-0.5">
                {c.pips !== null && c.pips !== undefined ? `${c.pips >= 0 ? '+' : ''}${c.pips} pips` : '—'}
              </div>
            </div>
          </div>

          {/* Execution Details */}
          <section>
            <h3 className="text-[10.5px] font-medium uppercase tracking-[0.08em] text-muted border-b border-line pb-1.5 mb-3">
              Execution & Costs
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-3 text-[12px]">
              {[
                ['Entry Price', formatPrice(trade.entry_price, digits)],
                ['Stop Loss', formatPrice(trade.stop_loss, digits)],
                ['Take Profit', formatPrice(trade.take_profit, digits)],
                ['Exit Price', formatPrice(c.weighted_exit_price ?? trade.exit_price, digits)],
                ['Gross P&L', formatCurrency(c.gross_pnl, currency, true)],
                ['Commission', formatCurrency(-(c.total_commission ?? 0), currency)],
                ['Swap', formatCurrency(c.total_swap ?? 0, currency, true)],
                ['Entry Balance', formatCurrency(trade.account_balance_at_entry, currency)],
              ].map(([label, val]) => (
                <div key={label}>
                  <div className="text-[10px] uppercase tracking-wider text-muted">{label}</div>
                  <div className="font-fin text-ink mt-0.5">{val}</div>
                </div>
              ))}
            </div>

            {Array.isArray(trade.executions) && trade.executions.length > 0 && (
              <div className="mt-4">
                <div className="text-[10.5px] font-mono uppercase text-muted mb-1.5">
                  Partial Exits ({trade.executions.length})
                </div>
                <div className="border border-line rounded-xs overflow-hidden">
                  <table className="w-full text-[11.5px]">
                    <thead className="bg-surface border-b border-line text-[10px] uppercase tracking-wider text-muted">
                      <tr>
                        <th className="text-left px-2.5 py-1.5 font-medium">Exit Price</th>
                        <th className="text-right px-2.5 py-1.5 font-medium">Lots</th>
                        <th className="text-right px-2.5 py-1.5 font-medium">Comm.</th>
                        <th className="text-right px-2.5 py-1.5 font-medium">Swap</th>
                        <th className="text-left px-2.5 py-1.5 font-medium">Notes</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line/60 font-fin">
                      {trade.executions.map((ex, i) => (
                        <tr key={ex.id || i}>
                          <td className="px-2.5 py-1.5 text-ink">{formatPrice(ex.exit_price, digits)}</td>
                          <td className="px-2.5 py-1.5 text-right text-ink">{Number(ex.lot_size).toFixed(2)}</td>
                          <td className="px-2.5 py-1.5 text-right text-muted">{formatCurrency(ex.commission, currency)}</td>
                          <td className="px-2.5 py-1.5 text-right text-muted">{formatCurrency(ex.swap, currency, true)}</td>
                          <td className="px-2.5 py-1.5 font-sans text-muted">{ex.notes || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </section>

          {/* SMC Market Analysis */}
          <section>
            <h3 className="text-[10.5px] font-medium uppercase tracking-[0.08em] text-muted border-b border-line pb-1.5 mb-3">
              SMC Market Analysis
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-3 text-[12px]">
              {[
                ['HTF Bias', trade.htf_bias || '—'],
                ['Entry Timeframe', trade.entry_timeframe || '—'],
                ['Market Structure', trade.market_structure || '—'],
                ['Liquidity Event', trade.liquidity_event || '—'],
                ['Entry Model', trade.entry_model || '—'],
                ['Pricing Array', trade.premium_discount || '—'],
              ].map(([label, val]) => (
                <div key={label}>
                  <div className="text-[10px] uppercase tracking-wider text-muted">{label}</div>
                  <div className="text-ink mt-0.5">{val}</div>
                </div>
              ))}
            </div>
            {Array.isArray(trade.confluences) && trade.confluences.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {trade.confluences.map((conf) => (
                  <span
                    key={conf}
                    className="text-[10.5px] font-mono px-2 py-0.5 border border-line bg-surface text-ink rounded-xs"
                  >
                    {conf}
                  </span>
                ))}
              </div>
            )}
          </section>

          {/* Psychology & Discipline */}
          <section>
            <h3 className="text-[10.5px] font-medium uppercase tracking-[0.08em] text-muted border-b border-line pb-1.5 mb-3">
              Psychology & Discipline
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-[12px]">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-muted">Confidence</div>
                <div className="font-fin text-ink mt-0.5">
                  {trade.confidence_level ? `${trade.confidence_level} / 10` : '—'}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-muted">State</div>
                <div className="text-ink mt-0.5">{trade.emotional_state || '—'}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-muted">Trading Plan</div>
                <div className={`mt-0.5 flex items-center gap-1 ${trade.followed_trading_plan ? 'text-profit' : 'text-loss'}`}>
                  {trade.followed_trading_plan ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                  {trade.followed_trading_plan ? 'Followed' : 'Broken'}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-muted">Risk Rules</div>
                <div className={`mt-0.5 flex items-center gap-1 ${trade.followed_risk_management ? 'text-profit' : 'text-loss'}`}>
                  {trade.followed_risk_management ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                  {trade.followed_risk_management ? 'Followed' : 'Violated'}
                </div>
              </div>
            </div>
            {psychFlags.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {psychFlags.map((f) => (
                  <span
                    key={f.key}
                    className="text-[10.5px] font-mono px-2 py-0.5 border border-loss/40 bg-loss/10 text-loss rounded-xs"
                  >
                    {f.label}
                  </span>
                ))}
              </div>
            )}
          </section>

          {/* Trade Reasoning & Reflections */}
          {notesSections.length > 0 && (
            <section>
              <h3 className="text-[10.5px] font-medium uppercase tracking-[0.08em] text-muted border-b border-line pb-1.5 mb-3">
                Trade Reasoning & Review Notes
              </h3>
              <div className="space-y-3">
                {notesSections.map((s) => (
                  <div key={s.label} className="border-l-2 border-line pl-3">
                    <div className="text-[10px] uppercase tracking-wider text-muted">{s.label}</div>
                    <p className="text-[12.5px] text-ink mt-0.5 whitespace-pre-wrap leading-relaxed">
                      {s.value}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Screenshots */}
          <section>
            <h3 className="text-[10.5px] font-medium uppercase tracking-[0.08em] text-muted border-b border-line pb-1.5 mb-3">
              Chart Screenshots ({localScreenshots.length})
              {shotsLoading && <span className="ml-2 text-gold font-mono normal-case">loading…</span>}
            </h3>
            <ScreenshotUploader
              tradeId={trade.id}
              screenshots={localScreenshots}
              onUploaded={(shot, replacedId) => {
                setLocalScreenshots((prev) =>
                  replacedId ? prev.map((s) => (s.id === replacedId ? shot : s)) : [...prev, shot]
                );
                onUpdated?.();
              }}
              onDeleted={(shotId) => {
                setLocalScreenshots((prev) => prev.filter((s) => s.id !== shotId));
                onUpdated?.();
              }}
            />
          </section>

          {/* Metadata Footer */}
          <div className="pt-3 border-t border-line/60 flex flex-wrap items-center justify-between gap-2 text-[10.5px] font-mono text-muted">
            <span>Created: {trade.created_at ? new Date(trade.created_at).toLocaleString() : '—'}</span>
            <span>Updated: {trade.updated_at ? new Date(trade.updated_at).toLocaleString() : '—'}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
