import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  ChevronDown,
  ChevronRight,
  Plus,
  Trash2,
  Save,
  ArrowLeft,
  AlertTriangle,
} from 'lucide-react';
import { calculateTradeMetrics } from '@shared/financeEngine.js';
import { apiRequest } from '../services/api.js';
import { useApp } from '../hooks/useApp.jsx';
import ScreenshotUploader from '../components/ScreenshotUploader.jsx';
import {
  SESSIONS,
  ENTRY_MODELS,
  TIMEFRAMES,
  HTF_BIASES,
  MARKET_STRUCTURES,
  LIQUIDITY_EVENTS,
  PREMIUM_DISCOUNT,
  CONFLUENCE_OPTIONS,
  EMOTIONAL_STATES,
  formatCurrency,
  formatR,
  getLocalTodayISO,
  pnlColorClass,
} from '../utils/format.js';

const formSchema = z.object({
  trade_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Required YYYY-MM-DD'),
  instrument: z.string().min(2, 'Required'),
  direction: z.enum(['buy', 'sell']),
  session: z.string().min(1),
  status: z.enum(['open', 'closed']),
  account_id: z.string().optional(),

  htf_bias: z.string().optional(),
  entry_timeframe: z.string().optional(),
  market_structure: z.string().optional(),
  liquidity_event: z.string().optional(),
  entry_model: z.string().optional(),
  premium_discount: z.string().optional(),

  entry_price: z.coerce.number({ invalid_type_error: 'Required' }).positive('Must be > 0'),
  stop_loss: z.union([z.string(), z.number()]).optional(),
  take_profit: z.union([z.string(), z.number()]).optional(),
  exit_price: z.union([z.string(), z.number()]).optional(),
  lot_size: z.coerce.number({ invalid_type_error: 'Required' }).positive('Must be > 0'),
  entry_time: z.string().optional(),
  exit_time: z.string().optional(),
  commission: z.coerce.number().min(0).default(0),
  fees: z.coerce.number().min(0).default(0),
  swap: z.coerce.number().default(0),
  account_balance_at_entry: z.union([z.string(), z.number()]).optional(),
  manual_risk_amount: z.union([z.string(), z.number()]).optional(),
  manual_pnl_override: z.union([z.string(), z.number()]).optional(),
  use_manual_pnl: z.boolean().default(false),
  executions: z.array(
    z.object({
      exit_price: z.coerce.number().positive(),
      lot_size: z.coerce.number().positive(),
      exit_time: z.string().optional(),
      commission: z.coerce.number().min(0).default(0),
      swap: z.coerce.number().default(0),
      notes: z.string().optional(),
    })
  ).default([]),

  confidence_level: z.coerce.number().min(1).max(10).default(7),
  emotional_state: z.string().optional(),
  psych_fomo: z.boolean().default(false),
  psych_revenge: z.boolean().default(false),
  psych_hesitation: z.boolean().default(false),
  psych_impatience: z.boolean().default(false),
  psych_overconfidence: z.boolean().default(false),
  psych_early_exit: z.boolean().default(false),
  followed_trading_plan: z.boolean().default(true),
  followed_risk_management: z.boolean().default(true),

  // Preserved silently on edit so existing records are never overwritten
  reason_for_entry: z.string().optional(),
  market_analysis: z.string().optional(),
  poi_justification: z.string().optional(),
  exit_reasoning: z.string().optional(),
  what_went_right: z.string().optional(),

  // Primary reflection fields
  what_went_wrong: z.string().optional(),
  lessons_learned: z.string().optional(),
});

