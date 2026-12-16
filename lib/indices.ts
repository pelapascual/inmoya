// Índices para actualizar alquileres: cómo se leen las fuentes oficiales y cómo se calcula el aumento.
// Sin dependencias del servidor, así se puede probar suelto.

export const AUTO_INDICES = ['ipc', 'icl', 'cer', 'casa_propia'] as const;
export type IndexKind = (typeof AUTO_INDICES)[number];
/** ICL y CER son diarios (BCRA); IPC (INDEC) y Casa Propia son mensuales. */
export const isMonthly = (k: string) => k === 'ipc' || k === 'casa_propia';
export const INDEX_SOURCE: Record<IndexKind, string> = { ipc: 'INDEC (vía datos.gob.ar)', icl: 'BCRA', cer: 'BCRA', casa_propia: 'Se carga a mano' };

export type Point = { date: string; value: number };

/** API de series de tiempo de datos.gob.ar: { data: [["2024-01-01", 1234.5], ...] } */
export function parseSeriesAR(json: unknown): Point[] {
  const data = (json as { data?: unknown })?.data;
  if (!Array.isArray(data)) return [];
  return data
    .filter((r): r is [string, number] => Array.isArray(r) && typeof r[0] === 'string' && typeof r[1] === 'number' && r[1] > 0)
    .map(([d, v]) => ({ date: d.slice(0, 7) + '-01', value: v }));
}

/** API del BCRA v4: { results: [{ idVariable, detalle: [{ fecha, valor }] }] } (v3 traía los puntos directo en results). */
export function parseBCRA(json: unknown): Point[] {
  const res = (json as { results?: unknown })?.results;
  if (!Array.isArray(res)) return [];
  const rows: unknown[] = res.flatMap((r) => (Array.isArray((r as { detalle?: unknown }).detalle) ? (r as { detalle: unknown[] }).detalle : [r]));
  return rows
    .map((r) => r as { fecha?: unknown; valor?: unknown })
    .filter((r) => typeof r.fecha === 'string' && /^\d{4}-\d{2}-\d{2}/.test(r.fecha) && typeof r.valor === 'number' && r.valor > 0)
    .map((r) => ({ date: (r.fecha as string).slice(0, 10), value: r.valor as number }));
}

/** Busca en la lista de variables del BCRA el id del ICL y del CER. */
export function findBCRAIds(json: unknown): { icl?: number; cer?: number } {
  const res = (json as { results?: unknown })?.results;
  if (!Array.isArray(res)) return {};
  const out: { icl?: number; cer?: number } = {};
  for (const r of res as { idVariable?: number; descripcion?: string }[]) {
    const d = (r.descripcion ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    if (!r.idVariable) continue;
    if (!out.icl && /contratos de locacion|\bicl\b/.test(d)) out.icl = r.idVariable;
    if (!out.cer && /coeficiente de estabilizacion de referencia|^cer\b|\(cer\)/.test(d) && !/tasa|variacion/.test(d)) out.cer = r.idVariable;
  }
  return out;
}

const monthBefore = (date: string) => {
  const [y, m] = date.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 2, 1));
  return t.toISOString().slice(0, 10);
};

/** El último valor publicado en o antes de una fecha. */
function at(points: Point[], date: string) {
  let best: Point | undefined;
  for (const p of points) if (p.date <= date && (!best || p.date > best.date)) best = p;
  return best;
}

export type Suggestion = { pct: number; from: Point; to: Point; partial: boolean; wantTo: string };

/**
 * Cuánto aumenta entre dos fechas.
 * - ICL y CER (diarios): valor del día del ajuste dividido el del día del ajuste anterior (o del inicio).
 * - IPC y Casa Propia (mensuales): se usa el mes anterior a cada fecha, que es el último publicado al momento del ajuste.
 * Si el valor final todavía no se publicó, se usa el último disponible y se avisa (partial).
 */
export function suggest(kind: string, points: Point[], fromDate: string, toDate: string): Suggestion | null {
  if (!points.length) return null;
  const monthly = isMonthly(kind);
  const wantFrom = monthly ? monthBefore(fromDate) : fromDate;
  const wantTo = monthly ? monthBefore(toDate) : toDate;
  const from = at(points, wantFrom);
  const to = at(points, wantTo);
  if (!from || !to || to.date <= from.date) return null;
  // Si el inicio cae muy lejos del dato encontrado (más de 40 días), mejor no sugerir nada.
  if ((Date.parse(wantFrom) - Date.parse(from.date)) / 864e5 > 40) return null;
  const pct = Math.round((to.value / from.value - 1) * 10000) / 100;
  return { pct, from, to, partial: to.date < wantTo && (Date.parse(wantTo) - Date.parse(to.date)) / 864e5 > (monthly ? 0 : 3), wantTo };
}
