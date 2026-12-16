import Link from 'next/link';
import { notFound } from 'next/navigation';
import { db } from '@/lib/server/db';
import { linksOf, requireGestion, type GMsg, type GPerson } from '@/lib/server/gestion';
import { LinksCard } from '@/components/gestion/Links';
import { deletePerson } from '@/lib/server/actions/gestion';
import { PersonForm } from '@/components/gestion/Forms';
import { WaButton } from '@/components/gestion/Wa';
import { fmtDate, money, roleLabel, templateLabel } from '@/lib/gestion';

export const metadata = { title: 'Persona' };

export default async function Persona({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const { biz } = await requireGestion();
  const p = db().prepare('SELECT * FROM g_people WHERE id = ? AND business_id = ?').get(Number(id), biz.id) as GPerson | undefined;
  if (!p) notFound();
  const contracts = db().prepare(
    `SELECT c.id, c.start, c.end, c.rent, c.currency, c.status, u.name unit, CASE WHEN c.tenant_id = ? THEN 'inquilino' ELSE 'garante' END how
     FROM g_contracts c JOIN g_units u ON u.id = c.unit_id
     WHERE c.business_id = ? AND (c.tenant_id = ? OR EXISTS (SELECT 1 FROM json_each(c.guarantors) WHERE value = ?)) ORDER BY c.start DESC`,
  ).all(p.id, biz.id, p.id, p.id) as { id: number; start: string; end: string; rent: number; currency: string; status: string; unit: string; how: string }[];
  const links = linksOf(biz.id, { person: p.id });
  const units = db().prepare('SELECT id, name FROM g_units WHERE business_id = ? ORDER BY name COLLATE NOCASE').all(biz.id) as { id: number; name: string }[];
  const msgs = db().prepare('SELECT * FROM g_msgs WHERE person_id = ? ORDER BY ts DESC LIMIT 30').all(p.id) as unknown as GMsg[];
  const back = `/gestion/personas/${p.id}`;
  return (
    <>
      <div className="ap-head">
        <div><h1>{p.name}</h1><p>{roleLabel(p.role)}{p.whatsapp ? ` · ${p.whatsapp}` : ''}{p.email ? ` · ${p.email}` : ''}</p></div>
        <div className="row"><WaButton person={p.id} phone={p.whatsapp} kind="libre" back={back} text={`¡Hola ${p.name.split(' ')[0]}! `} label="Escribir por WhatsApp" small={false} /></div>
      </div>
      {sp.ok === 'guardado' && <div className="okmsg" role="status">Guardado.</div>}
      {sp.ok === 'vinculado' && <div className="okmsg" role="status">Listo, quedó vinculado.</div>}
      {sp.ok === 'desvinculado' && <div className="okmsg" role="status">Listo, lo desvinculamos.</div>}
      {sp.ok === 'sin-whatsapp' && <div className="err" role="alert">Cargale el WhatsApp para poder escribirle.</div>}
      <div className="two">
        <section className="card">
          <h2>Contratos</h2>
          {!contracts.length && <p className="small muted" style={{ margin: 0 }}>Todavía no está en ningún contrato.</p>}
          <div className="gtodo">
            {contracts.map((c) => (
              <div key={c.id}><div className="what"><div><b>{c.unit}</b><span>Como {c.how} · {fmtDate(c.start)} al {fmtDate(c.end)} · {money(c.rent, c.currency)}{c.status !== 'vigente' ? ' · terminado' : ''}</span></div></div><Link className="btn btn-line sm" href={`/gestion/contratos/${c.id}`}>Ver</Link></div>
            ))}
          </div>
        </section>
        <section className="card">
          <h2>Mensajes</h2>
          {!msgs.length && <p className="small muted" style={{ margin: 0 }}>Los mensajes que le mandes desde acá quedan anotados.</p>}
          {msgs.map((m) => (
            <div key={m.id}><div className="small muted">{templateLabel(m.kind)} · {new Date(m.ts).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Argentina/Buenos_Aires' })}</div><div className="gmsg">{m.text}</div></div>
          ))}
        </section>
      </div>
      <LinksCard links={links} mode="person" back={back} person={p.id} units={units} role={p.role} />
      <details className="card gmore" open={!p.whatsapp}>
        <summary>Datos</summary>
        <PersonForm p={p} />
        <form action={deletePerson}><input type="hidden" name="id" value={p.id} /><button className="btn btn-line sm">Borrar</button></form>
      </details>
    </>
  );
}
