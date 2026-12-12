import 'server-only';
import { db } from './db';
import { BBOX } from '@/lib/geo-map';
import { zoneName } from '@/lib/data';
import type { ZoneId } from '@/lib/types';

// Ubica la dirección de una propiedad en el mapa (OpenStreetMap / Nominatim) para calcular qué tiene cerca.
// Se hace de a una, al guardar, sin frenar al usuario. Si no encuentra la calle, queda sin ubicar.
let last = 0;
export async function geocodeListing(id: number) {
  const l = db().prepare('SELECT calle, barrio, zona, lat FROM listings WHERE id = ?').get(id) as { calle: string | null; barrio: string | null; zona: string; lat: number | null } | undefined;
  if (!l?.calle) return;
  const wait = last + 1100 - Date.now(); // Nominatim pide como máximo un pedido por segundo
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  last = Date.now();
  const q = [l.calle, l.barrio, zoneName(l.zona as ZoneId), 'Mendoza', 'Argentina'].filter(Boolean).join(', ');
  const vb = `${BBOX[1]},${BBOX[2]},${BBOX[3]},${BBOX[0]}`;
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=ar&bounded=1&viewbox=${vb}&q=${encodeURIComponent(q)}`, {
      headers: { 'User-Agent': 'inmoya/1.0 (portal inmobiliario)', 'Accept-Language': 'es' }, signal: AbortSignal.timeout(8000),
    });
    const j = (await r.json()) as { lat: string; lon: string }[];
    const lat = Number(j[0]?.lat), lon = Number(j[0]?.lon);
    if (!lat || lat < BBOX[0] || lat > BBOX[2] || lon < BBOX[1] || lon > BBOX[3]) return;
    db().prepare('UPDATE listings SET lat = ?, lon = ? WHERE id = ?').run(lat, lon, id);
  } catch {
    // sin conexión o sin resultado: queda ubicada por zona
  }
}
