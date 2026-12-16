import Link from 'next/link';
import { db } from '@/lib/server/db';
import { moderateReview } from '@/lib/server/actions/resenas';
import { PUBLIC_OFFSET } from '@/lib/server/listings';

type R = { id: number; listing_id: number; stars: number; name: string; contact: string | null; text: string; status: string; reply: string | null; ts: number; title: string | null; biz: string };
const PILL: Record<string, string> = { pendiente: 'pill w', publicada: 'pill', oculta: 'pill b' };

export default async function Resenas({ searchParams }: { searchParams: Promise<{ v?: string }> }) {
  const v = (await searchParams).v ?? 'pendiente';
  const rows = db().prepare(
    `SELECT r.*, l.title, b.name biz FROM reviews r JOIN listings l ON l.id = r.listing_id JOIN businesses b ON b.id = r.business_id
     ${v === 'todas' ? '' : 'WHERE r.status = ?'} ORDER BY r.ts DESC LIMIT 200`,
  ).all(...(v === 'todas' ? [] : [v])) as unknown as R[];
  const n = db().prepare(`SELECT status, COUNT(*) n FROM reviews GROUP BY status`).all() as { status: string; n: number }[];
  const cnt = (s: string) => n.find((x) => x.status === s)?.n ?? 0;
  return (
    <>
      <div className="ap-head"><div><h1>Reseñas</h1><p>Las opiniones entran pendientes y se publican cuando las aprobás. Cuando haya 3 propiedades con opiniones, aparece sola la fila &quot;Mejor puntuadas&quot; en la Home.</p></div></div>
      <nav className="chips" style={{ marginBottom: 12 }}>
        {[['pendiente', 'Para revisar'], ['publicada', 'Publicadas'], ['oculta', 'Ocultas'], ['todas', 'Todas']].map(([id, l]) => (
          <Link key={id} href={`/admin/resenas?v=${id}`} className="chip" aria-pressed={v === id}>{l}{id !== 'todas' ? ` (${cnt(id)})` : ''}</Link>
        ))}
      </nav>
      <section className="card">
        {!rows.length ? <p className="small muted" style={{ margin: 0 }}>No hay opiniones acá.</p> : (
          <div className="tbl-wrap"><table className="tbl">
            <thead><tr><th>Opinión</th><th>Propiedad</th><th>Estado</th><th></th></tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.id}>
                <td style={{ maxWidth: 420 }}>
                  <b style={{ color: '#e0a100' }}>{'★'.repeat(r.stars)}</b><span className="muted">{'★'.repeat(5 - r.stars)}</span> <b>{r.name}</b>
                  <div className="small">{r.text}</div>
                  <div className="tiny muted">{new Date(r.ts).toLocaleString('es-AR')} · contacto: {r.contact}</div>
                  {r.reply && <div className="tiny">Respuesta del negocio: {r.reply}</div>}
                </td>
                <td className="small"><Link href={`/propiedad/${PUBLIC_OFFSET + r.listing_id}`} target="_blank">{r.title || 'Propiedad'}</Link><div className="tiny muted">{r.biz}</div></td>
                <td><span className={PILL[r.status]}>{r.status}</span></td>
                <td>
                  <form action={moderateReview} className="row" style={{ gap: 4, flexWrap: 'nowrap' }}>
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
