import Link from 'next/link';
import { requireBusiness } from '@/lib/server/auth';
import { db } from '@/lib/server/db';
import { leadStatus } from '@/lib/server/actions/panel';
import { PUBLIC_OFFSET } from '@/lib/server/listings';
import { SITE_URL } from '@/lib/seo';

type Lead = { id: number; name: string; contact: string; message: string | null; status: string; ts: number; listing_id: number | null; title: string | null; tipo: string | null; barrio: string | null };

const ago = (ts: number) => {
  const m = Math.round((Date.now() - ts) / 60000);
  if (m < 60) return `hace ${Math.max(1, m)} min`;
  if (m < 1440) return `hace ${Math.round(m / 60)} h`;
  return new Date(ts).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' });
};

export default async function Consultas({ searchParams }: { searchParams: Promise<{ v?: string }> }) {
  const { biz } = await requireBusiness();
  const v = (await searchParams).v === 'archivo' ? 'archivo' : 'bandeja';
  const leads = db().prepare(
    `SELECT d.*, l.title, l.tipo, l.barrio FROM leads d LEFT JOIN listings l ON l.id = d.listing_id
     WHERE d.business_id = ? AND d.status ${v === 'archivo' ? "= 'archivada'" : "!= 'archivada'"} ORDER BY d.ts DESC LIMIT 200`,
  ).all(biz.id) as unknown as Lead[];
  return (
    <>
      <div className="ap-head">
        <div><h1>Consultas</h1><p>Lo que te escriben desde las fichas de inmoya. Respondé por WhatsApp o email con un toque.</p></div>
        <div className="row">
          <Link href="/panel/consultas" className="chip" aria-pressed={v === 'bandeja'} style={{ textDecoration: 'none' }}>Bandeja</Link>
          <Link href="/panel/consultas?v=archivo" className="chip" aria-pressed={v === 'archivo'} style={{ textDecoration: 'none' }}>Archivadas</Link>
        </div>
      </div>
      <section className="card">
        {!leads.length ? (
          <div className="empty"><strong>{v === 'archivo' ? 'No archivaste nada' : 'Todavía no llegaron consultas'}</strong><span>Cuando alguien consulte por una de tus propiedades, aparece acá y en tu WhatsApp si lo cargaste.</span></div>
        ) : (
          leads.map((l) => {
            const phone = l.contact.replace(/\D/g, '');
            const isMail = l.contact.includes('@');
            const about = l.title || (l.tipo ? `${l.tipo === 'Depto' ? 'Departamento' : l.tipo}${l.barrio ? ' en ' + l.barrio : ''}` : 'una propiedad');
            const reply = `Hola ${l.name}, gracias por consultar por ${about} en inmoya.${l.listing_id ? `\n${SITE_URL}/propiedad/${PUBLIC_OFFSET + l.listing_id}` : ''}`;
            return (
              <div className="lead" key={l.id}>
                <div className="av" style={{ background: 'var(--green-bg)', color: 'var(--green-d)' }}>{l.name[0]?.toUpperCase()}</div>
                <div style={{ flex: '1 1 260px', minWidth: 0 }}>
                  <b>{l.name}</b> <span className="small muted">sobre {l.listing_id ? <Link href={`/panel/propiedades/${l.listing_id}`}>{about}</Link> : about} · {ago(l.ts)}</span>
                  <p>{l.message}</p>
                  <span className="small muted">{l.contact}</span>
                </div>
                {l.status === 'nueva' ? <span className="pill w">Nueva</span> : <span className="pill n">{l.status === 'respondida' ? 'Respondida' : 'Archivada'}</span>}
                {isMail ? (
                  <a className="btn sm btn-dark" href={`mailto:${l.contact}?subject=${encodeURIComponent('Tu consulta en inmoya')}&body=${encodeURIComponent(reply)}`}>Responder por email</a>
                ) : phone.length >= 8 ? (
                  <a className="btn sm btn-dark" target="_blank" rel="noopener noreferrer" href={`https://wa.me/${phone.startsWith('54') ? phone : '549' + phone.replace(/^0/, '')}?text=${encodeURIComponent(reply)}`}>Responder por WhatsApp</a>
                ) : null}
                <form action={leadStatus} className="row" style={{ gap: 6 }}>
                  <input type="hidden" name="id" value={l.id} />
                  {l.status === 'nueva' && <button className="btn sm btn-line" name="to" value="respondida">Marcar respondida</button>}
                  {l.status !== 'archivada' ? <button className="btn sm btn-line" name="to" value="archivada">Archivar</button> : <button className="btn sm btn-line" name="to" value="respondida">Sacar del archivo</button>}
                </form>
              </div>
            );
          })
        )}
      </section>
    </>
  );
}
