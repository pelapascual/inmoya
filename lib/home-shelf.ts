import { tipoDef } from './tipos';
import { ZONES } from './data';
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

export type ShelfBy = 'tipo' | 'zona' | 'inmo';
export type ShelfGroup = { id: string; label: string; test: (p: Prop) => boolean; href: string };

const inmoOf = (p: Prop) => p.business?.name ?? p.inmos[0] ?? '';

/** Pestañas de una fila según cómo se agrupa: por tipo, por zona o por inmobiliaria. */
export function shelfGroups(list: Prop[], by: ShelfBy, sort = '', base = 'tipo=all'): ShelfGroup[] {
  const s = sort ? `&sort=${sort}` : '';
  if (by === 'zona') {
    return ZONES.map((z) => ({ id: z.id, label: z.name, test: (p: Prop) => p.zona === z.id, href: `/buscar?${base}&zonas=${z.id}${s}` }));
  }
  if (by === 'inmo') {
    const count = new Map<string, { n: number; slug?: string }>();
    for (const p of list) { const k = inmoOf(p); if (!k) continue; const c = count.get(k) ?? { n: 0, slug: p.business?.slug }; c.n++; count.set(k, c); }
    // Primero los negocios reales, después los de ejemplo; dentro de cada uno, los que más publican.
    return [...count.entries()].sort((a, b) => Number(!!b[1].slug) - Number(!!a[1].slug) || b[1].n - a[1].n).slice(0, 12)
      .map(([name, c]) => ({ id: 'i-' + name, label: name, test: (p: Prop) => inmoOf(p) === name, href: c.slug ? `/inmobiliaria/${c.slug}` : '/buscar?tipo=all' }));
  }
  return SHELF_GROUPS.map((g) => ({ id: g.id, label: g.label, test: g.test, href: `/buscar?${g.q}${s}` }));
}

/** Hasta 10 por pestaña, sin repetir: así la página no carga cientos de propiedades. */
export function shelfPick(list: Prop[], extras = false, per = 10, by: ShelfBy = 'tipo'): Prop[] {
  const keep = new Set<number>();
  const add = (xs: Prop[]) => xs.slice(0, per).forEach((p) => keep.add(p.id));
  add(list);
  for (const g of shelfGroups(list, by)) add(list.filter(g.test));
  if (extras) {
    add(list.filter((p) => p.drop > 0).sort((a, b) => b.drop / b.price - a.drop / a.price));
    add(list.filter((p) => p.credito && p.op === 'venta'));
  }
  return list.filter((p) => keep.has(p.id));
}
