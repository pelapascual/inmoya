import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { ZONES } from '@/lib/data';
import { regionName } from '@/lib/geo';
import { geoNow } from '@/lib/server/geo-state';
import { BarrioGuia } from '@/components/BarrioGuia';
import type { ZoneId } from '@/lib/types';

type P = { params: Promise<{ zona: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { zona } = await params;
  const z = ZONES.find((x) => x.id === zona);
  if (!z) return {};
  return {
    title: `Vivir en ${z.name}, ${regionName(z.region)}: guía del barrio`,
    description: `Cómo es vivir en ${z.name}: ${z.blurb} Precios del m², qué hay cerca y las propiedades en venta y alquiler.`,
    alternates: { canonical: `/barrios/${z.id}` },
  };
}

export default async function Page({ params }: P) {
  await connection();
  const id = (await params).zona;
  if (!ZONES.some((x) => x.id === id) || geoNow().offZones.includes(id)) notFound();
  return <BarrioGuia id={id as ZoneId} />;
}
