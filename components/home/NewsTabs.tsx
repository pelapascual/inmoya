'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { PropertyCard } from '../PropertyCard';
import { ColsPicker } from '../ColsPicker';
import { useCols } from '@/lib/cols';
import { shelfGroups, type ShelfBy } from '@/lib/home-shelf';
import type { Prop } from '@/lib/types';

type Tab = { id: string; label: string; list: Prop[]; href: string };

/**
 * Una fila de la portada (Nuevos, Más vistos, Descubrí): la lista llega ya ordenada desde el servidor
 * y acá se arman las pestañas por tipo. Muestra dos filas de tarjetas.
 */
export function NewsTabs({ id = 'novedades', eyebrow, title, list, sort = 'new', extras, allLabel = 'Todas', note, by = 'tipo', base = 'tipo=all', className = '' }: {
  /** Clase extra para la sección (por ejemplo, el fondo propio de los temporarios). */
  className?: string;
  /** Búsqueda de "Ver todas" (por ejemplo op=temporario para la fila de temporarios). */
  base?: string;
  by?: ShelfBy; id?: string; eyebrow?: string; title: string; list: Prop[]; sort?: string; extras?: boolean; allLabel?: string; note?: string;
}) {
  const tabs = useMemo<Tab[]>(() => {
    const s = sort ? `&sort=${sort}` : '';
    const out: Tab[] = [{ id: 'todo', label: allLabel, list, href: `/buscar?${base}${s}` }];
    for (const g of shelfGroups(list, by, sort, base)) {
      const l = list.filter(g.test);
      if (l.length) out.push({ id: g.id, label: g.label, list: l, href: g.href });
    }
    if (extras) {
      const bajas = list.filter((p) => p.drop > 0).sort((a, b) => b.drop / b.price - a.drop / a.price);
      if (bajas.length) out.push({ id: 'bajas', label: 'Bajaron de precio', list: bajas, href: '/buscar?tipo=all&ex=drop&sort=baja' });
      const cred = list.filter((p) => p.credito && p.op === 'venta');
      if (cred.length) out.push({ id: 'credito', label: 'Apto crédito', list: cred, href: '/buscar?tipo=all&ex=credito' });
    }
    return out;
  }, [list, sort, extras, allLabel, by, base]);
  const [tab, setTab] = useState('todo');
  const cur = tabs.find((t) => t.id === tab) ?? tabs[0];
  // Dos filas: tantas por fila como eligió la persona (4 si no eligió).
  const n = Number(useCols() ?? 4) * 2;
  return (
    <section id={id} className={`section reveal ${className}`.trim()} aria-label={title}>
      <div className="section-head">
        <div>
          {eyebrow && <p className="eyebrow">{eyebrow}</p>}
          <h2 className="h2">{title}</h2>
          {note && <p className="small" style={{ margin: '4px 0 0' }}>{note}</p>}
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
        <Link className="btn btn-line" href={cur.href}>{cur.id === 'todo' ? 'Ver todas' : by === 'inmo' ? `Ver todo de ${cur.label}` : by === 'zona' ? `Ver todo en ${cur.label}` : `Ver ${cur.label.toLowerCase()}`} →</Link>
      </div>
    </section>
  );
}
