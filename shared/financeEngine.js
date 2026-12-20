/**
 * EDGE JOURNAL — Single Source of Truth Financial Calculation Engine
 * Pure ES module shared between backend (Node.js) and frontend (React/Vite).
 *
 * Conventions:
 * - Direction: 'buy' (long) | 'sell' (short)
 * - Commission / Fees: positive monetary cost subtracted from gross P&L
 * - Swap: signed monetary amount (negative = rollover cost, positive = credit)
 * - Partial exits: modeled via `executions` array [{ id, exit_price, lot_size, exit_time, commission, swap, fees, notes }]
 * - Open trades: NEVER report unrealized or hypothetical P&L as realized closed P&L.
 * - Win rate: wins / (wins + losses) — excludes breakeven and open trades.
 * - Manual P&L override: when `manual_pnl_override` is finite and `use_manual_pnl` is true (or contract spec is incomplete).
 */

export const BREAKEVEN_EPSILON = 0.01;

export const DEFAULT_INSTRUMENTS = [
  {
    symbol: 'XAUUSD',
    display_name: 'Gold / US Dollar',
    asset_class: 'metal',
    contract_size: 100,
    tick_size: 0.01,
    tick_value: 1,
    pip_size: 0.1,
    digits: 2,
    quote_currency: 'USD',
    conversion_rate_to_account: 1,
  },
  {
    symbol: 'EURUSD',
    display_name: 'Euro / US Dollar',
    asset_class: 'forex',
    contract_size: 100000,
    tick_size: 0.00001,
    tick_value: 1,
    pip_size: 0.0001,
    digits: 5,
    quote_currency: 'USD',
    conversion_rate_to_account: 1,
  },
  {
    symbol: 'GBPUSD',
    display_name: 'British Pound / US Dollar',
    asset_class: 'forex',
    contract_size: 100000,
    tick_size: 0.00001,
    tick_value: 1,
    pip_size: 0.0001,
    digits: 5,
    quote_currency: 'USD',
    conversion_rate_to_account: 1,
  },
  {
    symbol: 'USDJPY',
    display_name: 'US Dollar / Japanese Yen',
    asset_class: 'forex',
    contract_size: 100000,
    tick_size: 0.001,
    tick_value: 0.67,
    pip_size: 0.01,
    digits: 3,
    quote_currency: 'JPY',
    conversion_rate_to_account: 1,
  },
  {
    symbol: 'AUDUSD',
    display_name: 'Australian Dollar / US Dollar',
    asset_class: 'forex',
    contract_size: 100000,
    tick_size: 0.00001,
    tick_value: 1,
    pip_size: 0.0001,
    digits: 5,
    quote_currency: 'USD',
    conversion_rate_to_account: 1,
  },
  {
    symbol: 'USDCAD',
    display_name: 'US Dollar / Canadian Dollar',
    asset_class: 'forex',
    contract_size: 100000,
    tick_size: 0.00001,
    tick_value: 0.72,
    pip_size: 0.0001,
    digits: 5,
    quote_currency: 'CAD',
    conversion_rate_to_account: 1,
  },
  {
    symbol: 'NZDUSD',
    display_name: 'New Zealand Dollar / US Dollar',
    asset_class: 'forex',
    contract_size: 100000,
    tick_size: 0.00001,
    tick_value: 1,
    pip_size: 0.0001,
    digits: 5,
    quote_currency: 'USD',
    conversion_rate_to_account: 1,
  },
  {
    symbol: 'EURJPY',
    display_name: 'Euro / Japanese Yen',
    asset_class: 'forex',
    contract_size: 100000,
    tick_size: 0.001,
    tick_value: 0.67,
    pip_size: 0.01,
    digits: 3,
    quote_currency: 'JPY',
    conversion_rate_to_account: 1,
  },
  {
    symbol: 'GBPJPY',
    display_name: 'British Pound / Japanese Yen',
    asset_class: 'forex',
    contract_size: 100000,
    tick_size: 0.001,
    tick_value: 0.67,
    pip_size: 0.01,
    digits: 3,
    quote_currency: 'JPY',
    conversion_rate_to_account: 1,
  },
  {
    symbol: 'NAS100',
    display_name: 'Nasdaq 100 Index',
    asset_class: 'index',
    contract_size: 1,
    tick_size: 0.1,
    tick_value: 0.1,
    pip_size: 1,
    digits: 2,
    quote_currency: 'USD',
    conversion_rate_to_account: 1,
  },
  {
    symbol: 'US30',
    display_name: 'Dow Jones 30 Index',
    asset_class: 'index',
    contract_size: 1,
    tick_size: 1,
    tick_value: 1,
    pip_size: 1,
    digits: 1,
    quote_currency: 'USD',
    conversion_rate_to_account: 1,
  },
  {
    symbol: 'BTCUSD',
    display_name: 'Bitcoin / US Dollar',
    asset_class: 'crypto',
    contract_size: 1,
    tick_size: 0.01,
    tick_value: 0.01,
    pip_size: 1,
    digits: 2,
    quote_currency: 'USD',
    conversion_rate_to_account: 1,
  },
];

