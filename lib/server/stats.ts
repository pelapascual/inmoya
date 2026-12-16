import 'server-only';
import { db } from './db';
import { PUBLIC_OFFSET } from './listings';

// Estadísticas agregadas (nunca por persona). Hora de Argentina (UTC-3) para "cuándo miran".
export type Scope = { biz?: number; prop?: number; days: number };

const TZ = 3 * 3600;
const CONTACT = ['whatsapp', 'llamar', 'agendar_visita', 'ver_negocio'];
export const CLICK_LABELS: Record<string, string> = {
  whatsapp: 'WhatsApp', llamar: 'Llamar', agendar_visita: 'Agendar visita', ver_negocio: 'Ver el negocio', instagram: 'Instagram',
  compartir: 'Compartir', alerta_precio: 'Avisame si baja', card_open: 'Abrir ficha desde resultados', btc_ver_ficha: 'Abrir desde Buscá tu casa',
  media_play: 'Ver video o 360', story_slide: 'Pasar fotos', fav: 'Guardar en favoritos', lead: 'Enviar consulta', ya_result: 'Abrir desde Moya',
  nav: 'Menú', publica_gratis: 'Publicá tu propiedad', registrar_inmo: 'Sumar mi negocio', ingresar: 'Ingresar', stage_btc: 'Portada: Buscá tu casa',
  stage_filtros: 'Portada: filtros', zone_card: 'Tarjeta de zona', featured: 'Destacadas', ver_mas: 'Ver más resultados', promo_btc: 'Promo Buscá tu casa',
  region: 'Elegir región', region_pill: 'Cambiar región', hdr_region: 'Región (menú)', service: 'Servicios', sim_bancos: 'Simulador de crédito',
  seg: 'Selector', ficha_view: 'Ver ficha', filter: 'Usar un filtro', filters_open: 'Abrir filtros', ya_open: 'Abrir Moya', ya_owner: 'Elegir vender o alquilar su propiedad en Moya', ya_option: 'Elegir opción en Moya',
  ya_text: 'Escribirle a Moya', stage_ask: 'Preguntar en la portada', stage_zone: 'Tocar zona en el mapa', btc_input: 'Completar Buscá tu casa', btc_select: 'Elegir casa en Buscá tu casa',
};
export const clickLabel = (n: string) => CLICK_LABELS[n] ?? n.replace(/_/g, ' ');

function where(s: Scope, alias = 'e') {
  const since = Date.now() - s.days * 864e5;
  const parts = [`${alias}.ts >= ${since}`];
  const args: (number | string)[] = [];
  if (s.prop) {
    parts.push(`${alias}.prop_id = ?`);
    args.push(s.prop);
  } else if (s.biz) {
    parts.push(`${alias}.business_id = ?`);
    args.push(s.biz);
  }
  return { sql: parts.join(' AND '), args, since };
}

const q = <T,>(sql: string, args: (number | string)[]) => db().prepare(sql).all(...args) as unknown as T[];
const one = <T,>(sql: string, args: (number | string)[]) => db().prepare(sql).get(...args) as T;

export function kpis(s: Scope) {
  const w = where(s);
  const r = one<{ views: number; people: number; seen: number; contacts: number; favs: number; plays: number; leads: number }>(
    `SELECT SUM(type='ficha_view') views, COUNT(DISTINCT CASE WHEN type='ficha_view' THEN sid END) people, SUM(type='seen') seen,
       SUM(type='click' AND name IN (${CONTACT.map(() => '?').join(',')})) contacts, SUM(type='fav') favs, SUM(type='media_play') plays, SUM(type='lead') leads
     FROM events e WHERE ${w.sql}`,
    [...CONTACT, ...w.args],
  );
  const t = one<{ ms: number | null }>(`SELECT AVG(ms) ms FROM events e WHERE type='ficha_time' AND ms < 3600000 AND ${w.sql}`, w.args);
  // Período anterior para comparar.
  const prevSince = w.since - s.days * 864e5;
  const p = one<{ views: number }>(
    `SELECT SUM(type='ficha_view') views FROM events e WHERE e.ts >= ${prevSince} AND e.ts < ${w.since}${s.prop ? ' AND e.prop_id = ?' : s.biz ? ' AND e.business_id = ?' : ''}`,
    w.args,
  );
  const again = one<{ n: number }>(
    `SELECT COUNT(*) n FROM (SELECT sid FROM events e WHERE type='ficha_view' AND ${w.sql} GROUP BY sid HAVING COUNT(*) > 1)`, w.args,
  );
  return {
    views: r.views ?? 0, people: r.people ?? 0, seen: r.seen ?? 0, contacts: r.contacts ?? 0, favs: r.favs ?? 0, plays: r.plays ?? 0, leads: r.leads ?? 0,
    avgMs: t.ms ?? 0, prevViews: p.views ?? 0, returning: again.n ?? 0,
  };
}

