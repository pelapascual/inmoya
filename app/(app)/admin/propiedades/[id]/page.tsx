import Link from 'next/link';
import { ConfirmDelete } from '@/components/app/ConfirmDelete';
import { adminBorrarPropiedad } from '@/lib/server/actions/panel';
import { notFound } from 'next/navigation';
import { ListingForm } from '@/components/app/ListingForm';
import { db } from '@/lib/server/db';
import { geoNow } from '@/lib/server/geo-state';
import { PUBLIC_OFFSET, parseJSON, type ListingRow } from '@/lib/server/listings';
import { viewAs } from '@/lib/server/actions/admin';
import { STATUS_LABEL, kindLabel } from '@/lib/plans';
import type { MediaLink } from '@/lib/types';

type Edit = { author: string | null; fields: string; ts: number; by_admin: number };

const origen = (s: string) => (s === 'manual' ? 'cargada a mano' : `importada (${s})`);
const fecha = (t: number) => new Date(t).toLocaleString('es-AR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'America/Argentina/Mendoza' });

// El super admin edita cualquier propiedad del sitio, sea de una inmobiliaria, de un dueño directo o importada.
export default async function AdminEditarPropiedad({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string }> }) {
  const id = Number((await params).id);
  const { ok } = await searchParams;
  const l = db().prepare('SELECT * FROM listings WHERE id = ?').get(id) as ListingRow | undefined;
  if (!l) notFound();
  const b = db().prepare('SELECT id, name, kind, instagram FROM businesses WHERE id = ?').get(l.business_id) as { id: number; name: string; kind: string; instagram: string | null };
  const edits = db().prepare('SELECT author, fields, ts, by_admin FROM listing_edits WHERE listing_id = ? ORDER BY ts DESC LIMIT 8').all(l.id) as unknown as Edit[];
  const gv = geoNow();
  const pid = PUBLIC_OFFSET + l.id;
  const live = ['activa', 'reservada'].includes(l.status);
  return (
    <>
      <div className="ap-head">
        <div>
          <Link href="/admin/publicado?ver=propiedades" className="small">← Todo lo publicado</Link>
          <h1>✏️ {l.title || 'Editar propiedad'}</h1>
          <p>
            INY-{1000 + pid} · La publica <b>{b.name}</b> ({kindLabel(b.kind).toLowerCase()}) · {origen(l.source)} · Estado: <b>{STATUS_LABEL[l.status] ?? l.status}</b>
            {l.reject_reason ? ` · Motivo: ${l.reject_reason}` : ''}
          </p>
        </div>
        <div className="row" style={{ flexWrap: 'wrap' }}>
          {live && <a href={`/propiedad/${pid}`} target="_blank" rel="noopener noreferrer" className="btn btn-line">Ver en el sitio</a>}
          <a href={`/acm/${l.id}`} target="_blank" rel="noopener" className="btn btn-line">📄 Asistente de tasación</a>
          <form action={viewAs}><input type="hidden" name="id" value={b.id} /><button className="btn btn-line" title="Entra a su panel como si fueras el negocio">Entrar a su panel</button></form>
        </div>
      </div>
      {ok && <div className="okmsg" role="status">¡Listo! Guardamos los cambios. Quedan registrados a tu nombre en el historial de abajo.</div>}
      <ListingForm admin offZones={gv.offZones} offBarrios={gv.offBarrios}
        bizInstagram={b.instagram}
        bizName={b.name}
        init={{
          id: l.id, op: l.op, tipo: l.tipo, title: l.title ?? '', zona: l.zona, barrio: l.barrio ?? '', calle: l.calle ?? '', price: l.price, currency: l.currency,
          exp: l.exp, m2: l.m2, m2t: l.m2t, amb: l.amb, dorms: l.dorms, baths: l.baths, cochera: l.cochera, antig: l.antig, piso: l.piso, lat: l.lat ?? null, lon: l.lon ?? null,
          calef: l.calef ?? '', orient: l.orient ?? '', description: l.description ?? '', feats: parseJSON<Record<string, boolean>>(l.feats, {}),
          photos: parseJSON<string[]>(l.photos, []), media: parseJSON<MediaLink[]>(l.media, []), instagram: l.instagram ?? '', status: l.status, source: l.source,
          attrs: parseJSON<Record<string, string | number | boolean>>(l.attrs ?? null, {}),
        }}
      />
      <form action={adminBorrarPropiedad} className="del-zone">
        <input type="hidden" name="id" value={l.id} />
        <span className="small muted">¿Ya no la querés en inmoya? Si solo es por un tiempo, mejor pausala.</span>
        <ConfirmDelete label="Borrar esta propiedad" ask="¿Borrarla para siempre, con fotos? No se puede deshacer." small={false} />
      </form>
      <section className="card" style={{ marginTop: 16 }}>
        <h2>Cambios del equipo de inmoya</h2>
        {!edits.length && <p className="small muted" style={{ margin: 0 }}>Todavía nadie del equipo la editó.</p>}
        {edits.map((e, i) => {
          const f = parseJSON<string[]>(e.fields, []);
          return (
            <p key={i} className="small" style={{ margin: '4px 0' }}>
              <b>{fecha(e.ts)}</b> · {e.author ?? 'Super admin'}{e.by_admin ? '' : ' (negocio)'} · {f.length ? `cambió ${f.join(', ')}` : 'guardó sin cambios'}
            </p>
          );
        })}
      </section>
    </>
  );
}
