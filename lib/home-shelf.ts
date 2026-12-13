import { tipoDef } from './tipos';
import type { Prop } from './types';

// Filas de la portada (Nuevos, Más vistos, Descubrí...): pestañas por tipo que solo aparecen si tienen algo.
export const SHELF_GROUPS: { id: string; label: string; test: (p: Prop) => boolean; q: string }[] = [
  { id: 'casas', label: 'Casas', test: (p) => p.op !== 'temporario' && p.tipo === 'Casa', q: 'tipo=Casa' },
  { id: 'deptos', label: 'Departamentos', test: (p) => p.op !== 'temporario' && p.tipo === 'Depto', q: 'tipo=Depto' },
  { id: 'ph', label: 'PH', test: (p) => p.op !== 'temporario' && p.tipo === 'PH', q: 'tipo=PH' },
  { id: 'temp', label: 'Temporarios', test: (p) => p.op === 'temporario', q: 'op=temporario' },
  { id: 'alquiler', label: 'En alquiler', test: (p) => p.op === 'alquiler', q: 'op=alquiler' },
  { id: 'terrenos', label: 'Terrenos', test: (p) => tipoDef(p.tipo).group === 'terreno', q: 'tipo=Terreno' },
  { id: 'finde', label: 'Fin de semana', test: (p) => p.op !== 'temporario' && p.tipo === 'Quinta', q: 'tipo=Quinta' },
  { id: 'campo', label: 'Fincas y campos', test: (p) => tipoDef(p.tipo).group === 'campo', q: 'tipo=Finca' },
  { id: 'comercial', label: 'Locales y oficinas', test: (p) => tipoDef(p.tipo).group === 'comercial', q: 'tipo=Local' },
  { id: 'industrial', label: 'Galpones', test: (p) => tipoDef(p.tipo).group === 'industrial', q: 'tipo=Galpon' },
  { id: 'otros', label: 'Otros', test: (p) => tipoDef(p.tipo).group === 'otros', q: 'tipo=all' },
];

/** Hasta 10 por pestaña, sin repetir: así la página no carga cientos de propiedades. */
export function shelfPick(list: Prop[], extras = false, per = 10): Prop[] {
  const keep = new Set<number>();
  const add = (xs: Prop[]) => xs.slice(0, per).forEach((p) => keep.add(p.id));
  add(list);
  for (const g of SHELF_GROUPS) add(list.filter(g.test));
  if (extras) {
    add(list.filter((p) => p.drop > 0).sort((a, b) => b.drop / b.price - a.drop / a.price));
    add(list.filter((p) => p.credito && p.op === 'venta'));
  }
  return list.filter((p) => keep.has(p.id));
}
