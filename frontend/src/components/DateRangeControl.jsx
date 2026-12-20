import { DATE_RANGES } from '../utils/format.js';

export default function DateRangeControl({ range, onChange, className = '' }) {
  return (
    <div
      className={`inline-flex items-center border border-line bg-surface rounded-xs p-0.5 ${className}`}
      role="group"
      aria-label="Reporting period"
    >
      {DATE_RANGES.map((opt) => {
        const active = range === opt.key;
        return (
          <button
            key={opt.key}
            type="button"
            onClick={() => onChange(opt.key)}
            className={`px-2.5 py-1 text-[11px] font-mono tracking-wide rounded-xs transition-colors ${
              active
                ? 'bg-elevated text-gold font-medium'
                : 'text-muted hover:text-ink'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
