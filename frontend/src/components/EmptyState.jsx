export default function EmptyState({ title, description, action = null, compact = false }) {
  return (
    <div
      className={`border border-dashed border-line bg-surface/40 rounded-xs flex flex-col items-center justify-center text-center ${
        compact ? 'py-8 px-4' : 'py-14 px-6'
      }`}
    >
      <div className="text-[13px] font-medium text-ink">{title}</div>
      {description && (
        <p className="text-[12px] text-muted mt-1 max-w-md">{description}</p>
      )}
      {action && <div className="mt-4 flex items-center gap-2">{action}</div>}
    </div>
  );
}
