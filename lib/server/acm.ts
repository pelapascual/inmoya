import 'server-only';
import { db } from './db';
import { PUBLIC_OFFSET, type ListingRow } from './listings';
import { meters } from '@/lib/geo-map';

// Asistente de tasación: análisis comparativo de mercado (ACM) de un aviso contra avisos parecidos de inmoya.
// Usa precios de publicación (no de cierre): activos, pausados, vendidos y borrados del último año.

export type Comp = {
  id: number; biz: string; tipo: string; op: string; status: string; price: number; m2: number; m2t: number; cochera: number;
  barrio: string | null; zona: string; lat: number | null; lon: number | null; created: number; until: number | null; dist: number | null; archived: boolean;
};
export type Acm = Awaited<ReturnType<typeof buildAcm>>;

const YEAR = 365 * 864e5;
const median = (xs: number[]) => { if (!xs.length) return 0; const a = [...xs].sort((x, y) => x - y); const m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };
const quant = (xs: number[], q: number) => { if (!xs.length) return 0; const a = [...xs].sort((x, y) => x - y); const i = (a.length - 1) * q; const lo = Math.floor(i); return a[lo] + (a[Math.ceil(i)] - a[lo]) * (i - lo); };

function pool(l: ListingRow, since: number): Comp[] {
  const live = db().prepare(
    `SELECT l.id, b.name biz, l.tipo, l.op, l.status, l.price, l.m2, l.m2t, l.cochera, l.barrio, l.zona, l.lat, l.lon, COALESCE(l.published_at, l.created_at) created,
       CASE WHEN l.status IN ('activa','reservada') THEN NULL ELSE l.updated_at END until
     FROM listings l JOIN businesses b ON b.id = l.business_id
     WHERE l.id != ? AND l.op = ? AND l.tipo = ? AND l.currency = ? AND l.price > 0 AND l.status NOT IN ('borrador','revision') AND MAX(l.updated_at, COALESCE(l.published_at, l.created_at)) >= ?`,
  ).all(l.id, l.op, l.tipo, l.currency, since) as Omit<Comp, 'dist' | 'archived'>[];
  const gone = db().prepare(
    `SELECT a.id, COALESCE(b.name, 'Aviso dado de baja') biz, a.tipo, a.op, 'borrada' status, a.price, a.m2, a.m2t, a.cochera, a.barrio, a.zona, a.lat, a.lon,
       COALESCE(a.published_at, a.created_at) created, a.deleted_at until
     FROM listing_archive a LEFT JOIN businesses b ON b.id = a.business_id
     WHERE a.op = ? AND a.tipo = ? AND a.currency = ? AND a.price > 0 AND a.deleted_at >= ?`,
  ).all(l.op, l.tipo, l.currency, since) as Omit<Comp, 'dist' | 'archived'>[];
  return [...live.map((c) => ({ ...c, archived: false })), ...gone.map((c) => ({ ...c, archived: true }))].map((c) => ({
    ...c, dist: l.lat && l.lon && c.lat && c.lon ? Math.round(meters({ lat: l.lat, lon: l.lon }, { lat: c.lat, lon: c.lon })) : null,
  }));
}

