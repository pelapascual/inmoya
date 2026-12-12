import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { InmosSection } from '@/components/home/Sections';
import { getHomeContent } from '@/lib/server/home-content';

export const metadata: Metadata = {
  title: 'Para inmobiliarias: planes y precios',
  description: 'Publicá todas tus propiedades en inmoya desde $ 3.000 por aviso. Planes para inmobiliarias y corredores de Mendoza.',
  alternates: { canonical: '/para-inmobiliarias' },
};

export default async function Page() {
  await connection();
  const h = getHomeContent();
  if (!h.inmos.show) notFound();
  return (
    <main className="wrap" style={{ paddingTop: 12, paddingBottom: 24 }}>
      <InmosSection i={h.inmos} />
    </main>
  );
}
