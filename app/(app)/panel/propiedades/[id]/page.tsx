import { reportPath } from '@/lib/server/report';
import { ConfirmDelete } from '@/components/app/ConfirmDelete';
import { borrarPropiedad } from '@/lib/server/actions/panel';
import { SITE } from '@/lib/server/mail';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { geoNow } from '@/lib/server/geo-state';
import { ListingForm } from '@/components/app/ListingForm';
import { requireBusiness } from '@/lib/server/auth';
import { db } from '@/lib/server/db';
import { parseJSON, qualityTips, type ListingRow } from '@/lib/server/listings';
import { STATUS_LABEL } from '@/lib/plans';
import type { MediaLink } from '@/lib/types';
import type { PhotoMeta } from '@/lib/gallery';
import { heldPhoto } from '@/lib/server/actions/importar';

const FOTO_MSG: Record<string, string> = {
  cambiar: 'Listo: subimos tu foto original y la sumamos al aviso.',
  borrar: 'Listo: borramos esa foto.',
  usar: 'Listo: la foto pasó al aviso.',
  falta: 'Elegí la foto original antes de tocar "Subir original".',
  pesada: 'La foto pesa más de 20 MB.',
  mala: 'No pudimos leer esa imagen. Probá con otra (JPG, PNG o WebP).',
};

