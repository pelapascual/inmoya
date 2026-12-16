import 'server-only';
import { db } from './db';

// Tasación online: valor por m² con las propiedades publicadas en inmoya (activas, misma operación).
// Venta en dólares, alquiler en pesos. Si hay pocas del mismo tipo en la zona, usa todos los tipos de la zona.
export type Est = { n: number; perM2: number; low: number; high: number; mid: number; currency: 'USD' | 'ARS'; scope: 'tipo' | 'zona' | 'pocas' };

const median = (xs: number[]) => {
  const a = [...xs].sort((x, y) => x - y);
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
};

export function estimate(op: 'venta' | 'alquiler', tipo: string, zona: string, m2: number): Est | null {
  const currency = op === 'venta' ? 'USD' : 'ARS';
  const q = (withTipo: boolean) =>
    (db().prepare(
      `SELECT price / m2 v FROM listings WHERE status = 'activa' AND op = ? AND currency = ? AND zona = ? AND m2 >= 20 AND price > 0 ${withTipo ? 'AND tipo = ?' : ''}`,
    ).all(...([op, currency, zona, ...(withTipo ? [tipo] : [])] as string[])) as { v: number }[]).map((r) => r.v);
  let vals = q(true);
  let scope: Est['scope'] = 'tipo';
  if (vals.length < 5) { vals = q(false); scope = vals.length < 5 ? 'pocas' : 'zona'; }
  if (!vals.length || !m2) return null;
  // Saca los extremos (10 % de cada punta) si hay suficientes.
  const s = [...vals].sort((a, b) => a - b);
  const cut = s.length >= 10 ? Math.floor(s.length * 0.1) : 0;
  const core = s.slice(cut, s.length - cut);
  const perM2 = median(core);
  const mid = perM2 * m2;
  const spread = scope === 'tipo' ? 0.1 : 0.15;
  const r = (x: number) => (currency === 'USD' ? Math.round(x / 1000) * 1000 : Math.round(x / 10000) * 10000);
  return { n: vals.length, perM2: Math.round(perM2), low: r(mid * (1 - spread)), high: r(mid * (1 + spread)), mid: r(mid), currency, scope };
}
