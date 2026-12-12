import type { Metadata } from 'next';
import Link from 'next/link';
import { db, now } from '@/lib/server/db';
import { backfill, roleName, STAGES, upcomingBirthdays, type Contact } from '@/lib/server/crm';
import { createContact } from '@/lib/server/actions/crm';
import { Kpi } from '@/components/app/Charts';

export const metadata: Metadata = { title: 'CRM' };

const SRC: Record<string, string> = { consulta: 'Consulta', alerta: 'Alerta', alta: 'Alta de negocio', manual: 'Cargado a mano' };

export default async function Crm({ searchParams }: { searchParams: Promise<{ q?: string; k?: string; s?: string; t?: string; nuevo?: string }> }) {
  backfill();
  const sp = await searchParams;
  const q = (sp.q ?? '').trim();
  const kind = sp.k === 'negocio' || sp.k === 'cliente' ? sp.k : '';
  const stage = STAGES.some(([k]) => k === sp.s) ? sp.s! : '';
  const tag = (sp.t ?? '').trim().toLowerCase();
  const rows = db().prepare(
    `SELECT * FROM contacts WHERE (? = '' OR kind = ?) AND (? = '' OR stage = ?) AND (? = '' OR tags LIKE ?)
       AND (? = '' OR name LIKE ? OR email LIKE ? OR whatsapp LIKE ?
         OR EXISTS (SELECT 1 FROM contact_people p WHERE p.contact_id = contacts.id AND (p.name LIKE ? OR p.email LIKE ? OR p.whatsapp LIKE ?))) ORDER BY last_at DESC LIMIT 500`,
  ).all(kind, kind, stage, stage, tag, `%"${tag}"%`, q, `%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`) as unknown as Contact[];
  const k = db().prepare(
    `SELECT COUNT(*) all_, COUNT(CASE WHEN kind = 'cliente' THEN 1 END) cli, COUNT(CASE WHEN kind = 'negocio' THEN 1 END) neg,
            COUNT(CASE WHEN first_at > ? THEN 1 END) week, COUNT(CASE WHEN stage = 'nuevo' AND kind = 'cliente' THEN 1 END) fresh FROM contacts`,
  ).get(now() - 7 * 864e5) as { all_: number; cli: number; neg: number; week: number; fresh: number };
  const link = (o: Record<string, string>) => '/admin/crm?' + new URLSearchParams(Object.entries({ q, k: kind, s: stage, t: tag, ...o }).filter(([, v]) => v)).toString();
  const bdays = upcomingBirthdays(30);
  const d = (ms: number) => new Date(ms).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' });
  return (
    <>
      <div className="ap-head">
        <div><h1>CRM</h1><p>Todas las personas y negocios que pasaron por inmoya, con su historia: consultas, alertas, altas, pagos y notas.</p></div>
        <form className="row"><input className="inp" name="q" defaultValue={q} placeholder="Nombre, WhatsApp o email" style={{ width: 260 }} /><button className="btn btn-line">Buscar</button></form>
      </div>
      <details className="card" open={!!sp.nuevo}>
        <summary style={{ cursor: 'pointer', fontWeight: 700 }}>+ Cargar contacto a mano</summary>
        <form action={createContact} style={{ display: 'grid', gap: 10, marginTop: 10, maxWidth: 640 }}>
          <div className="row" style={{ gap: 8 }}>{[['negocio', 'Negocio'], ['cliente', 'Persona que busca']].map(([v, l], i) => <label key={v} className="row small" style={{ gap: 6 }}><input type="radio" name="kind" value={v} defaultChecked={i === 0} />{l}</label>)}</div>
          <label className="fld"><span>Nombre</span><input className="inp" name="name" required maxLength={80} placeholder="Ej: Inmobiliaria Los Álamos" /></label>
          <div className="halves">
            <label className="fld"><span>WhatsApp</span><input className="inp" name="whatsapp" inputMode="tel" /></label>
            <label className="fld"><span>Email</span><input className="inp" name="email" type="email" /></label>
          </div>
          <label className="fld"><span>Ciudad o zona</span><input className="inp" name="city" /></label>
          <button className="btn btn-primary sm" style={{ justifySelf: 'start' }}>Crear ficha</button>
          <p className="tiny muted" style={{ margin: 0 }}>Después, en la ficha, sumás al dueño, administradores y demás personas.</p>
        </form>
      </details>
      {bdays.length > 0 && (
        <section className="card">
          <h2 style={{ marginTop: 0 }}>🎂 Cumpleaños de los próximos 30 días</h2>
          <div className="crm-bday">
            {bdays.slice(0, 20).map((p) => (
              <Link key={p.id} href={`/admin/crm/${p.contact_id}`}>
                <b>{p.name}</b><span className="muted">{roleName(p.role)}{p.c_name ? ` de ${p.c_name}` : ''}</span>
                <span className="pill">{p.days === 0 ? 'hoy' : p.days === 1 ? 'mañana' : `en ${p.days} días`}</span>
                {!p.greet && <span className="tiny muted">sin permiso</span>}
              </Link>
            ))}
          </div>
          <p className="tiny muted" style={{ margin: '8px 0 0' }}>Saludá solo a quien aceptó (Ley 25.326). Más adelante el saludo puede salir solo por WhatsApp o mail.</p>
        </section>
      )}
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