export function daily(s: Scope, type = 'ficha_view') {
  const w = where(s);
  const rows = q<{ d: number; n: number }>(
    `SELECT CAST((ts/1000 - ${TZ}) / 86400 AS INTEGER) d, COUNT(*) n FROM events e WHERE type = ? AND ${w.sql} GROUP BY d`, [type, ...w.args],
  );
  const map = new Map(rows.map((r) => [r.d, r.n]));
  const today = Math.floor((Date.now() / 1000 - TZ) / 86400);
  const n = Math.min(s.days, 31);
  return Array.from({ length: n }, (_, i) => {
    const d = today - (n - 1 - i);
    const date = new Date((d * 86400 + TZ + 43200) * 1000);
    return { label: `${date.getUTCDate()}/${date.getUTCMonth() + 1}`, n: map.get(d) ?? 0 };
  });
}

export function clicks(s: Scope) {
  const w = where(s);
  return q<{ name: string; n: number }>(
    `SELECT name, COUNT(*) n FROM events e WHERE type IN ('click') AND name IS NOT NULL AND ${w.sql} GROUP BY name ORDER BY n DESC LIMIT 14`, w.args,
  ).map((r) => ({ label: clickLabel(r.name), n: r.n }));
}

export function actions(s: Scope) {
  const w = where(s);
  return q<{ type: string; n: number }>(
    `SELECT type, COUNT(*) n FROM events e WHERE type NOT IN ('pageview','page_time','ficha_time','seen','click') AND ${w.sql} GROUP BY type ORDER BY n DESC LIMIT 14`, w.args,
  ).map((r) => ({ label: clickLabel(r.type), n: r.n }));
}

export function places(s: Scope) {
  const w = where(s);
  return q<{ k: string; n: number }>(
    `SELECT COALESCE(city || ', ' || region, region, country, 'Sin dato') k, COUNT(DISTINCT sid) n FROM events e
     WHERE type IN ('ficha_view','pageview') AND ${w.sql} GROUP BY k ORDER BY n DESC LIMIT 8`, w.args,
  ).map((r) => ({ label: r.k, n: r.n }));
}

export function sources(s: Scope) {
  const w = where(s);
  return q<{ k: string; n: number }>(
    `SELECT COALESCE(p.source, 'Directo') k, COUNT(DISTINCT e.sid) n FROM events e
     LEFT JOIN events p ON p.sid = e.sid AND p.type = 'pageview' AND p.source IS NOT NULL AND p.ts >= ${w.since}
     WHERE e.type = 'ficha_view' AND ${w.sql} GROUP BY k ORDER BY n DESC LIMIT 8`, w.args,
  ).map((r) => ({ label: r.k, n: r.n }));
}

export function devices(s: Scope) {
  const w = where(s);
  const rows = q<{ k: string; n: number }>(
    `SELECT COALESCE(device,'Sin dato') k, COUNT(DISTINCT sid) n FROM events e WHERE type IN ('ficha_view','pageview') AND ${w.sql} GROUP BY k ORDER BY n DESC`, w.args,
  );
  const tot = rows.reduce((a, r) => a + r.n, 0) || 1;
  return rows.map((r) => ({ label: r.k, n: Math.round((r.n / tot) * 100) }));
}

/** Matriz día de semana × franja de 3 horas. */
export function heat(s: Scope) {
  const w = where(s);
  const rows = q<{ wd: number; h: number; n: number }>(
    `SELECT CAST(((ts/1000 - ${TZ}) / 86400 + 4) % 7 AS INTEGER) wd, CAST(((ts/1000 - ${TZ}) % 86400) / 10800 AS INTEGER) h, COUNT(*) n
     FROM events e WHERE type IN ('ficha_view','pageview') AND ${w.sql} GROUP BY wd, h`, w.args,
  );
  const m = Array.from({ length: 7 }, () => Array(8).fill(0) as number[]);
  // 1/1/1970 fue jueves: (días + 4) % 7 da 0 = domingo. Lo pasamos a lunes primero.
  rows.forEach((r) => (m[(r.wd + 6) % 7][r.h] = r.n));
  return m;
}

