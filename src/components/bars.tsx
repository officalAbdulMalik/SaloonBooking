/** Columns over time, one series. Every column carries its number, so nothing depends on hovering. */
export const Columns = ({ items, height = 200, label }: { items: { key: string; label: string; value: number; text: string; title?: string }[]; height?: number; label: string }) => {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={label}>
      <ol className="flex items-start gap-1.5" style={{ minWidth: items.length * 38 }}>
        {items.map((i) => (
          <li key={i.key} title={i.title ?? `${i.label}: ${i.text}`} className="flex min-w-0 flex-1 flex-col items-center gap-1.5 text-center">
            <div className="flex w-full flex-col items-center justify-end gap-1" style={{ height }}>
              <span className="text-xs font-semibold tabular-nums">{i.text}</span>
              <span className="w-full max-w-11 rounded-t bg-open" style={{ height: `${(i.value / max) * (height - 26)}px` }} />
            </div>
            <span className="w-full border-t border-edge pt-1.5 text-xs text-muted">{i.label}</span>
          </li>
        ))}
      </ol>
    </div>
  );
};

export const Rows = ({ items }: { items: { key: string; label: string; value: number; text: string }[] }) => {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <ul className="flex flex-col gap-3">
      {items.map((i) => (
        <li key={i.key} className="grid grid-cols-[minmax(90px,140px)_1fr_auto] items-center gap-3 text-[15px]">
          <span>{i.label}</span>
          <span className="block h-5"><span className="block h-full rounded-r bg-open" style={{ width: `${(i.value / max) * 100}%` }} /></span>
          <strong className="min-w-14 text-right font-semibold tabular-nums">{i.text}</strong>
        </li>
      ))}
    </ul>
  );
};
