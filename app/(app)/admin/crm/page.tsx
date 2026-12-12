import type { Metadata } from 'next';
import Link from 'next/link';
import { db, now } from '@/lib/server/db';
import { backfill, STAGES, type Contact } from '@/lib/server/crm';
import { Kpi } from '@/components/app/Charts';

export const metadata: Metadata = { title: 'CRM' };

const SRC: Record<string, string> = { consulta: 'Consulta', alerta: 'Alerta', alta: 'Alta de negocio' };

export default async function Crm({ searchParams }: { searchParams: Promise<{ q?: string; k?: string; s?: string; t?: string }> }) {
  backfill();
  const sp = await searchParams;
  const q = (sp.q ?? '').trim();
  const kind = sp.k === 'negocio' || sp.k === 'cliente' ? sp.k : '';
  const stage = STAGES.some(([k]) => k === sp.s) ? sp.s! : '';
  const tag = (sp.t ?? '').trim().toLowerCase();
  const rows = db().prepare(
    `SELECT * FROM contacts WHERE (? = '' OR kind = ?) AND (? = '' OR stage = ?) AND (? = '' OR tags LIKE ?)
       AND (? = '' OR name LIKE ? OR email LIKE ? OR whatsapp LIKE ?) ORDER BY last_at DESC LIMIT 500`,
  ).all(kind, kind, stage, stage, tag, `%"${tag}"%`, q, `%${q}%`, `%${q}%`, `%${q}%`) as unknown as Contact[];
  const k = db().prepare(
    `SELECT COUNT(*) all_, COUNT(CASE WHEN kind = 'cliente' THEN 1 END) cli, COUNT(CASE WHEN kind = 'negocio' THEN 1 END) neg,
            COUNT(CASE WHEN first_at > ? THEN 1 END) week, COUNT(CASE WHEN stage = 'nuevo' AND kind = 'cliente' THEN 1 END) fresh FROM contacts`,
  ).get(now() - 7 * 864e5) as { all_: number; cli: number; neg: number; week: number; fresh: number };
  const link = (o: Record<string, string>) => '/admin/crm?' + new URLSearchParams(Object.entries({ q, k: kind, s: stage, t: tag, ...o }).filter(([, v]) => v)).toString();
  const d = (ms: number) => new Date(ms).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' });
  return (
    <>
      <div className="ap-head">
        <div><h1>CRM</h1><p>Todas las personas y negocios que pasaron por inmoya, con su historia: consultas, alertas, altas, pagos y notas.</p></div>
        <form className="row"><input className="inp" name="q" defaultValue={q} placeholder="Nombre, WhatsApp o email" style={{ width: 260 }} /><button className="btn btn-line">Buscar</button></form>
      </div>
      <div className="kpis">
        <Kpi k="Contactos" n={k.all_}><span className="small muted">{k.week} nuevos esta semana</span></Kpi>
        <Kpi k="Clientes (gente que busca)" n={k.cli}><span className="small muted">{k.fresh} sin contactar</span></Kpi>
        <Kpi k="Negocios" n={k.neg} />
      </div>
      <div className="row">
        {[['', 'Todos'], ['cliente', 'Gente que busca'], ['negocio', 'Negocios']].map(([v, l]) => <Link key={v} href={link({ k: v })} className="chip" aria-pressed={kind === v} style={{ textDecoration: 'none' }}>{l}</Link>)}
        <span className="small muted" style={{ marginLeft: 8 }}>Etapa:</span>
        {[['', 'Todas'], ...STAGES].map(([v, l]) => <Link key={v} href={link({ s: v })} className="chip" aria-pressed={stage === v} style={{ textDecoration: 'none' }}>{l}</Link>)}
        {tag && <Link href={link({ t: '' })} className="chip" aria-pressed>#{tag} ×</Link>}
      </div>
      <section className="card">
        {!rows.length ? <div className="empty"><strong>No hay contactos con ese filtro</strong></div> : (
          <div className="tbl-wrap"><table className="tbl">
            <thead><tr><th>Contacto</th><th>Tipo</th><th>Etapa</th><th>Vino por</th><th>Última actividad</th></tr></thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id}>
                  <td><Link href={`/admin/crm/${c.id}`}><b>{c.name || c.email || c.whatsapp}</b></Link><div className="small muted">{[c.whatsapp, c.email].filter(Boolean).join(' · ')}</div>
                    <div className="row" style={{ gap: 4 }}>{(JSON.parse(c.tags) as string[]).map((t) => <Link key={t} href={link({ t })} className="pill n" style={{ textDecoration: 'none' }}>#{t}</Link>)}</div></td>
                  <td>{c.kind === 'negocio' ? 'Negocio' : 'Busca'}</td>
                  <td><span className={`pill ${c.stage === 'nuevo' ? 'b' : c.stage === 'perdido' ? 'n' : ''}`}>{STAGES.find(([k]) => k === c.stage)?.[1]}</span></td>
                  <td className="small">{(JSON.parse(c.sources) as string[]).map((s) => SRC[s] ?? s).join(', ')}{c.city ? ` · ${c.city}` : ''}</td>
                  <td className="small">{d(c.last_at)}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
        )}
      </section>
    </>
  );
}
