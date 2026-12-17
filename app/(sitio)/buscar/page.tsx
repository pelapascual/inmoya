import type { Metadata } from 'next';
import { Suspense } from 'react';
import { connection } from 'next/server';
import { SearchApp } from '@/components/search/SearchApp';
import { geoNow } from '@/lib/server/geo-state';
import { db, now } from '@/lib/server/db';
import { dolarDelDia } from '@/lib/server/ahora';

export const metadata: Metadata = {
  title: 'Propiedades en venta y alquiler en Gran Mendoza',
  description: 'Buscá casas, departamentos y PH en Ciudad, Godoy Cruz, Guaymallén, Las Heras, Maipú, Chacras y Luján. Precio del m² comparado con el barrio.',
  // Cada combinación de filtros apunta al buscador "limpio"; las búsquedas por zona y tipo tienen su propia página (/venta/..., /alquiler/...).
  alternates: { canonical: '/buscar' },
};

export default async function BuscarPage() {
  await connection();
  const geo = geoNow();
  // "Más vistas": fichas abiertas en los últimos 30 días (lo mismo que la fila "Lo más visto" de la portada).
  const rows = db().prepare("SELECT prop_id, COUNT(*) n FROM events WHERE type = 'ficha_view' AND ts > ? AND prop_id IS NOT NULL GROUP BY prop_id").all(now() - 30 * 864e5) as { prop_id: number; n: number }[];
  const views = Object.fromEntries(rows.map((r) => [r.prop_id, r.n]));
  // Dólar del día para pasar precios de una moneda a la otra (si no llega, se usa el de referencia).
  const dolar = await dolarDelDia();
  return (
    <Suspense>
      <SearchApp geo={geo} views={views} dolar={dolar?.valor} />
    </Suspense>
  );
}
