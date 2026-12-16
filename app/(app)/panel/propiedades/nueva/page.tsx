import { opFrom } from '@/lib/temporario';
import Link from 'next/link';
import { geoNow } from '@/lib/server/geo-state';
import type { ListingInit } from '@/components/app/ListingForm';
import { FromInstagram } from '@/components/app/FromInstagram';
import { requireBusiness } from '@/lib/server/auth';
import { parseJSON } from '@/lib/server/listings';

export default async function Nueva({ searchParams }: { searchParams: Promise<{ op?: string }> }) {
  const { biz } = await requireBusiness();
  const op = opFrom((await searchParams).op);
  const zones = parseJSON<string[]>(biz.zones, []);
  const init: ListingInit = {
    op, tipo: 'Casa', title: '', zona: zones[0] ?? '', barrio: '', calle: '', price: 0, currency: op === 'venta' ? 'USD' : 'ARS', exp: 0, m2: 0, m2t: 0, amb: 3,
    dorms: 2, baths: 1, cochera: 0, antig: 0, piso: 0, calef: 'Gas natural', orient: '', description: '', feats: {}, photos: [], media: [], instagram: '',
  };
  const gv = geoNow();
  return (
    <>
      <div className="ap-head"><div><Link href="/panel" className="small">← Propiedades</Link><h1>Cargar propiedad</h1></div></div>
      <FromInstagram offZones={gv.offZones} offBarrios={gv.offBarrios} regions={gv.regions.map((r) => r.slug)} init={init} bizInstagram={biz.instagram} bizName={biz.name} />
    </>
  );
}