export function buildAcm(l: ListingRow) {
  const t = Date.now();
  const since = t - YEAR;
  const all = pool(l, since);
  const geo = !!(l.lat && l.lon);
  const RADIO = 1500;
  const inArea = (c: Comp, scope: 'radio' | 'zona') => (scope === 'radio' ? c.dist != null && c.dist <= RADIO : c.zona === l.zona);
  const fit = (c: Comp, strict: boolean) =>
    (!l.m2 || !c.m2 || Math.abs(c.m2 - l.m2) <= l.m2 * (strict ? 0.1 : 0.25)) &&
    (!l.m2t || !c.m2t || Math.abs(c.m2t - l.m2t) <= l.m2t * (strict ? 0.2 : 0.35)) &&
    Math.abs(c.price - l.price) <= l.price * 0.4 &&
    (!strict || !l.cochera || c.cochera > 0);

  // Primero lo más parecido (radio y medidas justas); si hay pocos, se amplía a la zona y a medidas más flexibles.
  const tries: { scope: 'radio' | 'zona'; strict: boolean }[] = [
    ...(geo ? [{ scope: 'radio' as const, strict: true }] : []), { scope: 'zona', strict: true },
    ...(geo ? [{ scope: 'radio' as const, strict: false }] : []), { scope: 'zona', strict: false },
  ];
  let used = tries[tries.length - 1];
  let comps: Comp[] = [];
  for (const tr of tries) {
    comps = all.filter((c) => inArea(c, tr.scope) && fit(c, tr.strict));
    used = tr;
    if (comps.length >= 8) break;
  }
  const found = all.filter((c) => inArea(c, used.scope)).length;

  // Saca atípicos (fuera de 1,5 veces el rango intercuartil) si hay suficientes.
  let outliers = 0;
  if (comps.length >= 8) {
    const ps = comps.map((c) => c.price);
    const q1 = quant(ps, 0.25), q3 = quant(ps, 0.75), iqr = q3 - q1;
    const keep = comps.filter((c) => c.price >= q1 - 1.5 * iqr && c.price <= q3 + 1.5 * iqr);
    outliers = comps.length - keep.length;
    comps = keep;
  }
  const prices = comps.map((c) => c.price);
  const n = prices.length;
  const avg = n ? prices.reduce((a, b) => a + b, 0) / n : 0;
  const sd = n > 1 ? Math.sqrt(prices.reduce((a, b) => a + (b - avg) ** 2, 0) / (n - 1)) : 0;
  const perM2s = comps.filter((c) => c.m2 > 0).map((c) => c.price / c.m2);
  const stats = {
    n, avg, median: median(prices), min: n ? Math.min(...prices) : 0, max: n ? Math.max(...prices) : 0,
    p25: quant(prices, 0.25), p75: quant(prices, 0.75), perM2: perM2s.length ? perM2s.reduce((a, b) => a + b, 0) / perM2s.length : 0,
    cv: avg ? sd / avg : 0,
    percentile: n ? (prices.filter((p) => p < l.price).length / n) * 100 : 0,
    vsAvg: avg ? (l.price - avg) / avg : 0,
  };
  const confidence: 'alta' | 'media' | 'baja' = n >= 20 && used.strict ? 'alta' : n >= 8 ? 'media' : 'baja';

  // Mapa de calor: celdas de ~300 m con la mediana de lo publicado (sin acotar por precio ni medidas).
  const cellM = 300;
  const heat: { dx: number; dy: number; med: number; n: number }[] = [];
  if (geo) {
    const near = all.filter((c) => c.dist != null && c.dist <= RADIO && c.lat && c.lon);
    const kLat = 111320, kLon = 111320 * Math.cos((l.lat! * Math.PI) / 180);
    const cells = new Map<string, number[]>();
    for (const c of near) {
      const dx = Math.floor(((c.lon! - l.lon!) * kLon) / cellM), dy = Math.floor(((l.lat! - c.lat!) * kLat) / cellM);
      const k = dx + ',' + dy;
      cells.set(k, [...(cells.get(k) ?? []), c.price]);
    }
    for (const [k, v] of cells) if (v.length >= 2) { const [dx, dy] = k.split(',').map(Number); heat.push({ dx, dy, med: median(v), n: v.length }); }
  }
  // Por zona: mediana de lo mismo (tipo y operación) en cada zona, para comparar.
  const byZone = new Map<string, number[]>();
  for (const c of all) byZone.set(c.zona, [...(byZone.get(c.zona) ?? []), c.price]);
  const zones = [...byZone.entries()].filter(([, v]) => v.length >= 2).map(([zona, v]) => ({ zona, med: median(v), n: v.length })).sort((a, b) => b.med - a.med);

  // Visitas y contactos del último mes.
  const pid = PUBLIC_OFFSET + l.id;
  const mes = t - 30 * 864e5;
  const ev = db().prepare(
    `SELECT SUM(type='ficha_view') views, SUM(type='click' AND name='whatsapp') wa, SUM(type='click' AND name='llamar') tel,
       SUM(type='lead') leads, SUM(type='click' AND name='agendar_visita') visita, SUM(type='fav') favs
     FROM events WHERE prop_id = ? AND ts >= ?`,
  ).get(pid, mes) as Record<string, number | null>;
  const daily = db().prepare(
    `SELECT CAST((ts - ?) / 86400000 AS INTEGER) d, SUM(type='ficha_view') v, SUM(type='lead' OR (type='click' AND name IN ('whatsapp','llamar','agendar_visita'))) c
     FROM events WHERE prop_id = ? AND ts >= ? GROUP BY d ORDER BY d`,
  ).all(mes, pid, mes) as { d: number; v: number; c: number }[];
  const visits = { views: ev.views ?? 0, wa: ev.wa ?? 0, tel: ev.tel ?? 0, leads: ev.leads ?? 0, visita: ev.visita ?? 0, favs: ev.favs ?? 0, daily };

  // Historial de precio del aviso y evolución (mediana mensual) de los parecidos.
  const own = db().prepare('SELECT price, ts FROM listing_prices WHERE listing_id = ? AND currency = ? ORDER BY ts').all(l.id, l.currency) as { price: number; ts: number }[];
  const months = new Map<string, number[]>();
  const simIds = new Set(all.filter((c) => inArea(c, used.scope) && !c.archived).map((c) => c.id));
  if (simIds.size) {
    const rows = db().prepare(`SELECT listing_id, price, ts FROM listing_prices WHERE currency = ? AND ts >= ? AND listing_id IN (${[...simIds].join(',')})`).all(l.currency, since) as { listing_id: number; price: number; ts: number }[];
    for (const r of rows) { const k = new Date(r.ts).toISOString().slice(0, 7); months.set(k, [...(months.get(k) ?? []), r.price]); }
  }
  for (const c of all.filter((c) => c.archived && inArea(c, used.scope))) { const k = new Date(c.created).toISOString().slice(0, 7); months.set(k, [...(months.get(k) ?? []), c.price]); }
  const trend = [...months.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([m, v]) => ({ m, med: median(v), n: v.length }));

  return {
    t, scope: used.scope, strict: used.strict, radio: RADIO, found, outliers, comps: comps.sort((a, b) => a.price - b.price), stats, confidence,
    heat, cellM, zones, visits, own, trend, days: Math.max(0, Math.round((t - (l.published_at ?? l.created_at)) / 864e5)),
  };
}
