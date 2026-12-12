// Datos de Buscá tu casa: formas de moverse, lugares cercanos y recorridos de colectivo.
// OJO: los lugares y recorridos son de ejemplo, sobre el mapa esquemático. Se reemplazan por datos reales
// (OpenStreetMap para lugares y GTFS de la Secretaría de Servicios Públicos de Mendoza para colectivos) cuando se carguen.

export type Pt = { x: number; y: number };

// Tiempo en minutos y costo en pesos por viaje, según km. Costos aproximados a dic 2026, para comparar entre opciones.
export type Mode = { id: ModeId; name: string; short?: string; t: (k: number) => number; c: (k: number) => number };
export type ModeId = 'auto' | 'app' | 'taxi' | 'moto' | 'elec' | 'bus' | 'bike' | 'walk';
export const MODES: Mode[] = [
  { id: 'auto', name: 'Auto', t: (k: number) => 3 + k * 2, c: (k: number) => Math.round(k * 220) },
  { id: 'app', name: 'App (Uber, Cabify, DiDi)', short: 'App', t: (k: number) => 6 + k * 2, c: (k: number) => Math.round(1800 + k * 950) },
  { id: 'taxi', name: 'Taxi o remís', short: 'Taxi', t: (k: number) => 7 + k * 2, c: (k: number) => Math.round(1500 + k * 1100) },
  { id: 'moto', name: 'Moto', t: (k: number) => 2 + k * 1.7, c: (k: number) => Math.round(k * 80) },
  { id: 'elec', name: 'Monopatín o bici eléctrica', short: 'Eléctrica', t: (k: number) => 1 + k * 3, c: (k: number) => Math.round(k * 15) },
  { id: 'bus', name: 'Colectivo o metrotranvía', short: 'Colectivo', t: (k: number) => 8 + k * 4, c: () => 1100 },
  { id: 'bike', name: 'Bici', t: (k: number) => 1 + k * 4, c: () => 0 },
  { id: 'walk', name: 'A pie', t: (k: number) => k * 12, c: () => 0 },
];
export const modeShort = (m: Mode) => m.short ?? m.name;

export const NEAR: Record<string, { name: string; icon: string; spots: Pt[] }> = {
  super: { name: 'Súper', icon: 'S', spots: [{ x: 305, y: 190 }, { x: 270, y: 290 }, { x: 440, y: 200 }, { x: 180, y: 335 }, { x: 455, y: 330 }, { x: 300, y: 85 }, { x: 330, y: 375 }] },
  farmacia: { name: 'Farmacia', icon: '+', spots: [{ x: 290, y: 165 }, { x: 290, y: 270 }, { x: 430, y: 180 }, { x: 165, y: 355 }, { x: 440, y: 310 }, { x: 280, y: 80 }, { x: 315, y: 395 }] },
  hospital: { name: 'Hospital o clínica', icon: 'H', spots: [{ x: 310, y: 160 }, { x: 265, y: 265 }, { x: 460, y: 170 }, { x: 440, y: 330 }] },
  nafta: { name: 'Estación de servicio', icon: 'N', spots: [{ x: 320, y: 200 }, { x: 255, y: 300 }, { x: 470, y: 205 }, { x: 200, y: 330 }, { x: 430, y: 300 }, { x: 340, y: 365 }, { x: 310, y: 60 }] },
  escuela: { name: 'Escuela', icon: 'E', spots: [{ x: 295, y: 185 }, { x: 285, y: 285 }, { x: 450, y: 195 }, { x: 175, y: 350 }, { x: 445, y: 325 }, { x: 295, y: 75 }, { x: 325, y: 390 }] },
  banco: { name: 'Banco o cajero', icon: '$', spots: [{ x: 300, y: 170 }, { x: 278, y: 275 }, { x: 448, y: 190 }, { x: 452, y: 315 }] },
  plaza: { name: 'Plaza o parque', icon: 'P', spots: [{ x: 230, y: 175 }, { x: 260, y: 300 }, { x: 420, y: 170 }, { x: 160, y: 330 }, { x: 470, y: 330 }, { x: 300, y: 400 }] },
  gimnasio: { name: 'Gimnasio', icon: 'G', spots: [{ x: 310, y: 180 }, { x: 250, y: 295 }, { x: 440, y: 175 }, { x: 185, y: 345 }] },
};

export const LINES: { id: string; name: string; color: string; pts: Pt[] }[] = [
  { id: 'mt', name: 'Metrotranvía', color: '#0E7C66', pts: [{ x: 290, y: 70 }, { x: 300, y: 175 }, { x: 280, y: 278 }, { x: 320, y: 385 }] },
  { id: 'mtm', name: 'Metrotranvía ramal Maipú', color: '#12A37F', pts: [{ x: 300, y: 175 }, { x: 380, y: 250 }, { x: 450, y: 318 }] },
  { id: 'l1', name: 'Línea Chacras–Centro', color: '#C2410C', pts: [{ x: 170, y: 345 }, { x: 245, y: 300 }, { x: 280, y: 278 }, { x: 300, y: 175 }] },
  { id: 'l2', name: 'Línea Guaymallén–Centro', color: '#7C3AED', pts: [{ x: 495, y: 160 }, { x: 445, y: 185 }, { x: 300, y: 175 }, { x: 310, y: 160 }] },
  { id: 'l3', name: 'Línea Maipú–Luján–Chacras', color: '#B45309', pts: [{ x: 450, y: 318 }, { x: 375, y: 405 }, { x: 320, y: 385 }, { x: 170, y: 345 }] },
  { id: 'l4', name: 'Línea Guaymallén–Godoy Cruz', color: '#2563EB', pts: [{ x: 445, y: 185 }, { x: 380, y: 230 }, { x: 280, y: 278 }, { x: 245, y: 300 }] },
];

export const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);
export const km = (a: Pt, b: Pt) => dist(a, b) * 0.05;

function segDist(p: Pt, a: Pt, b: Pt) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return dist(p, { x: a.x + t * dx, y: a.y + t * dy });
}
/** Km caminando hasta la parada más cercana de la línea. */
export const lineKm = (p: Pt, l: (typeof LINES)[number]) => Math.min(...l.pts.slice(1).map((b, i) => segDist(p, l.pts[i], b))) * 0.05;
export const linesNear = (p: Pt, maxKm = 0.9) => LINES.filter((l) => lineKm(p, l) <= maxKm);
