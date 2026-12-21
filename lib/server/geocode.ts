import 'server-only';
import { db } from './db';
import { BBOX } from '@/lib/geo-map';
import { ZONES, zoneName } from '@/lib/data';
import type { ZoneId } from '@/lib/types';

// Ubica la dirección de una propiedad en el mapa (OpenStreetMap / Nominatim) para calcular qué tiene cerca.
// Se hace de a una, al guardar, sin frenar al usuario. Si no encuentra la calle, queda sin ubicar.
let last = 0;
/** Busca una dirección en OpenStreetMap (Nominatim). Mendoza se limita a Gran Mendoza; otras regiones, a Argentina. */
export async function geocodeText(calle: string, barrio: string, zona: string): Promise<{ lat: number; lon: number } | null> {
  if (!calle.trim()) return null;
  const wait = last + 1100 - Date.now(); // Nominatim pide como máximo un pedido por segundo
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  last = Date.now();
  const reg = ZONES.find((z) => z.id === zona)?.region ?? 'gran-mendoza';
  const prov = reg === 'bariloche' ? 'Río Negro' : reg === 'gran-cordoba' ? 'Córdoba' : 'Mendoza';
  const q = [calle, barrio, zoneName(zona as ZoneId), prov, 'Argentina'].filter(Boolean).join(', ');
  const vb = reg === 'gran-mendoza' ? `&bounded=1&viewbox=${BBOX[1]},${BBOX[2]},${BBOX[3]},${BBOX[0]}` : '';
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=ar${vb}&q=${encodeURIComponent(q)}`, {
      headers: { 'User-Agent': 'inmoya/1.0 (portal inmobiliario)', 'Accept-Language': 'es' }, signal: AbortSignal.timeout(8000),
    });
    const j = (await r.json()) as { lat: string; lon: string }[];
    const lat = Number(j[0]?.lat), lon = Number(j[0]?.lon);
    if (!inArgentina(lat, lon)) return null;
    if (reg === 'gran-mendoza' && (lat < BBOX[0] || lat > BBOX[2] || lon < BBOX[1] || lon > BBOX[3])) return null;
    return { lat, lon };
  } catch {
    return null; // sin conexión o sin resultado
  }
}

export const inArgentina = (lat: number, lon: number) => Number.isFinite(lat) && Number.isFinite(lon) && lat < -21 && lat > -56 && lon < -53 && lon > -74;

export async function geocodeListing(id: number) {
  const l = db().prepare('SELECT calle, barrio, zona FROM listings WHERE id = ?').get(id) as { calle: string | null; barrio: string | null; zona: string } | undefined;
  if (!l?.calle) return;
  const g = await geocodeText(l.calle, l.barrio ?? '', l.zona);
  if (g) db().prepare('UPDATE listings SET lat = ?, lon = ? WHERE id = ?').run(g.lat, g.lon, id);
}
