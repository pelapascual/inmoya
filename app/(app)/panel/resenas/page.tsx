import { requireBusiness } from '@/lib/server/auth';
import { db } from '@/lib/server/db';
import { replyReview } from '@/lib/server/actions/resenas';

type R = { id: number; stars: number; name: string; text: string; reply: string | null; ts: number; title: string | null };

export default async function Opiniones() {
  const { biz } = await requireBusiness();
  const rows = db().prepare(
    `SELECT r.id, r.stars, r.name, r.text, r.reply, r.ts, l.title FROM reviews r JOIN listings l ON l.id = r.listing_id
     WHERE r.business_id = ? AND r.status = 'publicada' ORDER BY r.ts DESC LIMIT 100`,
  ).all(biz.id) as unknown as R[];
  const avg = rows.length ? rows.reduce((s, r) => s + r.stars, 0) / rows.length : 0;
  return (
    <>
      <div className="ap-head"><div><h1>Opiniones</h1><p>Lo que dicen de tus propiedades quienes las visitaron o se alojaron. Podés responder y tu respuesta se ve debajo.{rows.length ? ` Promedio: ${avg.toFixed(1)} ★ (${rows.length}).` : ''}</p></div></div>
      {!rows.length && <section className="card"><p className="small muted" style={{ margin: 0 }}>Todavía no hay opiniones publicadas. Cada ficha tiene el botón &quot;Dejar mi opinión&quot;: pasáselo a tus clientes.</p></section>}
      {rows.map((r) => (
        <section key={r.id} className="card">
          <div className="small"><b style={{ color: '#e0a100' }}>{'★'.repeat(r.stars)}</b><span className="muted">{'★'.repeat(5 - r.stars)}</span> <b>{r.name}</b> · <span className="muted">{r.title} · {new Date(r.ts).toLocaleDateString('es-AR')}</span></div>
          <p style={{ margin: '6px 0 10px' }}>{r.text}</p>
          <form action={replyReview} className="row" style={{ gap: 8 }}>
            <input type="hidden" name="id" value={r.id} />
            <input className="inp" name="reply" defaultValue={r.reply ?? ''} placeholder="Tu respuesta (opcional)" maxLength={600} style={{ flex: 1 }} />
            <button className="btn btn-line">{r.reply ? 'Cambiar respuesta' : 'Responder'}</button>
          </form>
        </section>
      ))}
    </>
  );
}
