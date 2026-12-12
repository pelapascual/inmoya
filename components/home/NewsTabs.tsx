'use client';
import { useState } from 'react';
import { PROPS } from '@/lib/data';
import { Seg } from '../Seg';
import { PropertyCard } from '../PropertyCard';

type Tab = 'nuevas' | 'bajas' | 'credito';
const LISTS: Record<Tab, typeof PROPS> = {
  nuevas: PROPS.filter((p) => p.tipo === 'Casa' || p.tipo === 'Depto' || p.tipo === 'PH').sort((a, b) => a.days - b.days).slice(0, 4),
  bajas: PROPS.filter((p) => p.drop > 0).sort((a, b) => b.drop / b.price - a.drop / a.price).slice(0, 4),
  credito: PROPS.filter((p) => p.credito && p.op === 'venta').sort((a, b) => a.price - b.price).slice(0, 4),
};

export function NewsTabs({ eyebrow = 'Al día', title = 'Lo nuevo de esta semana' }: { eyebrow?: string; title?: string }) {
  const [tab, setTab] = useState<Tab>('nuevas');
  return (
    <section id="novedades" className="section reveal" aria-label="Novedades">
      <div className="section-head">
        <div>
          <p className="eyebrow">{eyebrow}</p>
          <h2 className="h2">{title}</h2>
        </div>
        <Seg label="Novedades" options={[['nuevas', 'Recién publicadas'], ['bajas', 'Bajaron de precio'], ['credito', 'Apto crédito']]} value={tab} onChange={setTab} />
      </div>
      <div className="grid-cards" key={tab}>
        {LISTS[tab].map((p, i) => (
          <PropertyCard key={p.id} p={p} index={i} />
        ))}
      </div>
    </section>
  );
}
