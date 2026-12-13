'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { PROPS, freshDays } from '@/lib/data';
import { PropertyCard } from '../PropertyCard';
import { ColsPicker } from '../ColsPicker';
import { useCols } from '@/lib/cols';
import { tipoDef } from '@/lib/tipos';
import type { Prop } from '@/lib/types';

type Tab = { id: string; label: string; list: Prop[]; href: string };

// "Lo nuevo": primero lo que cargan los negocios de verdad (más nuevo arriba), después las de ejemplo.
// Pestañas por tipo; solo aparecen las que tienen algo.
const GROUPS: { id: string; label: string; test: (p: Prop) => boolean; q: string }[] = [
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

export function NewsTabs({ eyebrow = 'Al día', title = 'Lo nuevo de esta semana', live = [] }: { eyebrow?: string; title?: string; live?: Prop[] }) {
  const tabs = useMemo<Tab[]>(() => {
    const byNew = (a: Prop, b: Prop) => freshDays(a) - freshDays(b);
    const all = [...[...live].sort(byNew), ...[...PROPS].sort(byNew)];
    const out: Tab[] = [{ id: 'todo', label: 'Recién publicadas', list: all, href: '/buscar?tipo=all&sort=new' }];
    for (const g of GROUPS) {
      const list = all.filter(g.test);
      if (list.length) out.push({ id: g.id, label: g.label, list, href: `/buscar?${g.q}&sort=new` });
    }
    const bajas = all.filter((p) => p.drop > 0).sort((a, b) => b.drop / b.price - a.drop / a.price);
    if (bajas.length) out.push({ id: 'bajas', label: 'Bajaron de precio', list: bajas, href: '/buscar?tipo=all' });
    const cred = all.filter((p) => p.credito && p.op === 'venta');
    if (cred.length) out.push({ id: 'credito', label: 'Apto crédito', list: cred, href: '/buscar?tipo=all' });
    return out;
  }, [live]);
  const [tab, setTab] = useState('todo');
  const cur = tabs.find((t) => t.id === tab) ?? tabs[0];
  // Dos filas: tantas por fila como eligió la persona (4 si no eligió).
  const n = Number(useCols() ?? 4) * 2;
  return (
    <section id="novedades" className="section reveal" aria-label="Novedades">
      <div className="section-head">
        <div>
          <p className="eyebrow">{eyebrow}</p>
          <h2 className="h2">{title}</h2>
        </div>
        <ColsPicker />
      </div>
      <div className="chips news-tipos" role="group" aria-label="Por tipo" style={{ marginBottom: 16 }}>
        {tabs.map((t) => (
          <button key={t.id} type="button" className="chip" aria-pressed={t.id === cur.id} onClick={() => setTab(t.id)}>{t.label}</button>
        ))}
      </div>
      <div className="grid-cards" key={cur.id}>
        {cur.list.slice(0, n).map((p, i) => (
          <PropertyCard key={p.id} p={p} index={i} />
        ))}
      </div>
      <div style={{ textAlign: 'center', marginTop: 18 }}>
        <Link className="btn btn-line" href={cur.href}>Ver {cur.id === 'todo' ? 'todas' : cur.label.toLowerCase()} →</Link>
      </div>
    </section>
  );
}
