'use client';
// "Ordenar por" en las páginas de listado (/alquiler/casas, /venta/godoy-cruz...): lleva al buscador
// con los mismos filtros y el orden elegido. "Más cerca mío" pide la ubicación acá mismo, en el toque.
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useNearMe } from './NearMe';

export const SORT_OPTS: [string, string][] = [
  ['rel', 'Relevancia (sin pagos)'],
  ['cerca', 'Más cerca mío'],
  ['new', 'Más nuevas'],
  ['asc', 'Menor precio'],
  ['desc', 'Mayor precio'],
  ['m2', 'Mejor precio por m²'],
  ['sup', 'Más grandes (m²)'],
  ['baja', 'Bajaron de precio'],
];

export function SortLinks({ href }: { href: string }) {
  const router = useRouter();
  const near = useNearMe();
  const [v, setV] = useState('rel');
  const go = (sort: string) => router.push(href + (sort === 'rel' ? '' : (href.includes('?') ? '&' : '?') + 'sort=' + sort));
  return (
    <div className="row" style={{ alignItems: 'center', gap: 10 }}>
      <label htmlFor="sort-l" className="small">Ordenar por</label>
      <select
        id="sort-l"
        className="select"
        value={v}
        onChange={(e) => {
          const s = e.target.value;
          setV(s);
          if (s === 'cerca' && !near.origin) near.ask([], () => go(s));
          else go(s);
        }}
      >
        {SORT_OPTS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
      </select>
      {near.state === 'asking' && <span className="small">Buscando dónde estás…</span>}
    </div>
  );
}
