import 'server-only';
import { db, getSetting, setSetting } from './db';
import { findBCRAIds, isMonthly, parseBCRA, parseSeriesAR, suggest, type Point } from '@/lib/indices';

// Índices oficiales para los aumentos de inmoya Gestión. Se bajan solos una vez por día (tarea diaria) y el super admin
// también los puede actualizar o cargar a mano (Casa Propia no tiene una API pública, se carga a mano).

const IPC_SERIES = '148.3_INIVELNAL_DICI_M_26'; // IPC nacional, nivel general, base dic 2016 (INDEC).
const IPC_URL = `https://apis.datos.gob.ar/series/api/series/?ids=${IPC_SERIES}&start_date=2019-01-01&limit=1000&format=json`;
const BCRA = 'https://api.bcra.gob.ar/estadisticas/v4.0/monetarias';
const BCRA_FALLBACK = { icl: 40, cer: 30 }; // ids históricos por si la lista no responde.

export type IndexStatus = { at: number; ok: Record<string, number>; err: Record<string, string> };

async function getJSON(url: string) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 20000);
  try {
    const r = await fetch(url, { signal: ctrl.signal, headers: { accept: 'application/json', 'user-agent': 'inmoya-gestion/1.0' } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } finally {
    clearTimeout(t);
  }
}

export function saveIndex(kind: string, pts: Point[], source = 'auto') {
  const ins = db().prepare('INSERT INTO g_index (kind, date, value, source) VALUES (?,?,?,?) ON CONFLICT(kind, date) DO UPDATE SET value = excluded.value, source = excluded.source');
  let n = 0;
  for (const p of pts) n += Number(ins.run(kind, p.date, p.value, source).changes);
  return n;
}

const lastDate = (kind: string) => (db().prepare('SELECT MAX(date) d FROM g_index WHERE kind = ?').get(kind) as { d: string | null }).d;

/** Baja IPC, ICL y CER. Devuelve cuántos valores guardó de cada uno y los errores. */
export async function updateIndices(): Promise<IndexStatus> {
  const st: IndexStatus = { at: Date.now(), ok: {}, err: {} };
  try {
    st.ok.ipc = saveIndex('ipc', parseSeriesAR(await getJSON(IPC_URL)));
  } catch (e) {
    st.err.ipc = String((e as Error).message || e);
  }
  let ids = { ...BCRA_FALLBACK, ...getSetting<Partial<typeof BCRA_FALLBACK>>('bcra_ids', {}) };
  try {
    const found = findBCRAIds(await getJSON(`${BCRA}?limit=3000`));
    if (found.icl || found.cer) {
      ids = { ...ids, ...found };
      setSetting('bcra_ids', ids);
    }
  } catch {
    // Sin la lista seguimos con los ids guardados.
  }
  for (const k of ['icl', 'cer'] as const) {
    try {
      const since = lastDate(k);
      const desde = since ? new Date(Date.parse(since) - 10 * 864e5).toISOString().slice(0, 10) : '2020-01-01';
      const hasta = new Date().toISOString().slice(0, 10);
      st.ok[k] = saveIndex(k, parseBCRA(await getJSON(`${BCRA}/${ids[k]}?desde=${desde}&hasta=${hasta}&limit=3000`)));
    } catch (e) {
      st.err[k] = String((e as Error).message || e);
    }
  }
  setSetting('indices_status', st);
  return st;
}

export const indexStatus = () => getSetting<IndexStatus | null>('indices_status', null);

export function indexPoints(kind: string, since = '2018-01-01') {
  return db().prepare('SELECT date, value FROM g_index WHERE kind = ? AND date >= ? ORDER BY date').all(kind, since) as unknown as Point[];
}

/** Sugerencia de aumento para un contrato entre su último ajuste (o el inicio) y la fecha del próximo. */
export function suggestFor(c: { index_kind: string; start: string; last_adjust: string | null }, to: string) {
  if (!['ipc', 'icl', 'cer', 'casa_propia'].includes(c.index_kind)) return null;
  const from = c.last_adjust || c.start;
  const since = new Date(Date.parse(from) - (isMonthly(c.index_kind) ? 70 : 15) * 864e5).toISOString().slice(0, 10);
  return suggest(c.index_kind, indexPoints(c.index_kind, since), from, to);
}

export function indexSummary() {
  return db().prepare('SELECT kind, COUNT(*) n, MAX(date) last, (SELECT value FROM g_index i2 WHERE i2.kind = i.kind ORDER BY date DESC LIMIT 1) value FROM g_index i GROUP BY kind').all() as { kind: string; n: number; last: string; value: number }[];
}
