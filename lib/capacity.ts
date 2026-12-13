import type { Prop } from './types';
import { tipoDef } from './tipos';

// "Ideal para X a Y personas": cálculo por dormitorios, metros y baños.
// - Dormitorio principal: pareja (2). Cada dormitorio más: 1 a 2 personas.
// - Metros: unas 15 m² cubiertas por persona como tope cómodo (si es chica, baja el máximo).
// - Baños: con 1 baño, hasta 4; con 2, hasta 7.
// - El negocio puede corregirlo (attrs.cap_min / cap_max). En temporarios manda el máximo de huéspedes que cargó.
export type Cap = { min: number; max: number; hues?: boolean; manual?: boolean };

type P = Pick<Prop, 'tipo' | 'op' | 'dorms' | 'amb' | 'm2' | 'baths' | 'attrs'>;

export function capacity(p: P): Cap | null {
  const a = p.attrs ?? {};
  const mmin = Number(a.cap_min) || 0, mmax = Number(a.cap_max) || 0;
  if (mmax) return { min: Math.max(1, Math.min(mmin || mmax, mmax)), max: mmax, manual: true };
  if (p.op === 'temporario' && Number(a.t_hues) > 0) return { min: 1, max: Number(a.t_hues), hues: true };
  if (!tipoDef(p.tipo).rooms) return null;
  const d = Math.max(0, p.dorms || 0);
  if (!d && !(p.amb > 0)) return null;
  let min = d <= 1 ? 1 : d; // en pareja el principal + 1 por cada otro
  let max = d === 0 ? 2 : 2 + (d - 1) * 2;
  if (p.m2 > 1) max = Math.min(max, Math.max(2, Math.floor(p.m2 / 15)));
  const b = p.baths || 1;
  if (b <= 1) max = Math.min(max, 4);
  else if (b === 2) max = Math.min(max, 7);
  min = Math.min(min, max);
  return { min, max };
}

export function capLabel(c: Cap) {
  if (c.hues) return `Hasta ${c.max} ${c.max === 1 ? 'huésped' : 'huéspedes'}`;
  return c.min === c.max ? `Ideal para ${c.max} ${c.max === 1 ? 'persona' : 'personas'}` : `Ideal para ${c.min} a ${c.max} personas`;
}

/** ¿Entra un grupo de n personas? */
export const fitsPeople = (p: P, n: number) => {
  if (!n) return true;
  const c = capacity(p);
  return !!c && c.max >= n;
};
