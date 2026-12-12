import 'server-only';
import { db, getSetting, now, setSetting } from './db';
import { BBOX, meters, toMap, zoneOf } from '@/lib/geo-map';
import { PLACE_CATS, catFromTags, dietFromTags, type PlaceCat } from '@/lib/places-cats';

// Lugares reales para "qué tenés cerca": súper, escuelas, facultades, restaurantes, etc.
// Fuente inicial: OpenStreetMap (gratis, licencia ODbL: hay que mostrar "© OpenStreetMap").
// Más adelante se suman los comercios de Dondi con source = 'dondi'.

export type Place = { id: number; ext: string; source: string; cat: PlaceCat; name: string; lat: number; lon: number; zona: string | null; addr: string | null; url: string | null; diet: string | null };
type OsmEl = { type: string; id: number; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> };

const ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
];

export function overpassQuery(bbox = BBOX) {
  const b = bbox.join(',');
  const parts = PLACE_CATS.flatMap((c) => c.osm.map((kv) => {
    const [k, v] = kv.split('=');
    return `nwr["${k}"="${v}"]["name"](${b});`;
  }));
  // Cualquier comercio que avise opciones veggie o sin TACC, aunque no sea de las categorías de arriba.
  parts.push(`nwr["diet:gluten_free"~"yes|only"]["name"](${b});`, `nwr["diet:vegetarian"~"yes|only"]["name"](${b});`, `nwr["diet:vegan"~"yes|only"]["name"](${b});`);
  return `[out:json][timeout:120];(${parts.join('')});out center tags;`;
}
/** Link para bajar el archivo a mano desde el navegador, por si el servidor no llega a OpenStreetMap. */
export const overpassUrl = () => `${ENDPOINTS[0]}?data=${encodeURIComponent(overpassQuery())}`;

