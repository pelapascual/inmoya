// Calculadora de actualización de alquileres: con los índices oficiales que ya baja inmoya Gestión (IPC, ICL, CER, Casa Propia).
import { db } from './db';
import { indexPoints } from './indices';
import { isMonthly, suggest } from '@/lib/indices';
import { addMonths, today } from '@/lib/gestion';

export const CALC_INDICES = [
  { id: 'ipc', label: 'IPC (inflación, INDEC)' },
  { id: 'icl', label: 'ICL (BCRA, ex ley de alquileres)' },
  { id: 'cer', label: 'CER (BCRA)' },
  { id: 'casa_propia', label: 'Casa Propia' },
] as const;
export const CALC_EVERY = [1, 2, 3, 4, 6, 12] as const;

export type CalcInput = { amount: number; from: string; kind: string; every: number };
export type CalcResult = {
  kind: string; now: number; pctNow: number; partial: boolean; asOf: string;
  current?: { amount: number; since: string; pct: number }; next?: string;
  steps: { date: string; amount: number; pct: number }[];
};

/** Lee y valida los parámetros (?monto=&desde=AAAA-MM&indice=&cada=). */
export function parseCalc(sp: Record<string, string | undefined>): CalcInput | null {
  const amount = Math.round(Number(String(sp.monto ?? '').replace(/\./g, '').replace(',', '.').replace(/[^\d.]/g, '')));
  const from = /^\d{4}-\d{2}$/.test(sp.desde ?? '') ? sp.desde! : '';
  const kind = CALC_INDICES.some((k) => k.id === sp.indice) ? sp.indice! : 'ipc';
  const every = (CALC_EVERY as readonly number[]).includes(Number(sp.cada)) ? Number(sp.cada) : 0;
  if (!amount || amount <= 0 || !from || from > today().slice(0, 7)) return null;
  return { amount, from, kind, every };
}

/** Actualiza el monto de un mes hasta hoy, y si se pasa cada cuánto aumenta, arma la escalera de aumentos. */
export function calc(i: CalcInput): CalcResult | null {
  const start = i.from + '-01';
  const pts = indexPoints(i.kind, new Date(Date.parse(start) - (isMonthly(i.kind) ? 70 : 15) * 864e5).toISOString().slice(0, 10));
  const d = today();
  const s = suggest(i.kind, pts, start, d);
  if (!s) return null;
  const res: CalcResult = { kind: i.kind, now: Math.round(i.amount * (1 + s.pct / 100)), pctNow: s.pct, partial: s.partial, asOf: s.to.date, steps: [] };
  if (i.every) {
    let k = 1;
    for (let at = addMonths(start, i.every); at <= d; at = addMonths(start, i.every * ++k)) {
      const x = suggest(i.kind, pts, start, at);
      if (!x) break;
      res.steps.push({ date: at, amount: Math.round(i.amount * (1 + x.pct / 100)), pct: x.pct });
    }
    const last = res.steps[res.steps.length - 1];
    res.current = last ? { amount: last.amount, since: last.date, pct: last.pct } : { amount: i.amount, since: start, pct: 0 };
    res.next = addMonths(start, i.every * (res.steps.length + 1));
  }
  return res;
}

/** Para mostrar todos los índices juntos. */
export const calcAll = (i: CalcInput) => CALC_INDICES.map((k) => ({ ...k, r: calc({ ...i, kind: k.id }) }));

export const hasIndexData = () => !!(db().prepare('SELECT 1 FROM g_index LIMIT 1').get());