export function toNumber(val) {
  if (val === null || val === undefined || val === '') return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

export function roundTo(val, decimals = 2) {
  if (val === null || val === undefined || !Number.isFinite(val)) return null;
  const factor = 10 ** decimals;
  return Math.round((val + Number.EPSILON) * factor) / factor;
}

export function getDirectionSign(direction) {
  const d = String(direction || '').toLowerCase();
  if (d === 'buy' || d === 'long') return 1;
  if (d === 'sell' || d === 'short') return -1;
  return 0;
}

export function isValidInstrumentSpec(spec) {
  if (!spec) return false;
  const tickSize = toNumber(spec.tick_size);
  const tickValue = toNumber(spec.tick_value);
  const conv = toNumber(spec.conversion_rate_to_account ?? 1);
  return (
    tickSize !== null &&
    tickSize > 0 &&
    tickValue !== null &&
    tickValue > 0 &&
    conv !== null &&
    conv > 0
  );
}

/**
 * Value per 1.0 full price unit for 1.0 standard lot in account currency.
 */
export function getPriceUnitValuePerLot(spec) {
  if (!isValidInstrumentSpec(spec)) return null;
  const tickSize = toNumber(spec.tick_size);
  const tickValue = toNumber(spec.tick_value);
  const conv = toNumber(spec.conversion_rate_to_account ?? 1);
  return (tickValue / tickSize) * conv;
}

/**
 * Calculate Planned Risk-to-Reward ratio.
 * |TP - Entry| / |Entry - SL|
 */
export function calculatePlannedRR(entryPrice, stopLoss, takeProfit, direction = null) {
  const entry = toNumber(entryPrice);
  const sl = toNumber(stopLoss);
  const tp = toNumber(takeProfit);
  if (entry === null || sl === null || tp === null) return null;
  const riskDist = Math.abs(entry - sl);
  if (riskDist === 0) return null;
  const rewardDist = Math.abs(tp - entry);
  // If direction provided and TP is on the wrong side of entry, return negative R:R as warning signal
  const sign = getDirectionSign(direction);
  if (sign !== 0) {
    const directionalReward = (tp - entry) * sign;
    return roundTo(directionalReward / riskDist, 2);
  }
  return roundTo(rewardDist / riskDist, 2);
}

/**
 * Calculate Initial Monetary Risk in account currency.
 */
export function calculateInitialRisk(entryPrice, stopLoss, lotSize, spec) {
  const entry = toNumber(entryPrice);
  const sl = toNumber(stopLoss);
  const lots = toNumber(lotSize);
  const unitVal = getPriceUnitValuePerLot(spec);
  if (entry === null || sl === null || lots === null || lots <= 0 || unitVal === null) {
    return null;
  }
  const dist = Math.abs(entry - sl);
  if (dist === 0) return null;
  return roundTo(dist * unitVal * lots, 2);
}

/**
 * Calculate price move in pips.
 */
export function calculatePips(entryPrice, exitPrice, direction, spec) {
  const entry = toNumber(entryPrice);
  const exit = toNumber(exitPrice);
  const pipSize = toNumber(spec?.pip_size);
  const sign = getDirectionSign(direction);
  if (entry === null || exit === null || !pipSize || pipSize <= 0 || sign === 0) return null;
  return roundTo(((exit - entry) * sign) / pipSize, 1);
}

/**
 * Calculate gross P&L for a single leg (entry -> exit for given lotSize).
 */
export function calculateLegGrossPnl(entryPrice, exitPrice, lotSize, direction, spec) {
  const entry = toNumber(entryPrice);
  const exit = toNumber(exitPrice);
  const lots = toNumber(lotSize);
  const sign = getDirectionSign(direction);
  const unitVal = getPriceUnitValuePerLot(spec);
  if (
    entry === null ||
    exit === null ||
    lots === null ||
    lots <= 0 ||
    sign === 0 ||
    unitVal === null
  ) {
    return null;
  }
  return roundTo((exit - entry) * sign * unitVal * lots, 2);
}

/**
 * Calculate trade duration in minutes from entry_time and exit_time (ISO strings or Date).
 */
export function calculateDurationMinutes(entryTime, exitTime) {
  if (!entryTime || !exitTime) return null;
  const start = new Date(entryTime).getTime();
  const end = new Date(exitTime).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return null;
  return Math.round((end - start) / 60000);
}

export function formatDuration(minutes) {
  if (minutes === null || minutes === undefined || !Number.isFinite(minutes)) return '—';
  if (minutes < 60) return `${Math.round(minutes)}m`;
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const mins = Math.round(minutes % 60);
  if (days > 0) return `${days}d ${hours}h`;
  return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
}

/**
 * Derive day of week, month label, and year from a trade date string (YYYY-MM-DD or ISO).
 */
export function deriveCalendarMetadata(tradeDate) {
  if (!tradeDate) return { day_of_week: null, month_label: null, year: null, weekday_index: null };
  const iso = String(tradeDate).slice(0, 10);
  const parts = iso.split('-').map(Number);
  if (parts.length !== 3 || parts.some((p) => !Number.isFinite(p))) {
    return { day_of_week: null, month_label: null, year: null, weekday_index: null };
  }
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const months = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];
  return {
    day_of_week: days[d.getUTCDay()],
    weekday_index: d.getUTCDay(),
    month_label: months[d.getUTCMonth()],
    year: d.getUTCFullYear(),
  };
}