/** Guarda los lugares que vinieron de OpenStreetMap. Devuelve cuántos hay por categoría. */
export function importElements(els: OsmEl[], source = 'osm') {
  const t = now();
  const up = db().prepare(
    `INSERT INTO places (ext, source, cat, name, lat, lon, zona, addr, url, diet, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)
     ON CONFLICT(ext) DO UPDATE SET cat=excluded.cat, name=excluded.name, lat=excluded.lat, lon=excluded.lon, zona=excluded.zona,
     addr=excluded.addr, url=excluded.url, diet=excluded.diet, updated_at=excluded.updated_at`,
  );
  const count: Record<string, number> = {};
  db().exec('BEGIN');
  try {
    for (const e of els) {
      const tags = e.tags ?? {};
      const diet = dietFromTags(tags);
      const cat = catFromTags(tags) ?? (diet ? (tags.amenity === 'cafe' ? 'cafe' : tags.amenity === 'restaurant' || tags.amenity === 'fast_food' ? 'restaurante' : 'dietetica') : null);
      const lat = e.lat ?? e.center?.lat, lon = e.lon ?? e.center?.lon;
      if (!cat || !tags.name || lat == null || lon == null) continue;
      if (lat < BBOX[0] || lat > BBOX[2] || lon < BBOX[1] || lon > BBOX[3]) continue;
      const addr = [tags['addr:street'], tags['addr:housenumber']].filter(Boolean).join(' ') || null;
      const url = tags.website || tags['contact:website'] || null;
      up.run(`${source}:${e.type[0]}${e.id}`, source, cat, tags.name.slice(0, 120), lat, lon, zoneOf(lat, lon), addr, url && /^https?:\/\//.test(url) ? url.slice(0, 300) : null, diet, t);
      count[cat] = (count[cat] ?? 0) + 1;
      if (diet?.includes('veg')) count.veggie = (count.veggie ?? 0) + 1;
      if (diet?.includes('gf')) count.sintacc = (count.sintacc ?? 0) + 1;
    }
    const total = Object.values(count).reduce((a, b) => a + b, 0);
    // Lo que ya no está en el mapa se borra (solo si la descarga vino completa).
    if (total > 50) db().prepare('DELETE FROM places WHERE source = ? AND updated_at < ?').run(source, t);
    db().exec('COMMIT');
  } catch (e) {
    db().exec('ROLLBACK');
    throw e;
  }
  spotsCache = null;
  setSetting('places_import', { at: t, source, count });
  return count;
}

export async function importOSM(): Promise<{ ok: boolean; msg: string; count?: Record<string, number> }> {
  const body = new URLSearchParams({ data: overpassQuery() });
  for (const url of ENDPOINTS) {
    try {
      const r = await fetch(url, {
        method: 'POST', body, signal: AbortSignal.timeout(150_000),
        headers: { 'User-Agent': 'inmoya/1.0 (portal inmobiliario)', 'Content-Type': 'application/x-www-form-urlencoded' },
      });
      if (!r.ok) continue;
      const j = (await r.json()) as { elements?: OsmEl[] };
      if (!j.elements?.length) continue;
      const count = importElements(j.elements);
      return { ok: true, msg: `Listo: ${Object.values(count).reduce((a, b) => a + b, 0)} lugares.`, count };
    } catch {
      // probamos con el siguiente servidor de OpenStreetMap
    }
  }
  return { ok: false, msg: 'No pudimos conectarnos a OpenStreetMap desde el servidor. Probá más tarde o subí el archivo a mano.' };
}

export const importInfo = () => getSetting<{ at: number; source: string; count: Record<string, number> } | null>('places_import', null);

export function countByCat() {
  const rows = db().prepare(`SELECT cat, COUNT(*) n FROM places GROUP BY cat
    UNION ALL SELECT 'veggie', COUNT(*) FROM places WHERE diet LIKE '%veg%' UNION ALL SELECT 'sintacc', COUNT(*) FROM places WHERE diet LIKE '%gf%'`).all() as { cat: string; n: number }[];
  return new Map(rows.map((r) => [r.cat, r.n]));
}

/** Lo más cercano de cada categoría a un punto, con distancia en metros y minutos a pie. */
export function nearby(pt: { lat: number; lon: number }, cats: PlaceCat[] = PLACE_CATS.map((c) => c.id), radius = 3000) {
  const dLat = radius / 111_000, dLon = radius / 93_000;
  const rows = db().prepare('SELECT * FROM places WHERE lat BETWEEN ? AND ? AND lon BETWEEN ? AND ?')
    .all(pt.lat - dLat, pt.lat + dLat, pt.lon - dLon, pt.lon + dLon) as Place[];
  return cats.map((cat) => {
    const dc = PLACE_CATS.find((c) => c.id === cat)?.diet;
    const list = rows.filter((r) => (dc ? r.diet?.includes(dc) : r.cat === cat)).map((r) => ({ ...r, m: Math.round(meters(pt, r)) })).filter((r) => r.m <= radius).sort((a, b) => a.m - b.m);
    return { cat, n: list.length, top: list.slice(0, 3).map((r) => ({ name: r.name, m: r.m, addr: r.addr, url: r.url, source: r.source })) };
  });
}

/** Puntos para el mapa ilustrado de Buscá tu casa, ya convertidos al dibujo. Hasta 120 por categoría. */
let spotsCache: { at: number; data: Record<string, { x: number; y: number; n: string }[]> } | null = null;
export function mapSpots() {
  if (spotsCache && now() - spotsCache.at < 10 * 6e4) return spotsCache.data;
  const data: Record<string, { x: number; y: number; n: string }[]> = {};
  for (const c of PLACE_CATS) {
    const rows = (c.diet
      ? db().prepare('SELECT name, lat, lon FROM places WHERE diet LIKE ?').all(`%${c.diet}%`)
      : db().prepare('SELECT name, lat, lon FROM places WHERE cat = ?').all(c.id)) as { name: string; lat: number; lon: number }[];
    // Si hay muchos, se reparte una muestra pareja (para que el mapa no se tape de íconos).
    const step = Math.max(1, Math.ceil(rows.length / 120));
    data[c.id] = rows.filter((_, i) => i % step === 0).map((r) => ({ ...toMap(r.lat, r.lon), n: r.name }));
  }
  spotsCache = { at: now(), data };
  return data;
}
