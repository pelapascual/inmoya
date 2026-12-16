import Link from 'next/link';
import { db } from '@/lib/server/db';
import { moderateSiteReview, replySiteReview } from '@/lib/server/actions/opiniones';
import { didOf } from '@/lib/opiniones';

type R = { id: number; stars: number; name: string; contact: string | null; did: string; place: string | null; text: string; status: string; reply: string | null; ts: number; user_id: number | null; email: string | null };
const PILL: Record<string, string> = { pendiente: 'pill w', publicada: 'pill', oculta: 'pill b' };

/** Opiniones de inmoya (del sitio). Las de cada propiedad están en Reseñas. */
export default async function OpinionesAdmin({ searchParams }: { searchParams: Promise<{ v?: string }> }) {
  const v = (await searchParams).v ?? 'pendiente';
  const rows = db().prepare(
    `SELECT r.*, u.email FROM site_reviews r LEFT JOIN users u ON u.id = r.user_id
     ${v === 'todas' ? '' : 'WHERE r.status = ?'} ORDER BY r.ts DESC LIMIT 300`,
  ).all(...(v === 'todas' ? [] : [v])) as unknown as R[];
  const n = db().prepare('SELECT status, COUNT(*) n FROM site_reviews GROUP BY status').all() as { status: string; n: number }[];
  const cnt = (s: string) => n.find((x) => x.status === s)?.n ?? 0;
  return (
    <>
      <div className="ap-head"><div><h1>Opiniones de inmoya</h1>
        <p>Lo que la gente opina del sitio y del servicio (no de una propiedad: esas están en <Link href="/admin/resenas">Reseñas</Link>). Entran pendientes y salen en la portada y en <Link href="/opiniones" target="_blank">/opiniones</Link> cuando las publicás. Para que sean creíbles, publicá también las críticas: ocultá solo insultos, datos personales o publicidad.</p>
      </div></div>
      <nav className="chips" style={{ marginBottom: 12 }}>
        {[['pendiente', 'Para revisar'], ['publicada', 'Publicadas'], ['oculta', 'Ocultas'], ['todas', 'Todas']].map(([id, l]) => (
          <Link key={id} href={`/admin/opiniones?v=${id}`} className="chip" aria-pressed={v === id}>{l}{id !== 'todas' ? ` (${cnt(id)})` : ''}</Link>
        ))}
      </nav>
      <section className="card">
        {!rows.length ? <p className="small muted" style={{ margin: 0 }}>No hay opiniones acá.</p> : (
          <div className="tbl-wrap"><table className="tbl">
            <thead><tr><th>Opinión</th><th>Qué hizo</th><th>Estado</th><th></th></tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.id}>
                <td style={{ maxWidth: 460 }}>
                  <b style={{ color: '#e0a100' }}>{'★'.repeat(r.stars)}</b><span className="muted">{'★'.repeat(5 - r.stars)}</span> <b>{r.name}</b>{r.place ? <span className="muted"> · {r.place}</span> : null}
                  <div className="small" style={{ whiteSpace: 'pre-line' }}>{r.text}</div>
                  <div className="tiny muted">{new Date(r.ts).toLocaleString('es-AR')} · contacto: {r.contact}{r.user_id ? ` · con cuenta (${r.email})` : ' · sin cuenta'}</div>
                  <form action={replySiteReview} className="row" style={{ gap: 4, marginTop: 6 }}>
                    <input type="hidden" name="id" value={r.id} />
                    <input className="inp" name="reply" defaultValue={r.reply ?? ''} maxLength={600} placeholder="Respuesta de inmoya (opcional, se publica debajo)" style={{ flex: 1, minWidth: 180 }} />
                    <button className="btn sm btn-line">Guardar respuesta</button>
                  </form>
                </td>
                <td className="small">{didOf(r.did).icon} {didOf(r.did).label}</td>
                <td><span className={PILL[r.status]}>{r.status}</span></td>
                <td>
                  <form action={moderateSiteReview} className="row" style={{ gap: 4, flexWrap: 'nowrap' }}>
                    <input type="hidden" name="id" value={r.id} />
                    {r.status !== 'publicada' && <button className="btn sm btn-primary" name="to" value="publicada">Publicar</button>}
                    {r.status !== 'oculta' && <button className="btn sm btn-line" name="to" value="oculta">Ocultar</button>}
                    <button className="btn sm btn-line" name="to" value="borrar">Borrar</button>
                  </form>
                </td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </section>
    </>
  );
}
