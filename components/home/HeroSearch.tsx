'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import Link from 'next/link';
import { Seg } from '../Seg';
import { IconSearch } from '../Icons';
import { filtersToQuery, freshFilters, parseNatural } from '@/lib/search';
import type { Op } from '@/lib/types';
import { track } from '@/lib/track';

const HINTS = ['casa 3 dorm en Godoy Cruz', 'depto en Ciudad hasta 900 mil pesos', 'casa con pileta en Chacras', 'PH con patio en Maipú'];

export function HeroSearch() {
  const router = useRouter();
  const [op, setOp] = useState<Op>('venta');
  const [q, setQ] = useState('');
  const go = (text: string) => {
    const { next, got } = parseNatural(text, freshFilters(op));
    const f = got.length ? next : { ...freshFilters(op), q: text.trim() };
    track('hero_search', { q: text, understood: got });
    router.push('/buscar' + filtersToQuery(f));
  };
  return (
    <>
      <form
        className="searchbox"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          go(q);
        }}
      >
        <Seg label="Operación" options={[['venta', 'Comprar'], ['alquiler', 'Alquilar']]} value={op} onChange={setOp} />
        <label htmlFor="q" className="sr-only">Qué buscás</label>
        <input id="q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Probá: casa 3 dorm en Godoy Cruz" autoComplete="off" />
        <button className="btn btn-primary" type="submit" style={{ minHeight: 48 }}>
          <IconSearch size={18} /> Buscar
        </button>
      </form>
      <div className="hero-links">
        <span>Escribilo como se lo dirías a alguien:</span>
        {HINTS.slice(0, 2).map((h) => (
          <a key={h} href="#" onClick={(e) => { e.preventDefault(); setQ(h); go(h); }} data-track="hero_hint">
            {h}
          </a>
        ))}
      </div>
      <div className="hero-links" style={{ marginTop: 8 }}>
        <span>¿No sabés por dónde empezar?</span>
        <Link href="/busca-tu-casa" data-track="hero_btc">Buscá tu casa según tu semana</Link>
      </div>
    </>
  );
}
