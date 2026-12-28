import Link from 'next/link';
import { zonesOf } from '@/lib/data';
import { landingPath, zoneSeoName } from '@/lib/seo';
import type { Op, Tipo } from '@/lib/types';

// Búsquedas populares al pie de todas las páginas: le muestran a Google (y a la gente) todas las zonas y tipos.
const COLS: { title: string; op: Op; tipo?: Tipo }[] = [
  { title: 'Casas en venta', op: 'venta', tipo: 'Casa' },
  { title: 'Departamentos en venta', op: 'venta', tipo: 'Depto' },
  { title: 'Alquiler de casas', op: 'alquiler', tipo: 'Casa' },
  { title: 'Alquiler de departamentos', op: 'alquiler', tipo: 'Depto' },
  { title: 'Terrenos y lotes', op: 'venta', tipo: 'Terreno' },
];

export function PopularLinks() {
  return (
    <div className="wrap">
    <nav aria-label="Búsquedas populares" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '18px 24px', padding: '28px 0 8px', fontSize: 13.5 }}>
      {COLS.map((c) => (
        <div key={c.title}>
          <Link href={landingPath({ op: c.op, tipo: c.tipo })} style={{ fontWeight: 700, display: 'block', marginBottom: 6, textDecoration: 'none' }}>{c.title} en Mendoza</Link>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, lineHeight: 1.8 }}>
            {zonesOf().map((z) => (
              <li key={z.id}>
                <Link href={landingPath({ op: c.op, tipo: c.tipo, zona: z.id })} style={{ opacity: 0.8, textDecoration: 'none' }}>{zoneSeoName(z.id)}</Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
    </div>
  );
}