export default async function Editar({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ importada?: string; ok?: string; foto?: string }> }) {
  const sp0 = await searchParams;
  const imp = sp0.importada;
  const { biz } = await requireBusiness();
  const l = db().prepare('SELECT * FROM listings WHERE id = ? AND business_id = ?').get(Number((await params).id), biz.id) as ListingRow | undefined;
  if (!l) notFound();
  const tips = qualityTips(l);
  // Si el equipo de inmoya la editó, el negocio lo ve (con qué cambió).
  const ed = db().prepare('SELECT fields, ts FROM listing_edits WHERE listing_id = ? AND by_admin = 1 ORDER BY ts DESC LIMIT 1').get(l.id) as { fields: string; ts: number } | undefined;
  const held = parseJSON<{ u: string; from: string }[]>(l.photos_held ?? '[]', []);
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
          <a href={`/acm/${l.id}`} target="_blank" rel="noopener" className="btn btn-line" title="Análisis comparativo de mercado, para descargar en PDF">📄 Asistente de tasación</a>
          <a href={reportPath(l.id)} target="_blank" className="btn btn-line" title="Visitas y consultas del aviso, para mandarle al dueño">Informe para el dueño</a>
          <a href={`https://wa.me/?text=${encodeURIComponent(`Te paso cómo viene tu propiedad en inmoya (visitas, consultas y desde dónde la miran): ${SITE()}${reportPath(l.id)}`)}`} target="_blank" rel="noopener noreferrer" className="btn btn-line">Mandarlo por WhatsApp</a>
        </div>
      </div>
      {ed && (
        <div className="notice" role="status">
          El equipo de inmoya editó esta propiedad el {new Date(ed.ts).toLocaleDateString('es-AR', { day: 'numeric', month: 'long', timeZone: 'America/Argentina/Mendoza' })}
          {parseJSON<string[]>(ed.fields, []).length ? ` (cambió ${parseJSON<string[]>(ed.fields, []).join(', ')})` : ''}. Si algo no te cierra, escribinos.
        </div>
      )}
      {sp0.ok === 'gratis' && <div className="okmsg" role="status">¡Listo! Tu primer aviso es gratis y ya quedó {l.status === 'activa' ? 'publicado' : 'enviado a revisión'}.</div>}
      {sp0.foto && FOTO_MSG[sp0.foto] && <div className={['falta', 'pesada', 'mala'].includes(sp0.foto) ? 'err' : 'okmsg'} role="status">{FOTO_MSG[sp0.foto]}</div>}
      {held.length > 0 && (
        <section className="card held" aria-labelledby="held-t">
          <h2 id="held-t">{held.length === 1 ? '1 foto en pausa' : `${held.length} fotos en pausa`}: pueden tener la marca de agua de otro portal</h2>
          <p className="small" style={{ margin: 0 }}>
            Estas fotos las trajimos de <b>{[...new Set(held.map((h) => h.from))].join(', ')}</b>, que les pone su marca de agua. Por eso <b>no se publican</b> hasta que decidas qué hacer con cada una:
            subí tu foto original en su lugar o borrala. Si la revisaste y no tiene ninguna marca, podés usarla (es tu responsabilidad).
          </p>
          <div className="held-grid">
            {held.map((h, i) => (
              <div className="held-ph" key={h.u}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={h.u + '-800.webp'} alt={`Foto en pausa ${i + 1}`} />
                <form action={heldPhoto} className="held-up">
                  <input type="hidden" name="id" value={l.id} /><input type="hidden" name="u" value={h.u} /><input type="hidden" name="do" value="cambiar" />
                  <input type="file" name="file" accept="image/*" aria-label={`Foto original para reemplazar la ${i + 1}`} className="small" />
                  <button className="btn sm btn-primary">Subir original</button>
                </form>
                <div className="row" style={{ gap: 6 }}>
                  <form action={heldPhoto}><input type="hidden" name="id" value={l.id} /><input type="hidden" name="u" value={h.u} /><input type="hidden" name="do" value="borrar" /><button className="btn sm btn-line">Borrar</button></form>
                  <form action={heldPhoto}><input type="hidden" name="id" value={l.id} /><input type="hidden" name="u" value={h.u} /><input type="hidden" name="do" value="usar" /><button className="btn sm btn-line" title="Solo si la revisaste y no tiene ninguna marca de otro portal">No tiene marca, usarla</button></form>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
      {imp && !held.length && parseJSON<string[]>(l.photos, []).length > 0 && (
        <div className="notice wm-notice" role="status">
          <b>Revisá las fotos:</b> las que vienen de otros portales a veces traen la marca de agua de ese portal (su logo encima). No la sacamos, porque es de ellos, y lo que publicás es responsabilidad de tu negocio. Si alguna la tiene, cambiala por tu foto original. Las tuyas ya salen protegidas con tu logo abajo a la izquierda (lo cargás en <Link href="/panel/negocio">Mi negocio</Link>).
        </div>
      )}
      <ListingForm key={l.photos} offZones={gv.offZones} offBarrios={gv.offBarrios} regions={gv.regions.map((r) => r.slug)}
        bizInstagram={biz.instagram}
        bizName={biz.name}
        init={{
          id: l.id, op: l.op, tipo: l.tipo, title: l.title ?? '', zona: l.zona, barrio: l.barrio ?? '', calle: l.calle ?? '', price: l.price, currency: l.currency,
          exp: l.exp, m2: l.m2, m2t: l.m2t, amb: l.amb, dorms: l.dorms, baths: l.baths, cochera: l.cochera, antig: l.antig, piso: l.piso, lat: l.lat ?? null, lon: l.lon ?? null,
          calef: l.calef ?? '', orient: l.orient ?? '', description: l.description ?? '', feats: parseJSON<Record<string, boolean>>(l.feats, {}),
          photos: parseJSON<string[]>(l.photos, []), photoMeta: parseJSON<Record<string, PhotoMeta>>(l.photo_meta ?? null, {}), media: parseJSON<MediaLink[]>(l.media, []), instagram: l.instagram ?? '', status: l.status, source: l.source,
          attrs: parseJSON<Record<string, string | number | boolean>>(l.attrs ?? null, {}),
        }}
      />
      <form action={borrarPropiedad} className="del-zone">
        <input type="hidden" name="id" value={l.id} />
        <span className="small muted">¿Ya no la querés en inmoya? Si solo es por un tiempo, mejor pausala.</span>
        <ConfirmDelete label="Borrar esta propiedad" ask="¿Borrarla para siempre, con fotos? No se puede deshacer." small={false} />
      </form>
    </>
  );
}
