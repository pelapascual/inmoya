// Tipo de cochera de un aviso. La columna `cochera` guarda cuántos autos entran (para filtros);
// el tipo elegido por el negocio va en attrs.coch.
export type CocheraTipo = '' | 'cochera' | 'doble' | 'pasante';
export const COCHERAS: [CocheraTipo, string][] = [['', 'Sin cochera'], ['cochera', 'Cochera'], ['doble', 'Cochera doble'], ['pasante', 'Cochera pasante']];

export function cocheraTipo(n: number, t?: unknown): CocheraTipo {
  if (!n) return '';
  if (t === 'cochera' || t === 'doble' || t === 'pasante') return t;
  return n > 1 ? 'doble' : 'cochera';
}

export function cocheraLabel(n: number, t?: unknown): string {
  if (n > 2 && !t) return `${n} cocheras`;
  return COCHERAS.find(([k]) => k === cocheraTipo(n, t))?.[1] ?? 'Sin cochera';
}

/** Autos que entran según el tipo (para el filtro "con cochera"). */
export const cocheraAutos = (t: CocheraTipo) => (t === 'doble' || t === 'pasante' ? 2 : t === 'cochera' ? 1 : 0);
