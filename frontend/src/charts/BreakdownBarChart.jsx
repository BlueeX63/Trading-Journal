import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
  ReferenceLine,
} from 'recharts';
import { formatCurrency, formatR } from '../utils/format.js';

function BarTooltip({ active, payload, currency, metric }) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  return (
    <div className="bg-elevated border border-line px-3 py-2 text-[11.5px] rounded-xs min-w-[160px]">
      <div className="font-medium text-ink border-b border-line pb-1 mb-1.5">{row.label || row.key}</div>
      <div className="space-y-0.5 font-fin">
        <div className="flex justify-between gap-4">
          <span className="font-sans text-muted text-[11px]">Net P&L</span>
          <span className={row.net_pnl >= 0 ? 'text-profit' : 'text-loss'}>
            {formatCurrency(row.net_pnl, currency, true)}
          </span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="font-sans text-muted text-[11px]">Avg R</span>
          <span className={(row.avg_r ?? 0) >= 0 ? 'text-profit' : 'text-loss'}>
            {formatR(row.avg_r)}
          </span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="font-sans text-muted text-[11px]">Win Rate</span>
          <span className="text-ink">{row.win_rate !== null && row.win_rate !== undefined ? `${row.win_rate}%` : '—'}</span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="font-sans text-muted text-[11px]">Trades</span>
          <span className="text-muted">{row.trades ?? row.count ?? 0}</span>
        </div>
      </div>
      {metric === 'count' && null}
    </div>
  );
}

export default function BreakdownBarChart({
  data = [],
  metric = 'net_pnl',
  currency = 'USD',
  height = 220,
}) {
  if (!data.length) {
    return (
      <div
        style={{ height }}
        className="flex items-center justify-center text-[11.5px] text-muted border border-dashed border-line/60 rounded-xs"
      >
        Insufficient data
      </div>
    );
  }

  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid stroke="#1D2229" strokeDasharray="2 3" vertical={false} />
          <XAxis
            dataKey="label"
            stroke="#272D35"
            tick={{ fill: '#89919C', fontSize: 10.5, fontFamily: 'Inter' }}
            interval={0}
            tickFormatter={(v) => (String(v).length > 11 ? `${String(v).slice(0, 10)}…` : v)}
          />
          <YAxis
            stroke="#272D35"
            tick={{ fill: '#89919C', fontSize: 10.5, fontFamily: 'IBM Plex Mono' }}
            width={58}
            tickFormatter={(v) => {
              if (metric === 'avg_r') return `${v}R`;
              if (metric === 'win_rate') return `${v}%`;
              return `${v < 0 ? '-' : ''}$${Math.abs(Math.round(v))}`;
            }}
          />
          <ReferenceLine y={0} stroke="#363E48" />
          <Tooltip content={<BarTooltip currency={currency} metric={metric} />} cursor={{ fill: '#1A2027' }} />
          <Bar dataKey={metric} radius={[2, 2, 0, 0]} maxBarSize={36} isAnimationActive={false}>
            {data.map((entry, idx) => {
              const val = Number(entry[metric] ?? 0);
              const color = metric === 'win_rate'
                ? '#D6AD72'
                : val >= 0
                  ? '#36B37E'
                  : '#E05B62';
              return <Cell key={`cell-${idx}`} fill={color} fillOpacity={0.85} />;
            })}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
