import type { Metadata } from 'next';
import { Suspense } from 'react';
import { connection } from 'next/server';
import { SearchApp } from '@/components/search/SearchApp';
import { geoNow } from '@/lib/server/geo-state';

export const metadata: Metadata = {
  title: 'Propiedades en venta y alquiler en Gran Mendoza',
  description: 'Buscá casas, departamentos y PH en Ciudad, Godoy Cruz, Guaymallén, Las Heras, Maipú, Chacras y Luján. Precio del m² comparado con el barrio.',
  // Cada combinación de filtros apunta al buscador "limpio"; las búsquedas por zona y tipo tienen su propia página (/venta/..., /alquiler/...).
  alternates: { canonical: '/buscar' },
};

export default async function BuscarPage() {
  await connection();
  const geo = geoNow();
  return (
    <Suspense>
      <SearchApp geo={geo} />
    </Suspense>
  );
}
