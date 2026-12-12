import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { ServiciosSection } from '@/components/home/Sections';
import { getHomeContent } from '@/lib/server/home-content';

export const metadata: Metadata = {
  title: 'Servicios para después de encontrar casa',
  description: 'Crédito hipotecario, garantía de alquiler, tasación, mudanzas, escribanía y reformas en Mendoza, más un simulador de cuota.',
  alternates: { canonical: '/servicios' },
};

export default async function Page() {
  await connection();
  const h = getHomeContent();
  if (!h.servicios.show) notFound();
  return (
    <main className="wrap" style={{ paddingTop: 12 }}>
      <ServiciosSection s={h.servicios} />
    </main>
  );
}
