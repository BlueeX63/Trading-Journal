import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_INSTRUMENTS,
  calculatePlannedRR,
  calculateInitialRisk,
  calculateLegGrossPnl,
  calculateTradeMetrics,
  calculatePortfolioStats,
  enrichTrade,
  analyzePsychology,
  deriveCalendarMetadata,
} from './financeEngine.js';

const getSpec = (sym) => DEFAULT_INSTRUMENTS.find((i) => i.symbol === sym);
const instrumentsMap = Object.fromEntries(DEFAULT_INSTRUMENTS.map((i) => [i.symbol, i]));

describe('EDGE JOURNAL Financial Calculation Engine', () => {
  it('calculates planned R:R for long and short positions', () => {
    // Long EURUSD: entry 1.1000, SL 1.0980 (20 pips), TP 1.1060 (60 pips) => 3.0R
    assert.equal(calculatePlannedRR(1.1, 1.098, 1.106, 'buy'), 3);
    // Short XAUUSD: entry 2650, SL 2655 ($5 risk), TP 2635 ($15 reward) => 3.0R
    assert.equal(calculatePlannedRR(2650, 2655, 2635, 'sell'), 3);
    // Missing SL or zero risk returns null
    assert.equal(calculatePlannedRR(1.1, 1.1, 1.12, 'buy'), null);
    assert.equal(calculatePlannedRR(1.1, null, 1.12, 'buy'), null);
  });

  it('calculates initial monetary risk accurately across Forex and Gold', () => {
    // EURUSD: 1 lot, 20 pips (0.0020), tick_size=0.00001, tick_value=1 => 200 ticks * $1 = $200
    assert.equal(calculateInitialRisk(1.1, 1.098, 1, getSpec('EURUSD')), 200);
    // XAUUSD: 0.5 lots, $10 move (1000 ticks * $1 * 0.5) => $500
    assert.equal(calculateInitialRisk(2650, 2640, 0.5, getSpec('XAUUSD')), 500);
    // USDJPY: 1 lot, 0.20 move (200 ticks * 0.67) => $134
    assert.equal(calculateInitialRisk(150.0, 149.8, 1, getSpec('USDJPY')), 134);
  });

  it('computes net P&L including commission, fees, and signed swap for long & short', () => {
    const longTrade = {
      instrument: 'EURUSD',
      direction: 'buy',
      status: 'closed',
      trade_date: '2026-11-10',
      entry_price: 1.1,
      stop_loss: 1.098,
      take_profit: 1.106,
      exit_price: 1.105,
      lot_size: 1,
      commission: 7,
      fees: 1,
      swap: -3.5,
      entry_time: '2026-11-10T08:00:00Z',
      exit_time: '2026-11-10T11:30:00Z',
      account_balance_at_entry: 10000,
    };
    const m = calculateTradeMetrics(longTrade, getSpec('EURUSD'));
    assert.equal(m.initial_risk, 200);
    assert.equal(m.risk_percent, 2);
    assert.equal(m.gross_pnl, 500);
    assert.equal(m.net_pnl, 488.5); // 500 - 7 - 1 + (-3.5)
    assert.equal(m.actual_r, 2.44);
    assert.equal(m.result, 'win');
    assert.equal(m.pips, 50);
    assert.equal(m.duration_minutes, 210);
    assert.equal(m.duration_formatted, '3h 30m');

    const shortTrade = {
      instrument: 'XAUUSD',
      direction: 'sell',
      status: 'closed',
      trade_date: '2026-11-11',
      entry_price: 2660,
      stop_loss: 2665,
      take_profit: 2645,
      exit_price: 2665,
      lot_size: 0.4,
      commission: 4,
      swap: 1.5, // positive swap credit
    };
    const sm = calculateTradeMetrics(shortTrade, getSpec('XAUUSD'));
    // gross = (2665 - 2660) * -1 * 100 * 0.4 = -200
    assert.equal(sm.initial_risk, 200);
    assert.equal(sm.gross_pnl, -200);
    assert.equal(sm.net_pnl, -202.5); // -200 - 4 + 1.5
    assert.equal(sm.actual_r, -1.01);
    assert.equal(sm.result, 'loss');
  });

  it('handles partial exits accurately across multiple execution records', () => {
    const partialTrade = {
      instrument: 'GBPUSD',
      direction: 'buy',
      status: 'closed',
      trade_date: '2026-11-12',
      entry_price: 1.25,
      stop_loss: 1.248,
      take_profit: 1.256,
      lot_size: 1.0,
      commission: 0,
      swap: 0,
      entry_time: '2026-11-12T07:00:00Z',
      executions: [
        { exit_price: 1.252, lot_size: 0.5, exit_time: '2026-11-12T08:00:00Z', commission: 3.5, swap: 0 }, // +$100
        { exit_price: 1.256, lot_size: 0.5, exit_time: '2026-11-12T10:00:00Z', commission: 3.5, swap: -1.0 }, // +$300
      ],
    };
    const m = calculateTradeMetrics(partialTrade, getSpec('GBPUSD'));
    assert.equal(m.has_partial_exits, true);
    assert.equal(m.closed_lots, 1);
    assert.equal(m.remaining_lots, 0);
    assert.equal(m.weighted_exit_price, 1.254);
    assert.equal(m.gross_pnl, 400);
    assert.equal(m.total_commission, 7);
    assert.equal(m.total_swap, -1);
    assert.equal(m.net_pnl, 392);
    assert.equal(m.actual_r, 1.96); // 392 / 200
    assert.equal(m.duration_minutes, 180);
  });

  it('never calculates an open trade realized P&L as closed', () => {
    const openTrade = {
      instrument: 'EURUSD',
      direction: 'buy',
      status: 'open',
      trade_date: '2026-11-14',
      entry_price: 1.09,
      stop_loss: 1.088,
      take_profit: 1.096,
      exit_price: 1.095, // even if an exit price was typed prematurely
      lot_size: 1,
    };
    const m = calculateTradeMetrics(openTrade, getSpec('EURUSD'));
    assert.equal(m.net_pnl, null);
    assert.equal(m.actual_r, null);
    assert.equal(m.result, 'open');
    assert.equal(m.planned_rr, 3);
  });

  it('supports manual P&L override with explicit indicator when spec is missing', () => {
    const customTrade = {
      instrument: 'SPX_CUSTOM',
      direction: 'buy',
      status: 'closed',
      trade_date: '2026-11-15',
      entry_price: 5800,
      stop_loss: 5790,
      take_profit: 5830,
      exit_price: 5820,
      lot_size: 1,
      manual_risk_amount: 100,
      manual_pnl_override: 245.5,
      use_manual_pnl: true,
    };
    const m = calculateTradeMetrics(customTrade, null);
    assert.equal(m.spec_valid, false);
    assert.equal(m.is_manual_pnl, true);
    assert.equal(m.net_pnl, 245.5);
    assert.equal(m.actual_r, 2.46);
    assert.equal(m.result, 'win');
  });

  it('excludes breakeven and open trades from win rate and computes PF, EV, drawdown, and streaks', () => {
    const rawTrades = [
      { id: '1', trade_ref: 'EJ-000001', instrument: 'EURUSD', direction: 'buy', status: 'closed', trade_date: '2026-11-01', entry_price: 1.1, stop_loss: 1.098, exit_price: 1.104, lot_size: 1 }, // +400 (+2R) win
      { id: '2', trade_ref: 'EJ-000002', instrument: 'EURUSD', direction: 'buy', status: 'closed', trade_date: '2026-11-02', entry_price: 1.1, stop_loss: 1.098, exit_price: 1.1, lot_size: 1 }, // 0 breakeven
      { id: '3', trade_ref: 'EJ-000003', instrument: 'EURUSD', direction: 'sell', status: 'closed', trade_date: '2026-11-03', entry_price: 1.1, stop_loss: 1.102, exit_price: 1.102, lot_size: 1 }, // -200 (-1R) loss
      { id: '4', trade_ref: 'EJ-000004', instrument: 'EURUSD', direction: 'sell', status: 'closed', trade_date: '2026-11-04', entry_price: 1.1, stop_loss: 1.102, exit_price: 1.102, lot_size: 1 }, // -200 (-1R) loss
      { id: '5', trade_ref: 'EJ-000005', instrument: 'EURUSD', direction: 'buy', status: 'closed', trade_date: '2026-11-05', entry_price: 1.1, stop_loss: 1.098, exit_price: 1.106, lot_size: 1 }, // +600 (+3R) win
      { id: '6', trade_ref: 'EJ-000006', instrument: 'EURUSD', direction: 'buy', status: 'open', trade_date: '2026-11-06', entry_price: 1.1, stop_loss: 1.098, lot_size: 1 }, // open
    ];
    const enriched = rawTrades.map((t) => enrichTrade(t, instrumentsMap));
    const stats = calculatePortfolioStats(enriched, 10000);

    assert.equal(stats.total_trades, 6);
    assert.equal(stats.closed_trades, 5);
    assert.equal(stats.open_trades, 1);
    assert.equal(stats.wins, 2);
    assert.equal(stats.losses, 2);
    assert.equal(stats.breakevens, 1);
    assert.equal(stats.win_rate, 50); // 2 / (2+2), breakeven excluded
    assert.equal(stats.gross_profit, 1000);
    assert.equal(stats.gross_loss, -400);
    assert.equal(stats.net_pnl, 600);
    assert.equal(stats.profit_factor, 2.5);
    assert.equal(stats.avg_win, 500);
    assert.equal(stats.avg_loss, -200);
    assert.equal(stats.expected_value, 150); // 0.5*500 - 0.5*200
    assert.equal(stats.max_drawdown, 400); // peak 10400 -> trough 10000
    assert.equal(stats.max_loss_streak, 2);
    assert.equal(stats.max_win_streak, 1);
    assert.equal(stats.current_equity, 10600);
  });

  it('derives calendar metadata cleanly from YYYY-MM-DD', () => {
    const meta = deriveCalendarMetadata('2026-12-20');
    assert.equal(meta.day_of_week, 'Sunday');
    assert.equal(meta.month_label, 'December');
    assert.equal(meta.year, 2026);
  });

  it('gates psychology insights behind minimum sample size', () => {
    const smallSample = [
      enrichTrade({
        instrument: 'EURUSD', direction: 'buy', status: 'closed', trade_date: '2026-11-01',
        entry_price: 1.1, stop_loss: 1.098, exit_price: 1.098, lot_size: 1, psych_fomo: true,
      }, instrumentsMap),
    ];
    const analysis = analyzePsychology(smallSample, 3);
    assert.equal(analysis.insights.length, 0);
  });
});