export function perListing(biz: number, days: number) {
  const since = Date.now() - days * 864e5;
  const rows = q<{ prop_id: number; views: number }>(
    `SELECT prop_id, COUNT(*) views FROM events WHERE business_id = ? AND type = 'ficha_view' AND ts >= ? GROUP BY prop_id`, [biz, since],
  );
  return new Map(rows.map((r) => [r.prop_id - PUBLIC_OFFSET, r.views]));
}

export function topSearches(days: number) {
  const since = Date.now() - days * 864e5;
  return q<{ name: string; n: number }>(
    `SELECT name, COUNT(*) n FROM events WHERE type IN ('ya_text','stage_ask') AND name IS NOT NULL AND ts >= ? GROUP BY lower(name) ORDER BY n DESC LIMIT 8`, [since],
  ).map((r) => ({ label: r.name, n: r.n }));
}

export function siteTotals(days: number) {
  const since = Date.now() - days * 864e5;
  const r = one<{ pv: number; people: number; avg: number | null; bounce: number | null }>(
    `SELECT (SELECT COUNT(*) FROM events WHERE type='pageview' AND ts >= ?1) pv,
            (SELECT COUNT(DISTINCT sid) FROM events WHERE ts >= ?1) people,
            (SELECT AVG(t) FROM (SELECT SUM(ms) t FROM events WHERE type='page_time' AND ms < 7200000 AND ts >= ?1 GROUP BY sid)) avg,
            (SELECT AVG(c = 1) FROM (SELECT COUNT(*) c FROM events WHERE type IN ('pageview','click','ficha_view') AND ts >= ?1 GROUP BY sid)) bounce`,
    [since],
  );
  return { pv: r.pv ?? 0, people: r.people ?? 0, avgMs: r.avg ?? 0, bounce: r.bounce ?? 0 };
}

// ——— Analítica pro del admin ———

/** Personas con actividad en los últimos 5 minutos. */
export function liveNow() {
  return one<{ n: number }>(`SELECT COUNT(DISTINCT sid) n FROM events WHERE ts >= ?`, [Date.now() - 5 * 60e3]).n ?? 0;
}

/** Totales del sitio entre dos momentos (para comparar con el período anterior). */
export function siteTotalsRange(since: number, until: number) {
  const r = one<{ pv: number; people: number; avg: number | null; bounce: number | null; views: number; leads: number }>(
    `SELECT (SELECT COUNT(*) FROM events WHERE type='pageview' AND ts >= ?1 AND ts < ?2) pv,
            (SELECT COUNT(DISTINCT sid) FROM events WHERE ts >= ?1 AND ts < ?2) people,
            (SELECT AVG(t) FROM (SELECT SUM(ms) t FROM events WHERE type='page_time' AND ms < 7200000 AND ts >= ?1 AND ts < ?2 GROUP BY sid)) avg,
            (SELECT AVG(c = 1) FROM (SELECT COUNT(*) c FROM events WHERE type IN ('pageview','click','ficha_view') AND ts >= ?1 AND ts < ?2 GROUP BY sid)) bounce,
            (SELECT COUNT(*) FROM events WHERE type='ficha_view' AND ts >= ?1 AND ts < ?2) views,
            (SELECT COUNT(*) FROM leads WHERE ts >= ?1 AND ts < ?2) leads`,
    [since, until],
  );
  return { pv: r.pv ?? 0, people: r.people ?? 0, avgMs: r.avg ?? 0, bounce: r.bounce ?? 0, views: r.views ?? 0, leads: r.leads ?? 0 };
}

const contactIn = `name IN (${CONTACT.map((c) => `'${c}'`).join(',')})`;