/**
 * Full single-trade computation.
 * Supports:
 * - Closed trades with single exit_price
 * - Closed or partially closed trades with `executions` array
 * - Open trades (realized P&L is null unless partial exits exist; NEVER treated as closed result)
 * - Manual P&L override when contract/conversion data is missing or broker statement differs
 */
export function calculateTradeMetrics(trade, instrumentSpec = null, epsilon = BREAKEVEN_EPSILON) {
  const direction = trade.direction;
  const status = String(trade.status || 'open').toLowerCase() === 'closed' ? 'closed' : 'open';
  const entryPrice = toNumber(trade.entry_price);
  const stopLoss = toNumber(trade.stop_loss);
  const takeProfit = toNumber(trade.take_profit);
  const exitPrice = toNumber(trade.exit_price);
  const totalLots = toNumber(trade.lot_size);
  const baseCommission = Math.abs(toNumber(trade.commission) ?? 0);
  const baseFees = Math.abs(toNumber(trade.fees) ?? 0);
  const baseSwap = toNumber(trade.swap) ?? 0;
  const accountBalance = toNumber(trade.account_balance_at_entry);

  const specValid = isValidInstrumentSpec(instrumentSpec);
  const plannedRR = calculatePlannedRR(entryPrice, stopLoss, takeProfit, direction);
  const calculatedInitialRisk = calculateInitialRisk(entryPrice, stopLoss, totalLots, instrumentSpec);
  const initialRisk =
    calculatedInitialRisk !== null
      ? calculatedInitialRisk
      : toNumber(trade.manual_risk_amount);

  const riskPercent =
    initialRisk !== null && accountBalance !== null && accountBalance > 0
      ? roundTo((initialRisk / accountBalance) * 100, 2)
      : null;

  const executions = Array.isArray(trade.executions)
    ? trade.executions.filter((e) => toNumber(e.lot_size) > 0 && toNumber(e.exit_price) !== null)
    : [];

  let closedLots = 0;
  let remainingLots = totalLots;
  let grossPnl = null;
  let totalCommission = baseCommission;
  let totalFees = baseFees;
  let totalSwap = baseSwap;
  let weightedExitPrice = exitPrice;
  let lastExitTime = trade.exit_time || null;
  let hasPartialExits = executions.length > 0;
  let calculationSource = 'spec';

  if (executions.length > 0) {
    let execGrossSum = 0;
    let execCommissionSum = 0;
    let execFeesSum = 0;
    let execSwapSum = 0;
    let weightedExitNumerator = 0;
    let allLegsCalculated = true;

    for (const ex of executions) {
      const exLots = toNumber(ex.lot_size);
      const exPrice = toNumber(ex.exit_price);
      closedLots += exLots;
      weightedExitNumerator += exPrice * exLots;
      execCommissionSum += Math.abs(toNumber(ex.commission) ?? 0);
      execFeesSum += Math.abs(toNumber(ex.fees) ?? 0);
      execSwapSum += toNumber(ex.swap) ?? 0;
      if (ex.exit_time) {
        if (!lastExitTime || new Date(ex.exit_time) > new Date(lastExitTime)) {
          lastExitTime = ex.exit_time;
        }
      }
      const legPnl = calculateLegGrossPnl(entryPrice, exPrice, exLots, direction, instrumentSpec);
      if (legPnl === null) {
        allLegsCalculated = false;
      } else {
        execGrossSum += legPnl;
      }
    }

    closedLots = roundTo(closedLots, 4);
    remainingLots = totalLots !== null ? roundTo(Math.max(0, totalLots - closedLots), 4) : null;
    weightedExitPrice = closedLots > 0 ? roundTo(weightedExitNumerator / closedLots, instrumentSpec?.digits ?? 5) : null;
    totalCommission = roundTo(baseCommission + execCommissionSum, 2);
    totalFees = roundTo(baseFees + execFeesSum, 2);
    totalSwap = roundTo(baseSwap + execSwapSum, 2);
    grossPnl = allLegsCalculated ? roundTo(execGrossSum, 2) : null;
    calculationSource = 'executions';
  } else if (status === 'closed' && exitPrice !== null && totalLots !== null) {
    closedLots = totalLots;
    remainingLots = 0;
    grossPnl = calculateLegGrossPnl(entryPrice, exitPrice, totalLots, direction, instrumentSpec);
  }

  // Handle manual P&L override
  const manualOverride = toNumber(trade.manual_pnl_override);
  const useManualPnl = Boolean(trade.use_manual_pnl) || (status === 'closed' && !specValid && manualOverride !== null);

  let netPnl = null;
  let partialRealizedPnl = null;
  let isManualPnl = false;

  if (useManualPnl && manualOverride !== null && (status === 'closed' || executions.length > 0)) {
    isManualPnl = true;
    calculationSource = 'manual_override';
    if (status === 'closed') {
      netPnl = roundTo(manualOverride, 2);
      // Reconstruct gross approximately if missing
      if (grossPnl === null) {
        grossPnl = roundTo(manualOverride + totalCommission + totalFees - totalSwap, 2);
      }
    } else {
      partialRealizedPnl = roundTo(manualOverride, 2);
    }
  } else if (grossPnl !== null) {
    const realized = roundTo(grossPnl - totalCommission - totalFees + totalSwap, 2);
    if (status === 'closed') {
      netPnl = realized;
    } else if (executions.length > 0) {
      partialRealizedPnl = realized;
    }
  } else if (status === 'open') {
    calculationSource = executions.length > 0 ? 'executions_incomplete' : 'open';
  } else {
    calculationSource = 'missing_spec';
  }

  // Actual R Multiple ONLY for closed trades with valid net P&L and initial risk > 0
  let actualR = null;
  if (status === 'closed' && netPnl !== null && initialRisk !== null && initialRisk > 0) {
    actualR = roundTo(netPnl / initialRisk, 2);
  }

  // Trade Result classification
  let result = 'open';
  if (status === 'closed') {
    if (netPnl === null) {
      result = 'pending';
    } else if (netPnl > epsilon) {
      result = 'win';
    } else if (netPnl < -epsilon) {
      result = 'loss';
    } else {
      result = 'breakeven';
    }
  }

  const durationMinutes = status === 'closed' || lastExitTime
    ? calculateDurationMinutes(trade.entry_time, lastExitTime)
    : null;

  const pips = weightedExitPrice !== null
    ? calculatePips(entryPrice, weightedExitPrice, direction, instrumentSpec)
    : null;

  const calendar = deriveCalendarMetadata(trade.trade_date);

  return {
    planned_rr: plannedRR,
    initial_risk: initialRisk,
    risk_percent: riskPercent,
    gross_pnl: status === 'closed' ? grossPnl : (executions.length > 0 ? grossPnl : null),
    total_commission: roundTo(totalCommission, 2),
    total_fees: roundTo(totalFees, 2),
    total_swap: roundTo(totalSwap, 2),
    net_pnl: netPnl,
    partial_realized_pnl: partialRealizedPnl,
    actual_r: actualR,
    result,
    pips,
    duration_minutes: durationMinutes,
    duration_formatted: formatDuration(durationMinutes),
    closed_lots: closedLots,
    remaining_lots: remainingLots,
    weighted_exit_price: weightedExitPrice,
    has_partial_exits: hasPartialExits,
    is_manual_pnl: isManualPnl,
    spec_valid: specValid,
    calculation_source: calculationSource,
    ...calendar,
  };
}

