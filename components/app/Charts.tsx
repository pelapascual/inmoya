const fmt = (n: number) => Math.round(n).toLocaleString('es-AR');

export function Kpi({ k, n, d, neg, children }: { k: string; n: React.ReactNode; d?: string; neg?: boolean; children?: React.ReactNode }) {
  return (
    <div className="kpi">
      <span className="k">{k}</span>
      <div className="n">{typeof n === 'number' ? fmt(n) : n}</div>
      {d && <span className={'d' + (neg ? ' neg' : '')}>{d}</span>}
      {children}
    </div>
  );
}

export function delta(now: number, prev: number, label = 'vs período anterior') {
  if (!prev) return now ? 'Primeros datos' : undefined;
  const p = Math.round(((now - prev) / prev) * 100);
  return `${p >= 0 ? '+' : ''}${p}% ${label}`;
}

export function HBars({ rows, unit = '', empty = 'Todavía no hay datos.' }: { rows: { label: string; n: number }[]; unit?: string; empty?: string }) {
  if (!rows.length || rows.every((r) => !r.n)) return <p className="small muted" style={{ margin: 0 }}>{empty}</p>;
  const mx = Math.max(...rows.map((r) => r.n)) || 1;
  return (
    <div>
      {rows.map((r) => (
        <div className="hbar" key={r.label}>
          <span title={r.label} style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.label}</span>
          <div className="bar"><i style={{ width: `${(r.n / mx) * 100}%` }} /></div>
          <b>{fmt(r.n)}{unit}</b>
        </div>
      ))}
    </div>
  );
}

export function Cols({ rows }: { rows: { label: string; n: number }[] }) {
  const mx = Math.max(1, ...rows.map((r) => r.n));
  const every = Math.ceil(rows.length / 10);
  return (
    <div className="chart" role="img" aria-label={`Gráfico de ${rows.length} días`}>
      {rows.map((r, i) => (
        <div key={i} title={`${r.label}: ${r.n}`}>
          <b>{r.n}</b>
          <i style={{ height: `${(r.n / mx) * 100}%` }} />
          <span>{i % every === 0 || i === rows.length - 1 ? r.label : ' '}</span>
        </div>
      ))}
    </div>
  );
}

const DAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const SLOTS = ['0-3', '3-6', '6-9', '9-12', '12-15', '15-18', '18-21', '21-24'];
export function Heat({ m }: { m: number[][] }) {
  const mx = Math.max(1, ...m.flat());
  return (
    <div className="heat" role="img" aria-label="Visitas por día y hora">
      <span />
      {SLOTS.map((s) => <span key={s}>{s}</span>)}
      {m.map((row, i) => [
        <span key={'d' + i}>{DAYS[i]}</span>,
        ...row.map((v, j) => <i key={i + '-' + j} title={`${DAYS[i]} ${SLOTS[j]} h: ${v}`} style={{ opacity: 0.08 + (v / mx) * 0.92 }} />),
      ])}
    </div>
  );
}

export function Funnel({ rows }: { rows: [string, number][] }) {
  const top = rows[0]?.[1] || 1;
  return (
    <div className="fun">
      {rows.map(([k, v]) => (
        <div key={k} style={{ width: `${Math.max((v / top) * 100, 34)}%` }}><span>{k}</span><b>{fmt(v)}</b></div>
      ))}
    </div>
  );
}

export const mins = (ms: number) => (ms >= 60000 ? (ms / 60000).toFixed(1).replace('.', ',') + ' min' : Math.round(ms / 1000) + ' s');