/** Propiedades más vistas, con contactos y consultas. */
export function topProps(days: number, limit = 10) {
  const since = Date.now() - days * 864e5;
  return q<{ prop_id: number; views: number; people: number; contacts: number; leads: number; title: string | null; tipo: string | null; zona: string | null; biz: string | null }>(
    `SELECT e.prop_id, SUM(e.type='ficha_view') views, COUNT(DISTINCT CASE WHEN e.type='ficha_view' THEN e.sid END) people,
       SUM(e.type='click' AND e.${contactIn}) contacts, SUM(e.type='lead') leads,
       l.title, l.tipo, l.zona, b.name biz
     FROM events e LEFT JOIN listings l ON l.id = e.prop_id - ${PUBLIC_OFFSET} LEFT JOIN businesses b ON b.id = l.business_id
     WHERE e.prop_id IS NOT NULL AND e.ts >= ? GROUP BY e.prop_id HAVING views > 0 ORDER BY views DESC LIMIT ${limit}`,
    [since],
  );
}

/** Interés por zona según las fichas que abren (no solo los toques en el mapa). */
export function topZones(days: number) {
  const since = Date.now() - days * 864e5;
  return q<{ zona: string; views: number; contacts: number }>(
    `SELECT l.zona, SUM(e.type='ficha_view') views, SUM(e.type='click' AND e.${contactIn}) contacts
     FROM events e JOIN listings l ON l.id = e.prop_id - ${PUBLIC_OFFSET}
     WHERE e.prop_id >= ${PUBLIC_OFFSET} AND e.ts >= ? GROUP BY l.zona ORDER BY views DESC LIMIT 10`,
    [since],
  );
}

/** Ranking de negocios: vistas, toques de contacto, consultas y conversión. */
export function businessRanking(days: number) {
  const since = Date.now() - days * 864e5;
  return q<{ id: number; name: string; slug: string; plan: string; props: number; views: number; contacts: number; whatsapp: number; leads: number }>(
    `SELECT b.id, b.name, b.slug, b.plan,
       (SELECT COUNT(*) FROM listings l WHERE l.business_id = b.id AND l.status = 'activa') props,
       COALESCE(ev.views, 0) views, COALESCE(ev.contacts, 0) contacts, COALESCE(ev.whatsapp, 0) whatsapp,
       (SELECT COUNT(*) FROM leads ld WHERE ld.business_id = b.id AND ld.ts >= ?1) leads
     FROM businesses b
     LEFT JOIN (SELECT business_id, SUM(type='ficha_view') views, SUM(type='click' AND ${contactIn}) contacts, SUM(type='click' AND name='whatsapp') whatsapp
                FROM events WHERE business_id IS NOT NULL AND ts >= ?1 GROUP BY business_id) ev ON ev.business_id = b.id
     WHERE b.status = 'activo' ORDER BY views DESC, leads DESC LIMIT 30`,
    [since],
  );
}

/** Qué canal trae gente que después contacta. */
export function sourceConversion(days: number) {
  const since = Date.now() - days * 864e5;
  return q<{ source: string; people: number; fichas: number; contacted: number }>(
    `WITH s AS (SELECT sid, MIN(ts) t, COALESCE((SELECT source FROM events p WHERE p.sid = e.sid AND p.type='pageview' AND p.source IS NOT NULL AND p.ts >= ?1 ORDER BY p.ts LIMIT 1), 'Directo') source
                FROM events e WHERE ts >= ?1 AND sid IS NOT NULL GROUP BY sid),
          a AS (SELECT sid, MAX(type='ficha_view') f, MAX((type='click' AND ${contactIn}) OR type='lead') c FROM events WHERE ts >= ?1 GROUP BY sid)
     SELECT s.source, COUNT(*) people, SUM(a.f) fichas, SUM(a.c) contacted FROM s JOIN a ON a.sid = s.sid
     GROUP BY s.source ORDER BY people DESC LIMIT 10`,
    [since],
  );
}

/** Página por la que entra cada visita. */
export function landingPages(days: number) {
  const since = Date.now() - days * 864e5;
  const rows = q<{ path: string; n: number }>(
    `SELECT path, COUNT(*) n FROM (
       SELECT sid, path, ROW_NUMBER() OVER (PARTITION BY sid ORDER BY ts) rn FROM events WHERE type='pageview' AND ts >= ? AND sid IS NOT NULL
     ) WHERE rn = 1 GROUP BY path ORDER BY n DESC LIMIT 60`,
    [since],
  );
  const m = new Map<string, number>();
  for (const r of rows) {
    const k = r.path.split('?')[0] || '/';
    m.set(k, (m.get(k) ?? 0) + r.n);
  }
  return [...m].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([label, n]) => ({ label, n }));
}