/**
 * Enrich a trade record with computed metrics from the engine.
 */
export function enrichTrade(trade, instrumentsMap = {}) {
  const symbolKey = String(trade.instrument || '').toUpperCase();
  const spec = instrumentsMap[symbolKey] || DEFAULT_INSTRUMENTS.find((i) => i.symbol === symbolKey) || null;
  const computed = calculateTradeMetrics(trade, spec);
  return {
    ...trade,
    computed,
  };
}

/**
 * Compute aggregate statistics over a list of enriched trades.
 * Returns ONLY real calculated metrics from saved data.
 */
export function calculatePortfolioStats(trades, startingBalance = 10000) {
  const startBal = toNumber(startingBalance) ?? 10000;
  const all = Array.isArray(trades) ? trades : [];

  // Sort chronologically for equity curve & streaks
  const closed = all
    .filter((t) => String(t.status).toLowerCase() === 'closed' && t.computed?.net_pnl !== null)
    .slice()
    .sort((a, b) => {
      const dateCmp = String(a.trade_date || '').localeCompare(String(b.trade_date || ''));
      if (dateCmp !== 0) return dateCmp;
      const tA = a.exit_time || a.entry_time || a.created_at || '';
      const tB = b.exit_time || b.entry_time || b.created_at || '';
      return String(tA).localeCompare(String(tB));
    });

  const openTrades = all.filter((t) => String(t.status).toLowerCase() !== 'closed');
  const wins = closed.filter((t) => t.computed.result === 'win');
  const losses = closed.filter((t) => t.computed.result === 'loss');
  const breakevens = closed.filter((t) => t.computed.result === 'breakeven');

  const eligibleCount = wins.length + losses.length;
  const winRate = eligibleCount > 0 ? roundTo((wins.length / eligibleCount) * 100, 1) : null;

  const grossProfit = roundTo(
    wins.reduce((acc, t) => acc + t.computed.net_pnl, 0),
    2
  );
  const grossLoss = roundTo(
    losses.reduce((acc, t) => acc + t.computed.net_pnl, 0),
    2
  );
  const absGrossLoss = Math.abs(grossLoss);
  const netPnl = roundTo(closed.reduce((acc, t) => acc + t.computed.net_pnl, 0), 2);
  const totalCommission = roundTo(closed.reduce((acc, t) => acc + (t.computed.total_commission ?? 0), 0), 2);
  const totalSwap = roundTo(closed.reduce((acc, t) => acc + (t.computed.total_swap ?? 0), 0), 2);

  let profitFactor = null;
  if (absGrossLoss > 0) {
    profitFactor = roundTo(grossProfit / absGrossLoss, 2);
  } else if (grossProfit > 0 && absGrossLoss === 0) {
    profitFactor = Infinity;
  }

  const avgWin = wins.length > 0 ? roundTo(grossProfit / wins.length, 2) : null;
  const avgLoss = losses.length > 0 ? roundTo(grossLoss / losses.length, 2) : null;
  const avgLossMag = avgLoss !== null ? Math.abs(avgLoss) : null;

  let expectedValue = null;
  if (eligibleCount > 0) {
    const winProb = wins.length / eligibleCount;
    const lossProb = losses.length / eligibleCount;
    expectedValue = roundTo(winProb * (avgWin ?? 0) - lossProb * (avgLossMag ?? 0), 2);
  }

  const rTrades = closed.filter((t) => t.computed.actual_r !== null && Number.isFinite(t.computed.actual_r));
  const avgR = rTrades.length > 0
    ? roundTo(rTrades.reduce((acc, t) => acc + t.computed.actual_r, 0) / rTrades.length, 2)
    : null;
  const totalR = rTrades.length > 0
    ? roundTo(rTrades.reduce((acc, t) => acc + t.computed.actual_r, 0), 2)
    : null;

  // Largest win / loss
  const largestWin = wins.length > 0
    ? wins.reduce((best, t) => (t.computed.net_pnl > best.computed.net_pnl ? t : best), wins[0])
    : null;
  const largestLoss = losses.length > 0
    ? losses.reduce((worst, t) => (t.computed.net_pnl < worst.computed.net_pnl ? t : worst), losses[0])
    : null;

  // Streaks
  let maxWinStreak = 0;
  let maxLossStreak = 0;
  let curWinStreak = 0;
  let curLossStreak = 0;
  for (const t of closed) {
    if (t.computed.result === 'win') {
      curWinStreak += 1;
      curLossStreak = 0;
      if (curWinStreak > maxWinStreak) maxWinStreak = curWinStreak;
    } else if (t.computed.result === 'loss') {
      curLossStreak += 1;
      curWinStreak = 0;
      if (curLossStreak > maxLossStreak) maxLossStreak = curLossStreak;
    }
    // Breakeven does not reset or extend winning/losing streak
  }

  // Average holding duration
  const durTrades = closed.filter((t) => t.computed.duration_minutes !== null && t.computed.duration_minutes >= 0);
  const avgDurationMinutes = durTrades.length > 0
    ? Math.round(durTrades.reduce((acc, t) => acc + t.computed.duration_minutes, 0) / durTrades.length)
    : null;

  // Equity Curve (grouped by date AND trade-by-trade peak-to-trough drawdown)
  let runningPnl = 0;
  let peakEquity = startBal;
  let maxDrawdownAmount = 0;
  let maxDrawdownPercent = 0;
  let drawdownPeakDate = null;
  let drawdownTroughDate = null;
  let currentPeakDate = null;

  const dailyMap = new Map();
  for (const t of closed) {
    runningPnl += t.computed.net_pnl;
    const eq = startBal + runningPnl;
    const dKey = String(t.trade_date || '').slice(0, 10);

    if (eq > peakEquity) {
      peakEquity = eq;
      currentPeakDate = dKey;
    }
    const ddAmount = peakEquity - eq;
    const ddPct = peakEquity > 0 ? (ddAmount / peakEquity) * 100 : 0;
    if (ddAmount > maxDrawdownAmount) {
      maxDrawdownAmount = ddAmount;
      maxDrawdownPercent = ddPct;
      drawdownPeakDate = currentPeakDate;
      drawdownTroughDate = dKey;
    }

    if (!dailyMap.has(dKey)) {
      dailyMap.set(dKey, {
        date: dKey,
        daily_pnl: 0,
        trades_count: 0,
        wins: 0,
        losses: 0,
        breakevens: 0,
        daily_r: 0,
      });
    }
    const bucket = dailyMap.get(dKey);
    bucket.daily_pnl = roundTo(bucket.daily_pnl + t.computed.net_pnl, 2);
    bucket.trades_count += 1;
    if (t.computed.result === 'win') bucket.wins += 1;
    else if (t.computed.result === 'loss') bucket.losses += 1;
    else if (t.computed.result === 'breakeven') bucket.breakevens += 1;
    if (t.computed.actual_r !== null) {
      bucket.daily_r = roundTo(bucket.daily_r + t.computed.actual_r, 2);
    }
  }

  let cumPnl = 0;
  const equityCurve = [];
  const sortedDates = Array.from(dailyMap.keys()).sort();
  if (sortedDates.length > 0) {
    // Baseline point before first trading day
    equityCurve.push({
      date: 'Start',
      daily_pnl: 0,
      cumulative_pnl: 0,
      equity: roundTo(startBal, 2),
      drawdown: 0,
      trades_count: 0,
      wins: 0,
      losses: 0,
      is_baseline: true,
    });
  }
  let curvePeak = startBal;
  for (const dKey of sortedDates) {
    const day = dailyMap.get(dKey);
    cumPnl = roundTo(cumPnl + day.daily_pnl, 2);
    const equity = roundTo(startBal + cumPnl, 2);
    if (equity > curvePeak) curvePeak = equity;
    const dd = roundTo(curvePeak - equity, 2);
    equityCurve.push({
      ...day,
      cumulative_pnl: cumPnl,
      equity,
      drawdown: dd,
      drawdown_pct: curvePeak > 0 ? roundTo((dd / curvePeak) * 100, 2) : 0,
    });
  }

  const currentEquity = roundTo(startBal + netPnl, 2);
  const returnPercent = startBal > 0 ? roundTo((netPnl / startBal) * 100, 2) : null;

  return {
    starting_balance: roundTo(startBal, 2),
    current_equity: currentEquity,
    return_percent: returnPercent,
    total_trades: all.length,
    closed_trades: closed.length,
    open_trades: openTrades.length,
    wins: wins.length,
    losses: losses.length,
    breakevens: breakevens.length,
    net_pnl: netPnl,
    gross_profit: grossProfit,
    gross_loss: grossLoss,
    total_commission: totalCommission,
    total_swap: totalSwap,
    win_rate: winRate,
    profit_factor: profitFactor,
    avg_win: avgWin,
    avg_loss: avgLoss,
    expected_value: expectedValue,
    avg_r: avgR,
    total_r: totalR,
    max_drawdown: roundTo(maxDrawdownAmount, 2),
    max_drawdown_pct: roundTo(maxDrawdownPercent, 2),
    drawdown_peak_date: drawdownPeakDate,
    drawdown_trough_date: drawdownTroughDate,
    largest_win: largestWin
      ? { id: largestWin.id, ref: largestWin.trade_ref, pnl: largestWin.computed.net_pnl, r: largestWin.computed.actual_r, instrument: largestWin.instrument, date: largestWin.trade_date }
      : null,
    largest_loss: largestLoss
      ? { id: largestLoss.id, ref: largestLoss.trade_ref, pnl: largestLoss.computed.net_pnl, r: largestLoss.computed.actual_r, instrument: largestLoss.instrument, date: largestLoss.trade_date }
      : null,
    max_win_streak: maxWinStreak,
    max_loss_streak: maxLossStreak,
    avg_duration_minutes: avgDurationMinutes,
    avg_duration_formatted: formatDuration(avgDurationMinutes),
    equity_curve: equityCurve,
    daily_breakdown: sortedDates.map((k) => dailyMap.get(k)),
  };
}

