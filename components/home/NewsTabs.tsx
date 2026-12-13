'use client';
import { useState } from 'react';
import { PROPS } from '@/lib/data';
import { Seg } from '../Seg';
import { PropertyCard } from '../PropertyCard';
import { ColsPicker } from '../ColsPicker';
import { useCols } from '@/lib/cols';

type Tab = 'nuevas' | 'bajas' | 'credito';
const LISTS: Record<Tab, typeof PROPS> = {
  nuevas: PROPS.filter((p) => p.tipo === 'Casa' || p.tipo === 'Depto' || p.tipo === 'PH').sort((a, b) => a.days - b.days).slice(0, 5),
  bajas: PROPS.filter((p) => p.drop > 0).sort((a, b) => b.drop / b.price - a.drop / a.price).slice(0, 5),
  credito: PROPS.filter((p) => p.credito && p.op === 'venta').sort((a, b) => a.price - b.price).slice(0, 5),
};

export function NewsTabs({ eyebrow = 'Al día', title = 'Lo nuevo de esta semana' }: { eyebrow?: string; title?: string }) {
  const [tab, setTab] = useState<Tab>('nuevas');
  // Una fila justa: tantas como la persona eligió por fila (4 si no eligió).
  const n = Number(useCols() ?? 4);
  return (
    <section id="novedades" className="section reveal" aria-label="Novedades">
      <div className="section-head">
        <div>
          <p className="eyebrow">{eyebrow}</p>
          <h2 className="h2">{title}</h2>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}>
          <Seg label="Novedades" options={[['nuevas', 'Recién publicadas'], ['bajas', 'Bajaron de precio'], ['credito', 'Apto crédito']]} value={tab} onChange={setTab} />
          <ColsPicker />
        </div>
      </div>
      <div className="grid-cards" key={tab}>
        {LISTS[tab].slice(0, n).map((p, i) => (
          <PropertyCard key={p.id} p={p} index={i} />
        ))}
      </div>
    </section>
  );
}
