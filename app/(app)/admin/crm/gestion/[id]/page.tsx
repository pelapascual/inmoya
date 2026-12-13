import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { crmMatchOf, gestionPerson, gRoleLabel } from '@/lib/server/crm-gestion';
import { segmentOf } from '@/lib/server/crm';
import { waNumber } from '@/lib/server/billing';
import { viewAs } from '@/lib/server/actions/admin';
import { everyLabel, fmtDate, indexShort, money, templateLabel } from '@/lib/gestion';

export const metadata: Metadata = { title: 'Persona de Gestión' };

const PILL: Record<string, string> = { inquilino: 'i', propietario: 'm', garante: 'w' };

/** Ficha de solo lectura: los datos son de la inmobiliaria; desde acá solo se mira y se ayuda. */
export default async function FichaGestion({ params }: { params: Promise<{ id: string }> }) {
  const r = gestionPerson(Number((await params).id));
  if (!r) notFound();
  const { p, contracts, units, msgs } = r;
  const crm = crmMatchOf(p);
  const wa = waNumber(p.whatsapp);
  const dt = (ms: number) => new Date(ms).toLocaleDateString('es-AR', { day: 'numeric', month: 'short', year: 'numeric' });
  return (
    <>
      <div className="ap-head">
        <div>
          <p className="small"><Link href={`/admin/crm?k=${p.role}`}>← CRM · {gRoleLabel(p.role)}s</Link></p>
          <h1>{p.name}</h1>
          <p><span className={`pill ${PILL[p.role] ?? ''}`}>{gRoleLabel(p.role)}</span> en la cartera de <b>{p.biz}</b> · cargado el {dt(p.created_at)}</p>
        </div>
        <div className="row">
          {wa && <a className="btn btn-mint" href={`https://wa.me/${wa}`} target="_blank" rel="noopener">WhatsApp</a>}
          {p.email && <a className="btn btn-line" href={`mailto:${p.email}`}>Email</a>}
          <form action={viewAs}><input type="hidden" name="id" value={p.business_id} /><input type="hidden" name="next" value={`/gestion/personas/${p.id}`} /><button className="btn btn-dark">Abrir en su Gestión</button></form>
        </div>
      </div>
      <p className="crm-priv small" role="note">
        🔒 Estos datos son de <b>{p.biz}</b>, que los cargó en su inmoya Gestión. Desde acá solo se ven, para darles soporte: si hay que corregir algo, lo hace la inmobiliaria (o vos entrando a su Gestión para ayudarla). No le escribas para ofrecerle cosas de inmoya salvo que haya aceptado.
      </p>
      {crm && (
        <p className="small">También está en el CRM de inmoya como <Link href={`/admin/crm/${crm.id}`}><b>{crm.name || crm.email || crm.whatsapp}</b></Link> ({segmentOf(crm) === 'negocio' ? 'negocio' : segmentOf(crm) === 'busca' ? 'buscó propiedades en el sitio' : 'se registró en el sitio'}).</p>
      )}
      <div className="two">
        <section className="card">
          <h2>Datos</h2>
          <dl className="crm-ro">
            <dt>WhatsApp</dt><dd>{p.whatsapp || '—'}</dd>
            <dt>Email</dt><dd>{p.email || '—'}</dd>
            <dt>DNI</dt><dd>{p.doc || '—'}</dd>
            <dt>CUIT / CUIL</dt><dd>{p.cuit || '—'}</dd>
            <dt>Domicilio</dt><dd>{p.address || '—'}</dd>
            {p.notes && <><dt>Notas de la inmobiliaria</dt><dd>{p.notes}</dd></>}
            <dt>Inmobiliaria</dt><dd>{p.biz}{p.gestion_status ? ` · Gestión ${p.gestion_status === 'cortesia' ? 'cortesía' : p.gestion_status}` : ''}</dd>
          </dl>
        </section>
        <section className="card">
          <h2>Situación</h2>
          {p.role === 'inquilino' && (p.unit
            ? <p><span className={`pill ${p.late ? 'w' : ''}`}>{p.late ? `${p.late} ${p.late === 1 ? 'cuota vencida' : 'cuotas vencidas'}` : 'Al día con el alquiler'}</span> · alquila {p.unit}</p>
            : <p className="muted">No tiene un contrato vigente.</p>)}
          {p.role === 'propietario' && <p>{units.length ? `Tiene ${units.length} ${units.length === 1 ? 'propiedad' : 'propiedades'} administradas por ${p.biz}.` : 'Todavía no tiene propiedades cargadas.'}</p>}
          {p.role === 'garante' && <p>{p.guarantees ? `Garantiza ${p.guarantees} ${p.guarantees === 1 ? 'contrato vigente' : 'contratos vigentes'}.` : 'No garantiza contratos vigentes.'}</p>}
          {units.length > 0 && (
            <ul className="small" style={{ paddingLeft: 18 }}>{units.map((u) => <li key={u.id}>{u.name} · {u.tipo}{u.address ? ` · ${u.address}` : ''}</li>)}</ul>
          )}
        </section>
      </div>
      <section className="card">
        <h2>Contratos</h2>
        {!contracts.length && <p className="small muted">No figura en ningún contrato.</p>}
        {contracts.length > 0 && (
          <div className="tbl-wrap"><table className="tbl">
            <thead><tr><th>Propiedad</th><th>Como</th><th>Plazo</th><th>Alquiler</th><th>Cuotas</th><th>Estado</th></tr></thead>
            <tbody>
              {contracts.map((c) => (
                <tr key={c.id}>
                  <td><b>{c.unit}</b>{c.address && <div className="small muted">{c.address}</div>}{c.how !== 'inquilino' && c.tenant && <div className="small muted">Inquilino: {c.tenant}</div>}</td>
                  <td>{gRoleLabel(c.how)}</td>
                  <td className="small">{fmtDate(c.start)} al {fmtDate(c.end)}</td>
                  <td className="small">{money(c.rent, c.currency)}<div className="tiny muted">{indexShort(c.index_kind)} · {everyLabel(c.index_every).toLowerCase()}</div></td>
                  <td className="small">{c.paid} pagas{c.late ? <> · <b>{c.late} vencidas</b></> : ''}{c.last_paid && <div className="tiny muted">último pago {dt(c.last_paid)}</div>}</td>
                  <td><span className={`pill ${c.status === 'vigente' ? (c.late ? 'w' : '') : 'n'}`}>{c.status === 'vigente' ? (c.late ? 'Con deuda' : 'Vigente') : 'Terminado'}</span></td>
                </tr>
              ))}
            </tbody>
          </table></div>
        )}
      </section>
      <section className="card">
        <h2>Historia de mensajes</h2>
        <p className="small muted" style={{ marginTop: 0 }}>Lo que le mandó la inmobiliaria desde Gestión (avisos de cuota, recibos, recordatorios).</p>
        {!msgs.length && <p className="small muted">Todavía no le mandaron nada.</p>}
        <ol className="tl">
          {msgs.map((m, n) => <li key={n}><span className="pill n">{templateLabel(m.kind)}</span> <span className="small muted">{dt(m.ts)}</span><div>{m.text.slice(0, 220)}</div></li>)}
        </ol>
      </section>
    </>
  );
}