/**
 * Group closed trades by a dimension key function and compute summary stats for each group.
 */
export function breakdownBy(trades, keyFn, labelFn = null) {
  const closed = (trades || []).filter(
    (t) => String(t.status).toLowerCase() === 'closed' && t.computed?.net_pnl !== null
  );
  const groups = new Map();
  for (const t of closed) {
    const rawKey = keyFn(t);
    const key = rawKey === null || rawKey === undefined || rawKey === '' ? 'Unspecified' : String(rawKey);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(t);
  }

  const rows = [];
  for (const [key, groupTrades] of groups.entries()) {
    const stats = calculatePortfolioStats(groupTrades, 10000);
    rows.push({
      key,
      label: labelFn ? labelFn(key) : key,
      trades: stats.closed_trades,
      wins: stats.wins,
      losses: stats.losses,
      breakevens: stats.breakevens,
      net_pnl: stats.net_pnl,
      gross_profit: stats.gross_profit,
      gross_loss: stats.gross_loss,
      win_rate: stats.win_rate,
      profit_factor: stats.profit_factor,
      avg_r: stats.avg_r,
      total_r: stats.total_r,
      expected_value: stats.expected_value,
    });
  }
  return rows;
}

/**
 * Behavioural & Psychology analysis + rule-based insights.
 * Emits insights ONLY when sufficient real data exists (minSample per cohort).
 */
