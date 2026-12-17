import Link from 'next/link';
import { peopleOf, requireGestion, unitsOf } from '@/lib/server/gestion';
import { ContractForm, type FromListing } from '@/components/gestion/ContractForm';
import { db } from '@/lib/server/db';

export const metadata = { title: 'Nuevo contrato' };

const ERR: Record<string, string> = {
  'faltan-datos': 'Faltan datos: revisá la fecha de inicio, la duración o el fin, y el monto del alquiler.',
  'falta-propiedad': 'Elegí la propiedad.',
};

export default async function Nuevo({ searchParams }: { searchParams: Promise<{ unit?: string; ok?: string; listing?: string; antes?: string }> }) {
  const sp = await searchParams;
  const { biz } = await requireGestion();
  const units = unitsOf(biz.id);
  // Viene de un aviso que se acaba de alquilar: propiedad, consultas y precio ya cargados.
  let from: FromListing | undefined;
  const l = Number(sp.listing) ? (db().prepare('SELECT id, title, tipo, calle, barrio, price, currency FROM listings WHERE id = ? AND business_id = ?').get(Number(sp.listing), biz.id) as { id: number; title: string | null; tipo: string; calle: string | null; barrio: string | null; price: number; currency: string } | undefined) : undefined;
  if (l) {
    const u = db().prepare('SELECT id FROM g_units WHERE business_id = ? AND listing_id = ?').get(biz.id, l.id) as { id: number } | undefined;
    const leads = db().prepare("SELECT id, name, contact FROM leads WHERE business_id = ? AND listing_id = ? ORDER BY CASE status WHEN 'respondida' THEN 0 WHEN 'nueva' THEN 1 ELSE 2 END, ts DESC LIMIT 20").all(biz.id, l.id) as { id: number; name: string; contact: string }[];
    from = { id: l.id, name: l.title || `${l.tipo} ${l.calle || l.barrio || ''}`.trim(), unit: u?.id ?? null, rent: l.price, currency: l.currency, leads };
  }
  return (
    <>
      <div className="ap-head"><div><h1>{sp.antes ? 'Pasar una administración de antes' : 'Nuevo contrato'}</h1><p>{from ? `Del aviso "${from.name}": revisá los datos, completá las fechas y listo.` : sp.antes ? 'Cargá el contrato como está hoy y desde cuándo lo administrás: armamos las cuotas desde ese mes, con su historial.' : 'Con esto te armamos las cuotas de cada mes y los avisos de aumento y de fin de contrato.'}</p></div></div>
      {sp.ok && ERR[sp.ok] && <div className="err" role="alert">{ERR[sp.ok]}</div>}
      {!units.length && !from ? (
        <section className="card"><p style={{ margin: 0 }}>Primero cargá la propiedad que vas a alquilar.</p><div><Link href="/gestion/propiedades?nueva=1" className="btn btn-primary">Cargar propiedad</Link></div></section>
      ) : (
        <ContractForm units={units} people={peopleOf(biz.id)} unit={Number(sp.unit) || undefined} from={from} before={!!sp.antes} />
      )}
    </>
  );
}
