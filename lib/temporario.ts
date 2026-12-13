// Alquiler temporario: precio por noche, limpieza, mínimo de noches, huéspedes y calendario sincronizado (iCal de Airbnb, Booking, etc.).
// Todo vive en attrs con prefijo t_ para no tocar las columnas de la propiedad.
import type { Op, Prop } from './types';

export const OP_TXT: Record<Op, { en: string; per: string; kicker: string; short: string }> = {
  venta: { en: 'en venta', per: '', kicker: 'En venta', short: 'Venta' },
  alquiler: { en: 'en alquiler', per: '/mes', kicker: 'En alquiler', short: 'Alquiler' },
  temporario: { en: 'en alquiler temporario', per: '/noche', kicker: 'Temporario', short: 'Temporario' },
};
export const isOp = (v: unknown): v is Op => v === 'venta' || v === 'alquiler' || v === 'temporario';
export const opFrom = (v: unknown): Op => (isOp(v) ? v : 'venta');

export interface TempInfo {
  limpieza: number;
  minNoches: number;
  huespedes: number;
  ical: string;
  /** Rangos ocupados [desde, hasta) en 'AAAA-MM-DD' (hasta = día de salida, queda libre). */
  busy: [string, string][];
  sync: number;
  link: string;
}

export function parseBusy(s: unknown): [string, string][] {
  if (typeof s !== 'string' || !s) return [];
  return s.split(',').map((r) => r.split('/') as [string, string]).filter(([a, b]) => /^\d{4}-\d\d-\d\d$/.test(a) && /^\d{4}-\d\d-\d\d$/.test(b) && a < b);
}
export const busyToStr = (b: [string, string][]) => mergeBusy(b).map(([a, z]) => `${a}/${z}`).join(',');

export function mergeBusy(b: [string, string][]): [string, string][] {
  const xs = [...b].sort((x, y) => (x[0] < y[0] ? -1 : 1));
  const out: [string, string][] = [];
  for (const r of xs) {
    const last = out[out.length - 1];
    if (last && r[0] <= last[1]) { if (r[1] > last[1]) last[1] = r[1]; }
    else out.push([r[0], r[1]]);
  }
  return out;
}

export function tempInfo(p: Pick<Prop, 'attrs'>): TempInfo {
  const a = p.attrs ?? {};
  return {
    limpieza: Number(a.t_limp) || 0,
    minNoches: Math.max(1, Number(a.t_min) || 1),
    huespedes: Number(a.t_hues) || 0,
    ical: typeof a.t_ical === 'string' ? a.t_ical : '',
    busy: [...parseBusy(a.t_busy), ...parseBusy(a.t_manual)],
    sync: Number(a.t_sync) || 0,
    link: typeof a.t_link === 'string' ? a.t_link : '',
  };
}

export const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export function addDays(s: string, n: number) {
  const [y, m, d] = s.split('-').map(Number);
  return ymd(new Date(y, m - 1, d + n));
}
export const nightsBetween = (a: string, b: string) => Math.round((Date.parse(b + 'T12:00:00') - Date.parse(a + 'T12:00:00')) / 864e5);

/** ¿Está libre de `llegada` por `noches` noches? */
export function isFree(busy: [string, string][], llegada: string, noches: number) {
  const salida = addDays(llegada, noches);
  return !busy.some(([a, z]) => a < salida && llegada < z);
}
export const isBusyDay = (busy: [string, string][], day: string) => busy.some(([a, z]) => a <= day && day < z);

export function tempTotal(p: Prop, noches: number) {
  const t = tempInfo(p);
  return { noches: p.price * noches, limpieza: t.limpieza, total: p.price * noches + t.limpieza };
}

/** Links de Airbnb, Booking y otros portales de temporarios. */
export const TEMP_HOSTS = /(^|\.)(airbnb\.[a-z.]+|booking\.com|vrbo\.com|alquilerargentina\.com|despegar\.com|expedia\.[a-z.]+|tripadvisor\.[a-z.]+|alojargentina\.com\.ar)$/i;
