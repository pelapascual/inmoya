import type { Metadata } from 'next';
import Link from 'next/link';
import { PropertyCard } from '@/components/PropertyCard';
import { propById } from '@/lib/data';
import { publicPropById } from '@/lib/server/listings';
import type { Prop } from '@/lib/types';

// Lista de propiedades que alguien compartió (por ejemplo sus favoritas).
export const metadata: Metadata = {
  title: 'Propiedades que te compartieron',
  robots: { index: false },
  openGraph: { siteName: 'inmoya', title: 'Te compartieron estas propiedades', description: 'Mirá la lista en inmoya.', images: [{ url: '/og/sitio', width: 1200, height: 630 }] },
};

export default async function Lista({ searchParams }: { searchParams: Promise<{ ids?: string }> }) {
  const ids = ((await searchParams).ids || '').split(',').map((x) => parseInt(x, 10)).filter((n) => n > 0).slice(0, 60);
  const props = ids.map((id) => propById(id) ?? publicPropById(id)).filter(Boolean) as Prop[];
  return (
    <main className="wrap" style={{ paddingTop: 24, paddingBottom: 48 }}>
      <h1 className="display" style={{ margin: '0 0 6px', fontSize: 'clamp(26px, 3vw, 36px)' }}>Te compartieron {props.length === 1 ? 'esta propiedad' : `estas ${props.length} propiedades`}</h1>
      <p className="muted" style={{ margin: '0 0 20px' }}>Tocá el corazón para guardarlas en tus favoritas y te avisamos si bajan de precio.</p>
      {props.length ? (
        <div className="grid-cards">{props.map((p, i) => <PropertyCard key={p.id} p={p} index={i} />)}</div>
      ) : (
        <p>Estas propiedades ya no están publicadas. <Link href="/buscar">Ir al buscador</Link></p>
      )}
    </main>
  );
}
