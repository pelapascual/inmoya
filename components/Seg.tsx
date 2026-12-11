'use client';

export function Seg<T extends string>({
  options,
  value,
  onChange,
  dark,
  label,
}: {
  options: [T, string][];
  value: T;
  onChange: (v: T) => void;
  dark?: boolean;
  label?: string;
}) {
  const i = Math.max(0, options.findIndex(([v]) => v === value));
  return (
    <div className={'seg' + (dark ? ' on-dark' : '')} role="group" aria-label={label}>
      <span className="pill" style={{ width: `calc((100% - 8px) / ${options.length})`, transform: `translateX(${i * 100}%)` }} />
      {options.map(([v, l]) => (
        <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)} data-track="seg" data-label={`${label ?? ''}:${l}`}>
          {l}
        </button>
      ))}
    </div>
  );
}
