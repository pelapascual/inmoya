import type { Metadata } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import { PropertyCard } from '@/components/PropertyCard';
import { weekData } from '@/lib/server/weekly';
import type { Prop } from '@/lib/types';

export const metadata: Metadata = {
  title: 'Lo nuevo de la semana',
  description: 'Las propiedades que se sumaron esta semana, las que bajaron de precio y las más vistas en inmoya.',
  alternates: { canonical: '/semana' },
};

function Block({ title, note, list }: { title: string; note?: string; list: Prop[] }) {
  if (!list.length) return null;
  return (
    <section className="section">
      <h2 className="h2" style={{ marginBottom: 4 }}>{title}</h2>
      {note && <p className="muted" style={{ marginTop: 0 }}>{note}</p>}
      <div className="grid-cards">{list.map((p, i) => <PropertyCard key={p.id} p={p} index={i} />)}</div>
    </section>
  );
}

export default async function Semana() {
  await connection();
  const d = weekData();
  return (
    <main className="wrap">
      <p className="eyebrow" style={{ marginTop: 18 }}>Resumen semanal</p>
      <h1 className="display" style={{ margin: '4px 0 6px' }}>Lo nuevo de la semana</h1>
      <p className="lead" style={{ marginTop: 0 }}>{d.nuevas.length ? `${d.nuevas.length} ${d.nuevas.length === 1 ? 'propiedad nueva' : 'propiedades nuevas'} en los últimos 7 días` : 'Esta semana no entraron propiedades nuevas'}{d.bajas.length ? `, y ${d.bajas.length} bajaron de precio.` : '.'}</p>
      <Block title="Se sumaron esta semana" list={d.nuevas.slice(0, 12)} />
      <Block title="Bajaron de precio" list={d.bajas.slice(0, 8)} />
      <Block title="Las más vistas" note="Las fichas más abiertas en los últimos 7 días." list={d.masVistas} />
      <section className="section" style={{ textAlign: 'center' }}>
        <p>¿Querés que te avisemos cuando entre lo que buscás?</p>
        <Link href="/buscar" className="btn btn-primary">Armar mi alerta en el buscador</Link>
      </section>
    </main>
  );
}
