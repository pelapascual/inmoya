import Link from 'next/link';
import { notFound } from 'next/navigation';
import { geoNow } from '@/lib/server/geo-state';
import { ListingForm } from '@/components/app/ListingForm';
import { requireBusiness } from '@/lib/server/auth';
import { db } from '@/lib/server/db';
import { parseJSON, qualityTips, type ListingRow } from '@/lib/server/listings';
import { STATUS_LABEL } from '@/lib/plans';
import type { MediaLink } from '@/lib/types';

export default async function Editar({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ importada?: string }> }) {
  const imp = (await searchParams).importada;
  const { biz } = await requireBusiness();
  const l = db().prepare('SELECT * FROM listings WHERE id = ? AND business_id = ?').get(Number((await params).id), biz.id) as ListingRow | undefined;
  if (!l) notFound();
  const tips = qualityTips(l);
  const gv = geoNow();
  return (
    <>
      <div className="ap-head">
        <div>
          <Link href="/panel" className="small">← Propiedades</Link>
          <h1>{l.title || 'Editar propiedad'}</h1>
          <p>Estado: <b>{STATUS_LABEL[l.status]}</b>{l.reject_reason ? ` · Motivo: ${l.reject_reason}` : ''}{tips.length ? ` · Para mejorarla: ${tips.join(', ').toLowerCase()}.` : ''}</p>
        </div>
        <div className="row" style={{ flexWrap: 'wrap' }}>
          <Link href={`/panel/propiedades/${l.id}/posteo`} className="btn btn-mint">Crear posteo para Instagram</Link>
          <Link href={`/panel/estadisticas?p=${l.id}`} className="btn btn-line">Ver sus estadísticas</Link>
        </div>
      </div>
      {imp && parseJSON<string[]>(l.photos, []).length > 0 && (
        <div className="notice wm-notice" role="status">
          <b>Revisá las fotos:</b> las que vienen de otros portales a veces traen la marca de agua de ese portal (su logo encima). No la sacamos, porque es de ellos. Si alguna la tiene, cambiala por tu foto original. Y si querés proteger las tuyas, prendé tu propia marca en <Link href="/panel/negocio">Mi negocio</Link>.
        </div>
      )}
      <ListingForm offZones={gv.offZones} offBarrios={gv.offBarrios} regions={gv.regions.map((r) => r.slug)}
        bizInstagram={biz.instagram}
        bizName={biz.name}
        init={{
          id: l.id, op: l.op, tipo: l.tipo, title: l.title ?? '', zona: l.zona, barrio: l.barrio ?? '', calle: l.calle ?? '', price: l.price, currency: l.currency,
          exp: l.exp, m2: l.m2, m2t: l.m2t, amb: l.amb, dorms: l.dorms, baths: l.baths, cochera: l.cochera, antig: l.antig, piso: l.piso,
          calef: l.calef ?? '', orient: l.orient ?? '', description: l.description ?? '', feats: parseJSON<Record<string, boolean>>(l.feats, {}),
          photos: parseJSON<string[]>(l.photos, []), media: parseJSON<MediaLink[]>(l.media, []), instagram: l.instagram ?? '', status: l.status, source: l.source,
          attrs: parseJSON<Record<string, string | number | boolean>>(l.attrs ?? null, {}),
        }}
      />
    </>
  );
}