function toDateTimeLocal(isoStr) {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromDateTimeLocal(localStr) {
  if (!localStr) return null;
  const d = new Date(localStr);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export default function TradeFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const { settings, accounts, instruments, instrumentsMap, notify, triggerRefresh } = useApp();
  const currency = settings?.account_currency || 'USD';

  const [showOptional, setShowOptional] = useState(false);
  const [confluences, setConfluences] = useState([]);
  const [existingRef, setExistingRef] = useState('');
  const [screenshots, setScreenshots] = useState([]);
  const [pendingFiles, setPendingFiles] = useState([]);
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);

  const defaultAccount = accounts.find((a) => a.is_default) || accounts[0];

  const {
    register,
    control,
    handleSubmit,
    watch,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(formSchema),
    defaultValues: {
      trade_date: getLocalTodayISO(),
      instrument: settings?.default_instrument || 'XAUUSD',
      direction: 'buy',
      session: 'London',
      status: 'closed',
      account_id: defaultAccount?.id || '',
      htf_bias: 'Bullish',
      entry_timeframe: '5m',
      market_structure: '',
      liquidity_event: '',
      entry_model: 'Order Block',
      premium_discount: '',
      entry_price: '',
      stop_loss: '',
      take_profit: '',
      exit_price: '',
      lot_size: 0.5,
      entry_time: '',
      exit_time: '',
      commission: settings?.default_commission || 0,
      fees: 0,
      swap: 0,
      account_balance_at_entry: settings?.starting_balance || 10000,
      manual_risk_amount: '',
      manual_pnl_override: '',
      use_manual_pnl: false,
      executions: [],
      confidence_level: 7,
      emotional_state: 'Calm',
      psych_fomo: false,
      psych_revenge: false,
      psych_hesitation: false,
      psych_impatience: false,
      psych_overconfidence: false,
      psych_early_exit: false,
      followed_trading_plan: true,
      followed_risk_management: true,
      reason_for_entry: '',
      market_analysis: '',
      poi_justification: '',
      exit_reasoning: '',
      what_went_right: '',
      what_went_wrong: '',
      lessons_learned: '',
    },
  });

  const { fields: execFields, append: appendExec, remove: removeExec } = useFieldArray({
    control,
    name: 'executions',
  });

  useEffect(() => {
    if (!isEdit) return;
    let active = true;
    (async () => {
      try {
        const res = await apiRequest(`/api/trades/${id}`);
        const t = res.data;
        if (!active || !t) return;
        setExistingRef(t.trade_ref);
        setConfluences(t.confluences || []);
        setScreenshots(t.screenshots || []);
        reset({
          trade_date: t.trade_date || getLocalTodayISO(),
          instrument: t.instrument,
          direction: t.direction,
          session: t.session,
          status: t.status,
          account_id: t.account_id || '',
          htf_bias: t.htf_bias || '',
          entry_timeframe: t.entry_timeframe || '',
          market_structure: t.market_structure || '',
          liquidity_event: t.liquidity_event || '',
          entry_model: t.entry_model || '',
          premium_discount: t.premium_discount || '',
          entry_price: t.entry_price ?? '',
          stop_loss: t.stop_loss ?? '',
          take_profit: t.take_profit ?? '',
          exit_price: t.exit_price ?? '',
          lot_size: t.lot_size ?? '',
          entry_time: toDateTimeLocal(t.entry_time),
          exit_time: toDateTimeLocal(t.exit_time),
          commission: t.commission ?? 0,
          fees: t.fees ?? 0,
          swap: t.swap ?? 0,
          account_balance_at_entry: t.account_balance_at_entry ?? '',
          manual_risk_amount: t.manual_risk_amount ?? '',
          manual_pnl_override: t.manual_pnl_override ?? '',
          use_manual_pnl: Boolean(t.use_manual_pnl),
          executions: (t.executions || []).map((ex) => ({
            exit_price: ex.exit_price,
            lot_size: ex.lot_size,
            exit_time: toDateTimeLocal(ex.exit_time),
            commission: ex.commission ?? 0,
            swap: ex.swap ?? 0,
            notes: ex.notes || '',
          })),
          confidence_level: t.confidence_level ?? 7,
          emotional_state: t.emotional_state || 'Calm',
          psych_fomo: Boolean(t.psych_fomo),
          psych_revenge: Boolean(t.psych_revenge),
          psych_hesitation: Boolean(t.psych_hesitation),
          psych_impatience: Boolean(t.psych_impatience),
          psych_overconfidence: Boolean(t.psych_overconfidence),
          psych_early_exit: Boolean(t.psych_early_exit),
          followed_trading_plan: t.followed_trading_plan !== false,
          followed_risk_management: t.followed_risk_management !== false,
          reason_for_entry: t.reason_for_entry || '',
          market_analysis: t.market_analysis || '',
          poi_justification: t.poi_justification || '',
          exit_reasoning: t.exit_reasoning || '',
          what_went_right: t.what_went_right || '',
          what_went_wrong: t.what_went_wrong || '',
          lessons_learned: t.lessons_learned || '',
        });
        // Auto-expand optional drawer only if the trade actually uses partial exits or manual override
        if ((t.executions && t.executions.length > 0) || t.use_manual_pnl) {
          setShowOptional(true);
        }
      } catch (err) {
        notify(err.message || 'Trade not found', 'error');
        navigate('/journal');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [id, isEdit, navigate, notify, reset]);

  const watched = watch();
  const activeSpec = instrumentsMap[String(watched.instrument || '').toUpperCase()];

  const liveMetrics = useMemo(() => {
    return calculateTradeMetrics(
      {
        ...watched,
        entry_time: fromDateTimeLocal(watched.entry_time),
        exit_time: fromDateTimeLocal(watched.exit_time),
        executions: (watched.executions || []).map((ex) => ({
          ...ex,
          exit_time: fromDateTimeLocal(ex.exit_time),
        })),
      },
      activeSpec
    );
  }, [watched, activeSpec]);

  const toggleConfluence = (label) =>
    setConfluences((prev) =>
      prev.includes(label) ? prev.filter((c) => c !== label) : [...prev, label]
    );

  const onSubmit = async (values) => {
    setSaving(true);
    try {
      const payload = {
        ...values,
        account_id: values.account_id || null,
        stop_loss: values.stop_loss === '' ? null : values.stop_loss,
        take_profit: values.take_profit === '' ? null : values.take_profit,
        exit_price: values.exit_price === '' ? null : values.exit_price,
        account_balance_at_entry: values.account_balance_at_entry === '' ? null : values.account_balance_at_entry,
        manual_risk_amount: values.manual_risk_amount === '' ? null : values.manual_risk_amount,
        manual_pnl_override: values.manual_pnl_override === '' ? null : values.manual_pnl_override,
        entry_time: fromDateTimeLocal(values.entry_time),
        exit_time: fromDateTimeLocal(values.exit_time),
        executions: (values.executions || []).map((ex) => ({
          ...ex,
          exit_time: fromDateTimeLocal(ex.exit_time),
        })),
        confluences,
      };

      const res = isEdit
        ? await apiRequest(`/api/trades/${id}`, { method: 'PUT', body: JSON.stringify(payload) })
        : await apiRequest('/api/trades', { method: 'POST', body: JSON.stringify(payload) });

      const savedTrade = res.data;

      if (!isEdit && pendingFiles.length > 0 && savedTrade?.id) {
        for (const item of pendingFiles) {
          const fd = new FormData();
          fd.append('file', item.file);
          fd.append('category', item.category);
          if (item.caption) fd.append('caption', item.caption);
          await apiRequest(`/api/trades/${savedTrade.id}/screenshots`, {
            method: 'POST',
            body: fd,
          });
        }
      }

      triggerRefresh();
      notify(isEdit ? `${savedTrade.trade_ref} updated` : `${savedTrade.trade_ref} saved`);
      navigate('/journal');
    } catch (err) {
      notify(err.message || 'Could not save trade', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="py-20 text-center font-mono text-[12px] text-muted">Loading trade…</div>;
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 max-w-5xl">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3.5">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="ej-btn-ghost p-1.5"
            aria-label="Back"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="flex items-center gap-2.5">
            <h1 className="text-[19px] font-medium tracking-[-0.02em] text-ink">
              {isEdit ? `Edit ${existingRef}` : 'Log Trade'}
            </h1>
            {!isEdit && (
              <span className="font-mono text-[10px] text-gold border border-gold/40 bg-gold/10 px-1.5 py-0.5 rounded-xs">
                REF: AUTO
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button type="button" onClick={() => navigate('/journal')} className="ej-btn-secondary">
            Cancel
          </button>
          <button type="submit" disabled={saving} className="ej-btn-primary">
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Saving…' : isEdit ? 'Update' : 'Save Trade'}
          </button>
        </div>
      </div>

      {/* Live Auto-Calculation Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 border border-line bg-surface rounded-xs divide-y sm:divide-y-0 sm:divide-x divide-line">
        <div className="px-3 py-2">
          <div className="text-[9.5px] font-mono uppercase text-muted">Plan R:R</div>
          <div className="font-fin text-[13.5px] text-ink mt-0.5">
            {liveMetrics.planned_rr !== null ? `${liveMetrics.planned_rr}R` : '—'}
          </div>
        </div>
        <div className="px-3 py-2">
          <div className="text-[9.5px] font-mono uppercase text-muted">Risk</div>
          <div className="font-fin text-[13.5px] text-ink mt-0.5">
            {formatCurrency(liveMetrics.initial_risk, currency)}
            {liveMetrics.risk_percent !== null && (
              <span className="text-[10.5px] text-muted ml-1">({liveMetrics.risk_percent}%)</span>
            )}
          </div>
        </div>
        <div className="px-3 py-2">
          <div className="text-[9.5px] font-mono uppercase text-muted">Net P&L</div>
          <div className={`font-fin text-[13.5px] font-medium mt-0.5 ${watched.status === 'open' ? 'text-gold' : pnlColorClass(liveMetrics.net_pnl)}`}>
            {watched.status === 'open' ? 'OPEN' : formatCurrency(liveMetrics.net_pnl, currency, true)}
          </div>
        </div>
        <div className="px-3 py-2">
          <div className="text-[9.5px] font-mono uppercase text-muted">Actual R</div>
          <div className={`font-fin text-[13.5px] font-medium mt-0.5 ${pnlColorClass(liveMetrics.actual_r)}`}>
            {formatR(liveMetrics.actual_r)}
          </div>
        </div>
        <div className="px-3 py-2 col-span-2 sm:col-span-1">
          <div className="text-[9.5px] font-mono uppercase text-muted">Day / Duration</div>
          <div className="font-fin text-[12.5px] text-muted mt-0.5 truncate">
            {liveMetrics.day_of_week?.slice(0, 3) || '—'} · {liveMetrics.duration_formatted}
          </div>
        </div>
      </div>

      {!liveMetrics.spec_valid && watched.instrument && (
        <div className="border border-gold/50 bg-gold/10 px-3 py-2 rounded-xs flex items-center gap-2 text-[12px] text-gold">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>
            No contract spec for <strong>{watched.instrument}</strong>. Add it in Settings or use Manual P&L Override under More Details.
          </span>
        </div>
      )}

      {/* Essential Fields — Single Clean Card */}
      <section className="border border-line bg-bg rounded-xs p-4 sm:p-5 space-y-5">
        {/* Row 1: Basics */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
          <div>
            <label className="ej-label">Date</label>
            <input type="date" {...register('trade_date')} className="ej-input font-mono" />
            {errors.trade_date && <p className="text-[11px] text-loss mt-1">{errors.trade_date.message}</p>}
          </div>
          <div>
            <label className="ej-label">Instrument *</label>
            <input list="instrument-list" {...register('instrument')} className="ej-input uppercase font-mono" />
            <datalist id="instrument-list">
              {instruments.map((inst) => (
                <option key={inst.symbol} value={inst.symbol}>{inst.display_name}</option>
              ))}
            </datalist>
          </div>
          <div>
            <label className="ej-label">Direction</label>
            <select {...register('direction')} className="ej-select">
              <option value="buy">Buy (Long)</option>
              <option value="sell">Sell (Short)</option>
            </select>
          </div>
          <div>
            <label className="ej-label">Session</label>
            <select {...register('session')} className="ej-select">
              {SESSIONS.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div>
            <label className="ej-label">Status</label>
            <select {...register('status')} className="ej-select">
              <option value="closed">Closed</option>
              <option value="open">Open</option>
            </select>
          </div>
        </div>

        {/* Row 2: Execution */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5 pt-4 border-t border-line/70">
          <div>
            <label className="ej-label">Entry Price *</label>
            <input type="number" step="any" {...register('entry_price')} className="ej-input font-fin" />
            {errors.entry_price && <p className="text-[11px] text-loss mt-1">{errors.entry_price.message}</p>}
          </div>
          <div>
            <label className="ej-label">Stop Loss</label>
            <input type="number" step="any" {...register('stop_loss')} className="ej-input font-fin" />
          </div>
          <div>
            <label className="ej-label">Take Profit</label>
            <input type="number" step="any" {...register('take_profit')} className="ej-input font-fin" />
          </div>
          <div>
            <label className="ej-label">Exit Price {execFields.length > 0 ? '(avg)' : ''}</label>
            <input
              type="number"
              step="any"
              disabled={execFields.length > 0}
              {...register('exit_price')}
              className="ej-input font-fin disabled:opacity-50"
            />
          </div>
          <div>
            <label className="ej-label">Lot Size *</label>
            <input type="number" step="any" {...register('lot_size')} className="ej-input font-fin" />
            {errors.lot_size && <p className="text-[11px] text-loss mt-1">{errors.lot_size.message}</p>}
          </div>
          <div>
            <label className="ej-label">Comm. ({currency})</label>
            <input type="number" step="any" {...register('commission')} className="ej-input font-fin" />
          </div>
        </div>

        {/* Row 3: Key Setup & Discipline */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3.5 pt-4 border-t border-line/70 items-end">
          <div>
            <label className="ej-label">Setup / Model</label>
            <select {...register('entry_model')} className="ej-select">
              <option value="">Unspecified</option>
              {ENTRY_MODELS.map((v) => <option key={v} value={v}>{v}</option>)}
            </select>
          </div>
          <div>
            <label className="ej-label">HTF Bias</label>
            <select {...register('htf_bias')} className="ej-select">
              <option value="">Unspecified</option>
              {HTF_BIASES.map((v) => <option key={v} value={v}>{v}</option>)}
            </select>
          </div>
          <div>
            <label className="ej-label">Timeframe</label>
            <select {...register('entry_timeframe')} className="ej-select">
              <option value="">Unspecified</option>
              {TIMEFRAMES.map((v) => <option key={v} value={v}>{v}</option>)}
            </select>
          </div>
          <div>
            <label className="ej-label">Confidence ({watched.confidence_level || 7}/10)</label>
            <input
              type="range"
              min="1"
              max="10"
              step="1"
              {...register('confidence_level')}
              className="w-full accent-[#D6AD72] h-[30px]"
            />
          </div>
          <div className="col-span-2 sm:col-span-4 lg:col-span-1 flex lg:flex-col justify-start gap-3 lg:gap-1.5 text-[12px] pb-0.5">
            <label className="flex items-center gap-1.5 text-ink cursor-pointer whitespace-nowrap">
              <input type="checkbox" {...register('followed_trading_plan')} className="accent-[#36B37E]" />
              <span>Followed plan</span>
            </label>
            <label className="flex items-center gap-1.5 text-ink cursor-pointer whitespace-nowrap">
              <input type="checkbox" {...register('followed_risk_management')} className="accent-[#36B37E]" />
              <span>Respected SL</span>
            </label>
          </div>
        </div>

        {/* Row 4: Two Text Areas — Mistakes & Improvements */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-line/70">
          <div>
            <label className="ej-label">Mistakes / What went wrong</label>
            <textarea
              rows={3}
              {...register('what_went_wrong')}
              placeholder="e.g. Entered before M5 candle close, moved SL, chased London open..."
              className="ej-input resize-y"
            />
          </div>
          <div>
            <label className="ej-label">Improvements / Lessons learned</label>
            <textarea
              rows={3}
              {...register('lessons_learned')}
              placeholder="e.g. Wait for liquidity sweep + displacement before entering..."
              className="ej-input resize-y"
            />
          </div>
        </div>
      </section>

      {/* Single Collapsible Optional Details Panel */}
      <div className="border border-line bg-bg rounded-xs overflow-hidden">
        <button
          type="button"
          onClick={() => setShowOptional((v) => !v)}
          className="w-full px-4 py-2.5 bg-surface hover:bg-elevated/80 flex items-center justify-between text-left transition-colors"
        >
          <div className="flex items-center gap-2.5">
            {showOptional ? (
              <ChevronDown className="w-3.5 h-3.5 text-muted" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 text-muted" />
            )}
            <span className="text-[12px] font-medium text-ink">
              More Details (Optional)
            </span>
            <span className="text-[11px] text-muted hidden sm:inline">
              Screenshots · Partial exits · Psychology tags · Swap & timestamps
            </span>
          </div>
          {(screenshots.length > 0 || pendingFiles.length > 0 || execFields.length > 0) && (
            <span className="text-[10.5px] font-mono text-gold">
              {execFields.length > 0 ? `${execFields.length} legs ` : ''}
              {screenshots.length + pendingFiles.length > 0
                ? `${screenshots.length + pendingFiles.length} charts`
                : ''}
            </span>
          )}
        </button>

        {showOptional && (
          <div className="p-4 sm:p-5 border-t border-line space-y-5">
            {/* Extra Execution & Account */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
              {accounts.length > 1 && (
                <div>
                  <label className="ej-label">Account</label>
                  <select {...register('account_id')} className="ej-select">
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>{a.name}</option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="ej-label">Swap ({currency}, ±)</label>
                <input type="number" step="any" {...register('swap')} className="ej-input font-fin" />
              </div>
              <div>
                <label className="ej-label">Balance at Entry</label>
                <input type="number" step="any" {...register('account_balance_at_entry')} className="ej-input font-fin" />
              </div>
              <div>
                <label className="ej-label">Entry Time</label>
                <input type="datetime-local" {...register('entry_time')} className="ej-input font-mono text-[11px]" />
              </div>
              <div>
                <label className="ej-label">Exit Time</label>
                <input type="datetime-local" {...register('exit_time')} className="ej-input font-mono text-[11px]" />
              </div>
            </div>

            {/* Extra SMC Tags */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 pt-4 border-t border-line/70">
              <div>
                <label className="ej-label">Market Structure</label>
                <select {...register('market_structure')} className="ej-select">
                  <option value="">Unspecified</option>
                  {MARKET_STRUCTURES.map((v) => <option key={v} value={v}>{v}</option>)}
                </select>
              </div>
              <div>
                <label className="ej-label">Liquidity Event</label>
                <select {...register('liquidity_event')} className="ej-select">
                  <option value="">Unspecified</option>
                  {LIQUIDITY_EVENTS.map((v) => <option key={v} value={v}>{v}</option>)}
                </select>
              </div>
              <div>
                <label className="ej-label">Pricing Array</label>
                <select {...register('premium_discount')} className="ej-select">
                  <option value="">Unspecified</option>
                  {PREMIUM_DISCOUNT.map((v) => <option key={v} value={v}>{v}</option>)}
                </select>
              </div>
              <div>
                <label className="ej-label">Emotional State</label>
                <select {...register('emotional_state')} className="ej-select">
                  {EMOTIONAL_STATES.map((st) => <option key={st} value={st}>{st}</option>)}
                </select>
              </div>
            </div>

            {/* Behaviour Flags */}
            <div className="pt-4 border-t border-line/70">
              <label className="ej-label mb-2">Mistake Flags</label>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                {[
                  ['psych_fomo', 'FOMO'],
                  ['psych_revenge', 'Revenge'],
                  ['psych_hesitation', 'Hesitation'],
                  ['psych_impatience', 'Impatience'],
                  ['psych_overconfidence', 'Overconfidence'],
                  ['psych_early_exit', 'Early Exit'],
                ].map(([name, label]) => (
                  <label
                    key={name}
                    className={`flex items-center gap-2 border px-2.5 py-1.5 rounded-xs cursor-pointer text-[11.5px] transition-colors ${
                      watched[name]
                        ? 'border-loss/60 bg-loss/10 text-loss'
                        : 'border-line bg-surface text-muted hover:text-ink'
                    }`}
                  >
                    <input type="checkbox" {...register(name)} className="accent-[#E05B62]" />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* Confluences */}
            <div className="pt-4 border-t border-line/70">
              <label className="ej-label mb-2">Confluences</label>
              <div className="flex flex-wrap gap-1.5">
                {CONFLUENCE_OPTIONS.map((conf) => {
                  const active = confluences.includes(conf);
                  return (
                    <button
                      key={conf}
                      type="button"
                      onClick={() => toggleConfluence(conf)}
                      className={`px-2 py-0.5 text-[11px] font-mono border rounded-xs transition-colors ${
                        active
                          ? 'border-gold bg-gold/15 text-gold'
                          : 'border-line bg-surface text-muted hover:text-ink'
                      }`}
                    >
                      {conf}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Partial Exits */}
            <div className="pt-4 border-t border-line/70 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-mono uppercase tracking-wider text-muted">
                  Partial Exits / Scale-outs
                </span>
                <button
                  type="button"
                  onClick={() =>
                    appendExec({ exit_price: '', lot_size: '', exit_time: '', commission: 0, swap: 0, notes: '' })
                  }
                  className="ej-btn-secondary py-1 text-[11.5px]"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Exit Leg
                </button>
              </div>
              {execFields.map((field, index) => (
                <div
                  key={field.id}
                  className="grid grid-cols-2 sm:grid-cols-6 gap-2 border border-line bg-surface/60 p-2 rounded-xs items-end"
                >
                  <div>
                    <label className="ej-label">Exit Price</label>
                    <input type="number" step="any" {...register(`executions.${index}.exit_price`)} className="ej-input font-fin" />
                  </div>
                  <div>
                    <label className="ej-label">Lots</label>
                    <input type="number" step="any" {...register(`executions.${index}.lot_size`)} className="ej-input font-fin" />
                  </div>
                  <div>
                    <label className="ej-label">Comm.</label>
                    <input type="number" step="any" {...register(`executions.${index}.commission`)} className="ej-input font-fin" />
                  </div>
                  <div>
                    <label className="ej-label">Swap</label>
                    <input type="number" step="any" {...register(`executions.${index}.swap`)} className="ej-input font-fin" />
                  </div>
                  <div>
                    <label className="ej-label">Notes</label>
                    <input type="text" {...register(`executions.${index}.notes`)} placeholder="Partial at +2R" className="ej-input" />
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => removeExec(index)}
                      className="ej-btn-danger py-1.5 px-2.5"
                      title="Remove leg"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Manual P&L Override */}
            <div className="pt-4 border-t border-line/70 flex flex-wrap items-end gap-4">
              <label className="flex items-center gap-2 text-[12px] text-ink cursor-pointer h-[30px]">
                <input type="checkbox" {...register('use_manual_pnl')} className="accent-[#D6AD72]" />
                <span>Manual Net P&L Override</span>
              </label>
              {watched.use_manual_pnl && (
                <>
                  <div className="w-36">
                    <label className="ej-label">Manual Net P&L</label>
                    <input type="number" step="any" {...register('manual_pnl_override')} className="ej-input font-fin" />
                  </div>
                  <div className="w-36">
                    <label className="ej-label">Manual Risk ($)</label>
                    <input type="number" step="any" {...register('manual_risk_amount')} className="ej-input font-fin" />
                  </div>
                </>
              )}
            </div>

            {/* Screenshots */}
            <div className="pt-4 border-t border-line/70">
              <label className="ej-label mb-2">Chart Screenshots</label>
              <ScreenshotUploader
                tradeId={isEdit ? id : null}
                screenshots={screenshots}
                pendingFiles={pendingFiles}
                onPendingChange={setPendingFiles}
                onUploaded={(shot, replacedId) => {
                  setScreenshots((prev) =>
                    replacedId ? prev.map((s) => (s.id === replacedId ? shot : s)) : [...prev, shot]
                  );
                }}
                onDeleted={(shotId) => setScreenshots((prev) => prev.filter((s) => s.id !== shotId))}
              />
            </div>
          </div>
        )}
      </div>
    </form>
  );
}
