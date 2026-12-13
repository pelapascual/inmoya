import Link from 'next/link';
import { peopleOf, requireGestion, unitsOf } from '@/lib/server/gestion';
import { ContractForm } from '@/components/gestion/ContractForm';

export const metadata = { title: 'Nuevo contrato' };

const ERR: Record<string, string> = {
  'faltan-datos': 'Faltan datos: revisá la fecha de inicio, la duración o el fin, y el monto del alquiler.',
  'falta-propiedad': 'Elegí la propiedad.',
};

export default async function Nuevo({ searchParams }: { searchParams: Promise<{ unit?: string; ok?: string }> }) {
  const sp = await searchParams;
  const { biz } = await requireGestion();
  const units = unitsOf(biz.id);
  return (
    <>
      <div className="ap-head"><div><h1>Nuevo contrato</h1><p>Con esto te armamos las cuotas de cada mes y los avisos de aumento y de fin de contrato.</p></div></div>
      {sp.ok && ERR[sp.ok] && <div className="err" role="alert">{ERR[sp.ok]}</div>}
      {!units.length ? (
        <section className="card"><p style={{ margin: 0 }}>Primero cargá la propiedad que vas a alquilar.</p><div><Link href="/gestion/propiedades?nueva=1" className="btn btn-primary">Cargar propiedad</Link></div></section>
      ) : (
        <ContractForm units={units} people={peopleOf(biz.id)} unit={Number(sp.unit) || undefined} />
      )}
    </>
  );
}
