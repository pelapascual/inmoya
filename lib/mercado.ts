// Precios de mercado calculados SOLO con avisos reales (nunca con los de ejemplo).
// Si hay pocos avisos no se informa nada: un "promedio" de dos casas confunde a la gente y a Google.
import { tipoDef } from './tipos';
import type { Op, Prop, ZoneId } from './types';

/** Avisos necesarios para mostrar un precio de zona. */
export const MIN_AVISOS = 5;
/** Una vivienda con menos m² que esto tiene la superficie sin cargar. */
const MIN_M2 = 12;

export const mediana = (xs: number[]) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const i = s.length >> 1;
  return s.length % 2 ? s[i] : (s[i - 1] + s[i]) / 2;
};

/** Precio mediano por m² de las viviendas de una lista. null si no alcanzan los avisos. */
export function precioM2(list: Prop[]): { valor: number; avisos: number } | null {
  const xs = list.filter((p) => p.id >= 10000 && tipoDef(p.tipo).group === 'vivienda' && p.m2 >= MIN_M2 && p.price > 0).map((p) => p.price / p.m2);
  return xs.length >= MIN_AVISOS ? { valor: mediana(xs), avisos: xs.length } : null;
}

/** Precio mediano total (lo que sale la propiedad, o el alquiler por mes). */
export function precioTotal(list: Prop[]): { valor: number; avisos: number } | null {
  const xs = list.filter((p) => p.id >= 10000 && tipoDef(p.tipo).group === 'vivienda' && p.price > 0).map((p) => p.price);
  return xs.length >= MIN_AVISOS ? { valor: mediana(xs), avisos: xs.length } : null;
}

export interface FilaPrecio {
  zona: ZoneId;
  venta: { valor: number; avisos: number } | null;
  ventaM2: { valor: number; avisos: number } | null;
  alquiler: { valor: number; avisos: number } | null;
}

export function preciosPorZona(all: Prop[], zonas: ZoneId[]): FilaPrecio[] {
  return zonas.map((zona) => {
    const de = (op: Op) => all.filter((p) => p.zona === zona && p.op === op);
    return { zona, venta: precioTotal(de('venta')), ventaM2: precioM2(de('venta')), alquiler: precioTotal(de('alquiler')) };
  });
}

/** La página de precios entra en Google cuando hay datos de al menos dos zonas. */
export const preciosListos = (filas: FilaPrecio[]) => filas.filter((f) => f.venta || f.alquiler).length >= 2;