export function analyzePsychology(trades, minSample = 3) {
  const closed = (trades || []).filter(
    (t) => String(t.status).toLowerCase() === 'closed' && t.computed?.net_pnl !== null
  );
  const total = closed.length;

  const flagDefs = [
    { key: 'fomo', label: 'FOMO', field: 'psych_fomo', negative: true },
    { key: 'revenge', label: 'Revenge Trading', field: 'psych_revenge', negative: true },
    { key: 'hesitation', label: 'Hesitation', field: 'psych_hesitation', negative: true },
    { key: 'impatience', label: 'Impatience / Impulsive', field: 'psych_impatience', negative: true },
    { key: 'overconfidence', label: 'Overconfidence', field: 'psych_overconfidence', negative: true },
    { key: 'early_exit', label: 'Early Exit', field: 'psych_early_exit', negative: true },
  ];

  const getTagFlag = (t, key) => {
    if (t[`psych_${key}`] === true) return true;
    if (Array.isArray(t.psychology_tags)) {
      return t.psychology_tags.some((tag) => String(tag).toLowerCase() === key);
    }
    return false;
  };

  const frequencies = flagDefs.map((def) => {
    const tagged = closed.filter((t) => getTagFlag(t, def.key));
    const untagged = closed.filter((t) => !getTagFlag(t, def.key));
    const tStats = calculatePortfolioStats(tagged, 10000);
    const uStats = calculatePortfolioStats(untagged, 10000);
    return {
      key: def.key,
      label: def.label,
      count: tagged.length,
      pct: total > 0 ? roundTo((tagged.length / total) * 100, 1) : 0,
      net_pnl: tStats.net_pnl,
      win_rate: tStats.win_rate,
      avg_r: tStats.avg_r,
      other_avg_r: uStats.avg_r,
      other_net_pnl: uStats.net_pnl,
      other_count: untagged.length,
    };
  });

  // Plan adherence & SL discipline
  const planFollowed = closed.filter((t) => t.followed_trading_plan === true);
  const planBroken = closed.filter((t) => t.followed_trading_plan === false);
  const slFollowed = closed.filter((t) => t.followed_risk_management === true);
  const slViolated = closed.filter((t) => t.followed_risk_management === false);

  const planAdherencePct =
    planFollowed.length + planBroken.length > 0
      ? roundTo((planFollowed.length / (planFollowed.length + planBroken.length)) * 100, 1)
      : null;

  const slDisciplinePct =
    slFollowed.length + slViolated.length > 0
      ? roundTo((slFollowed.length / (slFollowed.length + slViolated.length)) * 100, 1)
      : null;

  const confTrades = closed.filter((t) => toNumber(t.confidence_level) !== null);
  const avgConfidence = confTrades.length > 0
    ? roundTo(confTrades.reduce((a, t) => a + Number(t.confidence_level), 0) / confTrades.length, 1)
    : null;

  const disciplinedStats = calculatePortfolioStats(planFollowed, 10000);
  const undisciplinedStats = calculatePortfolioStats(planBroken, 10000);

  const mostCommonMistake = frequencies
    .filter((f) => f.count > 0)
    .sort((a, b) => b.count - a.count)[0] || null;

  const emotionalStates = breakdownBy(closed, (t) => t.emotional_state || 'Neutral')
    .sort((a, b) => b.trades - a.trades);

  // Rule-based insights strictly gated by minSample
  const insights = [];

  for (const f of frequencies) {
    if (f.count >= minSample && f.other_count >= minSample && f.avg_r !== null && f.other_avg_r !== null) {
      const diff = roundTo(f.avg_r - f.other_avg_r, 2);
      if (diff <= -0.15) {
        insights.push({
          severity: 'warning',
          category: f.label,
          message: `Trades tagged as ${f.label} average ${f.avg_r >= 0 ? '+' : ''}${f.avg_r}R across ${f.count} trades, compared to ${f.other_avg_r >= 0 ? '+' : ''}${f.other_avg_r}R on your other ${f.other_count} trades (${diff}R impact).`,
          sample_size: f.count,
        });
      }
    }
  }

  if (
    planFollowed.length >= minSample &&
    planBroken.length >= minSample &&
    disciplinedStats.avg_r !== null &&
    undisciplinedStats.avg_r !== null
  ) {
    const rDiff = roundTo(disciplinedStats.avg_r - undisciplinedStats.avg_r, 2);
    insights.push({
      severity: rDiff >= 0 ? 'positive' : 'neutral',
      category: 'Plan Adherence',
      message: `Following your trading plan yielded ${disciplinedStats.avg_r >= 0 ? '+' : ''}${disciplinedStats.avg_r}R avg (${disciplinedStats.win_rate ?? 0}% WR, n=${planFollowed.length}) vs ${undisciplinedStats.avg_r >= 0 ? '+' : ''}${undisciplinedStats.avg_r}R avg (${undisciplinedStats.win_rate ?? 0}% WR, n=${planBroken.length}) when deviating.`,
      sample_size: planFollowed.length + planBroken.length,
    });
  }

  if (slViolated.length >= minSample) {
    const vStats = calculatePortfolioStats(slViolated, 10000);
    insights.push({
      severity: 'warning',
      category: 'Risk Management',
      message: `Stop-loss / risk violations occurred on ${slViolated.length} trades, producing ${vStats.net_pnl >= 0 ? '+' : ''}${vStats.net_pnl} net P&L.`,
      sample_size: slViolated.length,
    });
  }

  const bestEmotion = emotionalStates.filter((e) => e.trades >= minSample && e.avg_r !== null)
    .sort((a, b) => b.avg_r - a.avg_r)[0];
  const worstEmotion = emotionalStates.filter((e) => e.trades >= minSample && e.avg_r !== null)
    .sort((a, b) => a.avg_r - b.avg_r)[0];

  if (bestEmotion && worstEmotion && bestEmotion.key !== worstEmotion.key) {
    insights.push({
      severity: 'neutral',
      category: 'Emotional State',
      message: `Your strongest recorded state is "${bestEmotion.label}" (${bestEmotion.avg_r >= 0 ? '+' : ''}${bestEmotion.avg_r}R avg, n=${bestEmotion.trades}), whereas "${worstEmotion.label}" averages ${worstEmotion.avg_r >= 0 ? '+' : ''}${worstEmotion.avg_r}R (n=${worstEmotion.trades}).`,
      sample_size: bestEmotion.trades + worstEmotion.trades,
    });
  }

  return {
    total_closed: total,
    plan_adherence_pct: planAdherencePct,
    plan_followed_count: planFollowed.length,
    plan_broken_count: planBroken.length,
    sl_discipline_pct: slDisciplinePct,
    sl_followed_count: slFollowed.length,
    sl_violated_count: slViolated.length,
    avg_confidence: avgConfidence,
    most_common_mistake: mostCommonMistake,
    frequencies,
    disciplined_comparison: {
      disciplined: {
        trades: disciplinedStats.closed_trades,
        net_pnl: disciplinedStats.net_pnl,
        win_rate: disciplinedStats.win_rate,
        avg_r: disciplinedStats.avg_r,
        profit_factor: disciplinedStats.profit_factor,
      },
      undisciplined: {
        trades: undisciplinedStats.closed_trades,
        net_pnl: undisciplinedStats.net_pnl,
        win_rate: undisciplinedStats.win_rate,
        avg_r: undisciplinedStats.avg_r,
        profit_factor: undisciplinedStats.profit_factor,
      },
    },
    emotional_states: emotionalStates,
    insights,
    min_sample_threshold: minSample,
  };
}
