import Link from 'next/link';
import { requireBusiness } from '@/lib/server/auth';
import { db } from '@/lib/server/db';
import { parseJSON } from '@/lib/server/listings';
import { syncNow } from '@/lib/server/actions/importar';
import { CsvForm, FeedForm, LinkForm, TextForm } from '@/components/app/ImportForms';

const WAYS = [
  ['planilla', 'Planilla (Excel o CSV)', 'Todas juntas, en un minuto.'],
  ['feed', 'Tu sistema de gestión', 'Tokko, Xintel, Kiteprop o feed XML. Se sincroniza solo.'],
  ['link', 'Link de otro portal', 'Tu aviso de Airbnb, Booking, Zonaprop, Inmoclick, Argenprop o tu web.'],
  ['texto', 'Pegar texto', 'Marketplace, WhatsApp o donde lo tengas escrito.'],
] as const;

export default async function Importar({ searchParams }: { searchParams: Promise<{ m?: string; ok?: string }> }) {
  const sp = await searchParams;
  const { biz } = await requireBusiness();
  const m = WAYS.some((w) => w[0] === sp.m) ? sp.m! : 'planilla';
  const s = parseJSON<{ feedUrl?: string }>(biz.settings, {});
  if (biz.import_off) {
    return (
      <>
        <div className="ap-head"><div><h1>Importar propiedades</h1></div></div>
        <section className="card">
          <h2>El importador no está habilitado para tu negocio</h2>
          <p className="small muted" style={{ margin: 0 }}>Podés seguir cargando tus propiedades a mano desde <Link href="/panel/propiedades/nueva">Cargar propiedad</Link>. Si necesitás importar, escribinos y lo revisamos.</p>
        </section>
      </>
    );
  }
  const log = db().prepare('SELECT ts, source, result FROM imports WHERE business_id = ? ORDER BY ts DESC LIMIT 12').all(biz.id) as { ts: number; source: string; result: string }[];
  return (
    <>
      <div className="ap-head"><div><h1>Traé lo que ya tenés publicado</h1><p>No hace falta cargar todo de nuevo. Elegí cómo:</p></div></div>
      <nav className="imp-way" aria-label="Formas de importar">
        {WAYS.map(([id, t, d]) => (
          <Link key={id} href={`/panel/importar?m=${id}`} aria-current={m === id ? 'page' : undefined}><b>{t}</b><span className="small muted">{d}</span></Link>
        ))}
      </nav>
      {sp.ok && <div className="okmsg">Listo: {sp.ok} propiedades cargadas como borrador. <Link href="/panel?f=otras">Revisalas y publicalas</Link>.</div>}
      {m !== 'texto' && (
        <p className="notice wm-notice small"><b>Importá solo avisos tuyos.</b> Las fotos de otros portales a veces traen su marca de agua: no la borramos (es de ellos) y publicar fotos ajenas es responsabilidad de tu negocio, como todo lo que publicás (ver <Link href="/anunciantes">Términos para anunciantes</Link>). Cuando entren, revisalas y cambiá por tus originales las que tengan marca de otro. Tus fotos salen con tu logo abajo a la izquierda: lo cargás en <Link href="/panel/negocio">Mi negocio</Link>.</p>
      )}
      {m === 'planilla' && <CsvForm />}
      {m === 'feed' && (
        <>
          <FeedForm url={s.feedUrl ?? ''} />
          {s.feedUrl && <form action={syncNow}><button className="btn btn-line">Sincronizar ahora</button></form>}
        </>
      )}
      {m === 'link' && <LinkForm />}
      {m === 'texto' && <TextForm />}
      <section className="card">
        <h2>Últimas importaciones</h2>
        {!log.length ? <p className="small muted" style={{ margin: 0 }}>Todavía no importaste nada.</p> : (
          <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Fecha</th><th>Origen</th><th>Resultado</th></tr></thead><tbody>
            {log.map((l, i) => <tr key={i}><td style={{ whiteSpace: 'nowrap' }}>{new Date(l.ts).toLocaleString('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'America/Argentina/Mendoza' })}</td><td>{l.source}</td><td>{l.result}</td></tr>)}
          </tbody></table></div>
        )}
      </section>
    </>
  );
}
