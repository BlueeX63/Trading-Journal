import { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from 'recharts';
import { formatCurrency, formatR } from '../utils/format.js';

function CustomTooltip({ active, payload, currency, mode, onInspectDay }) {
  if (!active || !payload || !payload.length) return null;
  const pt = payload[0].payload;
  if (pt.is_baseline) {
    return (
      <div className="bg-elevated border border-line px-3 py-2 text-[11.5px] rounded-xs">
        <div className="font-mono text-muted text-[10.5px] mb-1">Starting Balance</div>
        <div className="font-fin text-ink font-medium">{formatCurrency(pt.equity, currency)}</div>
      </div>
    );
  }
  const dayPos = pt.daily_pnl >= 0;
  return (
    <div className="bg-elevated border border-line px-3 py-2.5 text-[11.5px] rounded-xs min-w-[180px]">
      <div className="flex items-center justify-between gap-4 border-b border-line pb-1.5 mb-1.5">
        <span className="font-mono text-ink font-medium">{pt.date}</span>
        <span className="text-[10px] font-mono text-muted">
          {pt.trades_count} {pt.trades_count === 1 ? 'trade' : 'trades'}
        </span>
      </div>
      <div className="space-y-1 font-fin">
        <div className="flex items-center justify-between gap-4">
          <span className="text-muted font-sans text-[11px]">Equity</span>
          <span className="text-ink font-medium">{formatCurrency(pt.equity, currency)}</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-muted font-sans text-[11px]">Cumulative</span>
          <span className={pt.cumulative_pnl >= 0 ? 'text-profit' : 'text-loss'}>
            {formatCurrency(pt.cumulative_pnl, currency, true)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-muted font-sans text-[11px]">Day P&L</span>
          <span className={dayPos ? 'text-profit' : 'text-loss'}>
            {formatCurrency(pt.daily_pnl, currency, true)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-muted font-sans text-[11px]">Day R</span>
          <span className={pt.daily_r >= 0 ? 'text-profit' : 'text-loss'}>
            {formatR(pt.daily_r)}
          </span>
        </div>
        {pt.drawdown > 0 && (
          <div className="flex items-center justify-between gap-4">
            <span className="text-muted font-sans text-[11px]">Drawdown</span>
            <span className="text-loss">-{formatCurrency(pt.drawdown, currency)}</span>
          </div>
        )}
      </div>
      {onInspectDay && (
        <div className="text-[10px] text-gold/80 mt-2 pt-1.5 border-t border-line/60">
          Click point to inspect {pt.date}
        </div>
      )}
    </div>
  );
}

export default function EquityCurveChart({
  data = [],
  startingBalance = 10000,
  currency = 'USD',
  height = 290,
  onInspectDay = null,
}) {
  const [mode, setMode] = useState('equity'); // 'equity' | 'cumulative' | 'daily'

  const chartData = useMemo(() => (Array.isArray(data) ? data : []), [data]);
  const last = chartData[chartData.length - 1];
  const isPositive = (last?.cumulative_pnl ?? 0) >= 0;
  const strokeColor = isPositive ? '#36B37E' : '#E05B62';

  const handleChartClick = (state) => {
    if (!onInspectDay || !state?.activePayload?.length) return;
    const pt = state.activePayload[0].payload;
    if (pt && !pt.is_baseline && pt.date) {
      onInspectDay(pt.date);
    }
  };

  const hasData = chartData.length > 1;

  return (
    <div className="w-full">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div>
          <div className="flex items-baseline gap-3">
            <h2 className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted">
              Equity Curve
            </h2>
            {hasData && (
              <span className="text-[11px] font-mono text-muted tabular">
                Start {formatCurrency(startingBalance, currency)} →{' '}
                <span className="text-ink font-medium">{formatCurrency(last.equity, currency)}</span>
              </span>
            )}
          </div>
        </div>

        <div className="inline-flex border border-line bg-surface rounded-xs p-0.5 text-[10.5px] font-mono">
          {[
            { key: 'equity', label: 'Equity' },
            { key: 'cumulative', label: 'Cum. P&L' },
            { key: 'daily', label: 'Daily' },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setMode(tab.key)}
              className={`px-2 py-0.5 rounded-xs transition-colors ${
                mode === tab.key ? 'bg-elevated text-ink' : 'text-muted hover:text-ink'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {!hasData ? (
        <div
          style={{ height }}
          className="border border-dashed border-line/80 bg-surface/30 flex items-center justify-center text-[12px] text-muted rounded-xs"
        >
          No closed trades in this reporting period yet.
        </div>
      ) : mode === 'daily' ? (
        <div style={{ height }}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={chartData.filter((d) => !d.is_baseline)}
              margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
              onClick={handleChartClick}
            >
              <CartesianGrid stroke="#1D2229" strokeDasharray="2 3" vertical={false} />
              <XAxis
                dataKey="date"
                stroke="#272D35"
                tick={{ fill: '#89919C', fontSize: 10.5, fontFamily: 'IBM Plex Mono' }}
                tickFormatter={(v) => String(v).slice(5)}
                minTickGap={24}
              />
              <YAxis
                stroke="#272D35"
                tick={{ fill: '#89919C', fontSize: 10.5, fontFamily: 'IBM Plex Mono' }}
                tickFormatter={(v) => `${v >= 0 ? '' : '-'}$${Math.abs(v).toLocaleString()}`}
                width={66}
              />
              <ReferenceLine y={0} stroke="#363E48" />
              <Tooltip
                content={<CustomTooltip currency={currency} mode={mode} onInspectDay={onInspectDay} />}
              />
              <Line
                type="monotone"
                dataKey="daily_pnl"
                stroke="#D6AD72"
                strokeWidth={1.6}
                dot={{ r: 2.5, fill: '#D6AD72', strokeWidth: 0 }}
                activeDot={{ r: 4, fill: '#F1F3F5', stroke: '#D6AD72', strokeWidth: 1.5 }}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div style={{ height }}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={chartData}
              margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
              onClick={handleChartClick}
            >
              <defs>
                <linearGradient id="ejEquityFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={strokeColor} stopOpacity={0.14} />
                  <stop offset="100%" stopColor={strokeColor} stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="#1D2229" strokeDasharray="2 3" vertical={false} />
              <XAxis
                dataKey="date"
                stroke="#272D35"
                tick={{ fill: '#89919C', fontSize: 10.5, fontFamily: 'IBM Plex Mono' }}
                tickFormatter={(v) => (v === 'Start' ? 'Start' : String(v).slice(5))}
                minTickGap={24}
              />
              <YAxis
                stroke="#272D35"
                domain={['auto', 'auto']}
                tick={{ fill: '#89919C', fontSize: 10.5, fontFamily: 'IBM Plex Mono' }}
                tickFormatter={(v) => {
                  const sign = v < 0 ? '-' : '';
                  return `${sign}$${Math.abs(Math.round(v)).toLocaleString()}`;
                }}
                width={68}
              />
              <ReferenceLine
                y={mode === 'equity' ? startingBalance : 0}
                stroke="#363E48"
                strokeDasharray="3 3"
              />
              <Tooltip
                content={<CustomTooltip currency={currency} mode={mode} onInspectDay={onInspectDay} />}
              />
              <Area
                type="monotone"
                dataKey={mode === 'equity' ? 'equity' : 'cumulative_pnl'}
                stroke={strokeColor}
                strokeWidth={1.75}
                fill="url(#ejEquityFill)"
                dot={false}
                activeDot={{ r: 4, fill: '#0B0D10', stroke: strokeColor, strokeWidth: 2 }}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
