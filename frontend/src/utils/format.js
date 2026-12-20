export const SESSIONS = [
  'Asian',
  'London',
  'New York',
  'London-NY Overlap',
  'Off-Session',
];

export const ENTRY_MODELS = [
  'Order Block',
  'Fair Value Gap',
  'Liquidity Sweep',
  'Breaker Block',
  'CHoCH',
  'BOS',
  'Mitigation Block',
  'IFVG',
  'Silver Bullet',
  'Other',
];

export const TIMEFRAMES = ['1m', '3m', '5m', '15m', '30m', '1H', '4H', 'Daily'];

export const HTF_BIASES = ['Bullish', 'Bearish', 'Ranging', 'Neutral'];

export const MARKET_STRUCTURES = ['BOS', 'CHoCH', 'MSS', 'Internal Structure', 'Range'];

export const LIQUIDITY_EVENTS = [
  'Asian High Sweep',
  'Asian Low Sweep',
  'London High Sweep',
  'London Low Sweep',
  'Previous Day High Sweep',
  'Previous Day Low Sweep',
  'Equal Highs Sweep',
  'Equal Lows Sweep',
  'Internal High Sweep',
  'Internal Low Sweep',
  'None',
];

export const PREMIUM_DISCOUNT = ['Premium', 'Discount', 'Equilibrium'];

export const CONFLUENCE_OPTIONS = [
  'HTF Bias Aligned',
  'Liquidity Sweep',
  'Displacement',
  'FVG Rebalance',
  'Discount Array',
  'Premium Array',
  'Order Block',
  'Breaker Block',
  'SMT Divergence',
  'Killzone',
  'PDH Sweep',
  'PDL Sweep',
  'Equal Highs/Lows',
  'News Catalyst',
  'Counter-Trend',
];

export const EMOTIONAL_STATES = [
  'Calm',
  'Focused',
  'Neutral',
  'Confident',
  'Anxious',
  'Frustrated',
  'Impatient',
  'Fatigued',
  'Overexcited',
];

export const SCREENSHOT_CATEGORIES = [
  { key: 'before_entry', label: 'Before Entry' },
  { key: 'entry', label: 'Entry' },
  { key: 'exit', label: 'Exit' },
  { key: 'additional', label: 'Additional Analysis' },
];

export const DATE_RANGES = [
  { key: '7d', label: '7D' },
  { key: '30d', label: '30D' },
  { key: '90d', label: '90D' },
  { key: 'ytd', label: 'YTD' },
  { key: 'all', label: 'ALL' },
];

export function formatCurrency(value, currency = 'USD', signed = false) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return '—';
  const n = Number(value);
  const symbol = currency === 'EUR' ? '€' : currency === 'GBP' ? '£' : currency === 'JPY' ? '¥' : '$';
  const abs = Math.abs(n).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  if (n < 0) return `-${symbol}${abs}`;
  if (signed && n > 0) return `+${symbol}${abs}`;
  return `${symbol}${abs}`;
}

export function formatR(value, signed = true) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return '—';
  const n = Number(value);
  const s = n.toFixed(2);
  if (signed && n > 0) return `+${s}R`;
  return `${s}R`;
}

export function formatPct(value, signed = false) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return '—';
  const n = Number(value);
  const s = n.toFixed(1);
  if (signed && n > 0) return `+${s}%`;
  return `${s}%`;
}

export function formatPrice(value, digits = 5) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return '—';
  return Number(value).toFixed(digits);
}

export function formatProfitFactor(value) {
  if (value === null || value === undefined) return '—';
  if (value === Infinity || value === '∞') return '∞';
  if (!Number.isFinite(Number(value))) return '—';
  return Number(value).toFixed(2);
}

export function getDateRangeBounds(rangeKey) {
  const now = new Date();
  const to = now.toISOString().slice(0, 10);
  if (rangeKey === 'all') return { from: '', to: '' };
  if (rangeKey === 'ytd') return { from: `${now.getFullYear()}-01-01`, to };
  const days = rangeKey === '7d' ? 7 : rangeKey === '30d' ? 30 : 90;
  const start = new Date(now.getTime() - days * 86400000);
  return { from: start.toISOString().slice(0, 10), to };
}

export function getLocalTodayISO() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function pnlColorClass(val) {
  if (val === null || val === undefined || !Number.isFinite(Number(val))) return 'text-muted';
  if (Number(val) > 0.005) return 'text-profit';
  if (Number(val) < -0.005) return 'text-loss';
  return 'text-muted';
}
