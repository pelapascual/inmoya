// Pasa coordenadas reales (lat/lon) al mapa ilustrado de Gran Mendoza (viewBox 80 0 460 440) y al revés.
// El mapa ilustrado no está a escala: se usa una transformación lineal más una corrección suave
// que hace coincidir exacto el centro de cada zona. Alcanza para ubicar lugares sobre el dibujo.
import type { ZoneId } from './types';

type Anchor = { id: ZoneId; lat: number; lon: number; x: number; y: number };
export const ANCHORS: Anchor[] = [
  { id: 'ciudad', lat: -32.8895, lon: -68.8458, x: 300, y: 175 },
  { id: 'gc', lat: -32.927, lon: -68.845, x: 280, y: 278 },
  { id: 'guay', lat: -32.896, lon: -68.795, x: 445, y: 185 },
  { id: 'lasheras', lat: -32.85, lon: -68.827, x: 290, y: 70 },
  { id: 'maipu', lat: -32.983, lon: -68.785, x: 450, y: 318 },
  { id: 'chacras', lat: -33.0, lon: -68.88, x: 170, y: 345 },
  { id: 'lujan', lat: -33.036, lon: -68.879, x: 320, y: 385 },
];
/** Recuadro de Gran Mendoza para pedir datos de mapas (sur, oeste, norte, este). */
export const BBOX: [number, number, number, number] = [-33.12, -68.98, -32.78, -68.7];

const fwdX = (lon: number, lat: number) => 2598.8292 * lon - 452.47646 * lat + 164312.2606;
const fwdY = (lon: number, lat: number) => 37.575725 * lon - 1616.09885 * lat - 50397.1968;

function idw<T extends { d: number }>(rows: T[], v: (r: T) => number) {
  let s = 0, w = 0;
  for (const r of rows) {
    if (r.d < 1e-9) return v(r);
    const k = 1 / (r.d * r.d);
    s += k * v(r);
    w += k;
  }
  return s / w;
}

export function toMap(lat: number, lon: number) {
  const rows = ANCHORS.map((a) => ({ a, d: Math.hypot((lat - a.lat) * 111, (lon - a.lon) * 93) }));
  const x = fwdX(lon, lat) + idw(rows, (r) => r.a.x - fwdX(r.a.lon, r.a.lat));
  const y = fwdY(lon, lat) + idw(rows, (r) => r.a.y - fwdY(r.a.lon, r.a.lat));
  return { x: Math.round(x), y: Math.round(y) };
}

/** Del dibujo a coordenadas aproximadas (para las propiedades de ejemplo, que solo tienen posición en el dibujo). */
export function fromMap(x: number, y: number) {
  const rows = ANCHORS.map((a) => ({ a, d: Math.hypot(x - a.x, y - a.y) / 20 }));
  // Base: la zona más cercana, más el desplazamiento escalado (aprox. 0,25 km por unidad del dibujo).
  const lat = idw(rows, (r) => r.a.lat - ((y - r.a.y) * 0.25) / 111);
  const lon = idw(rows, (r) => r.a.lon + ((x - r.a.x) * 0.25) / 93);
  return { lat: +lat.toFixed(5), lon: +lon.toFixed(5) };
}

export const zoneOf = (lat: number, lon: number): ZoneId =>
  ANCHORS.reduce((b, a) => (Math.hypot(lat - a.lat, (lon - a.lon) * 0.84) < Math.hypot(lat - b.lat, (lon - b.lon) * 0.84) ? a : b)).id;

/** Distancia real en metros. */
export function meters(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const R = 6371e3, r = Math.PI / 180;
  const dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
