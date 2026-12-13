import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { db } from '@/lib/server/db';
import { ROLES, STAGES, birthLabel, daysToBirthday, peopleOf, roleName, segmentOf, timeline, type Contact, type Person } from '@/lib/server/crm';
import { gestionMatchesOf, gRoleLabel } from '@/lib/server/crm-gestion';
import { deletePerson, forgetContact, savePerson, updateContact } from '@/lib/server/actions/crm';
import { waNumber } from '@/lib/server/billing';
import { viewAs } from '@/lib/server/actions/admin';

export const metadata: Metadata = { title: 'Contacto' };

export default async function Ficha({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string }> }) {
  const ok = (await searchParams).ok;
  const c = db().prepare('SELECT * FROM contacts WHERE id = ?').get(Number((await params).id)) as Contact | undefined;
  if (!c) notFound();
  const items = timeline(c);
  const inGestion = gestionMatchesOf(c);
  const seg = segmentOf(c);
  const people = peopleOf(c.id);
  const extra: Record<string, string> = JSON.parse(c.extra || '{}');
  const tags: string[] = JSON.parse(c.tags);
  const wa = waNumber(c.whatsapp);
  const dt = (ms: number) => new Date(ms).toLocaleString('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  return (
    <>
      <div className="ap-head">
        <div>
          <p className="small"><Link href="/admin/crm">← CRM</Link></p>
          <h1>{c.name || c.email || c.whatsapp}</h1>
          <p>{seg === 'negocio' ? 'Negocio' : seg === 'busca' ? 'Persona que busca propiedad' : 'Se registró en el sitio'} · desde el {new Date(c.first_at).toLocaleDateString('es-AR')}{c.city ? ` · ${c.city}` : ''}{c.consent ? ' · aceptó que le escribamos' : ''}</p>
        </div>
        <div className="row">
          {wa && <a className="btn btn-mint" href={`https://wa.me/${wa}`} target="_blank" rel="noopener">WhatsApp</a>}
          {c.email && <a className="btn btn-line" href={`mailto:${c.email}`}>Email</a>}
          {c.business_id && <form action={viewAs}><input type="hidden" name="id" value={c.business_id} /><button className="btn btn-dark">Ver su panel</button></form>}
        </div>
      </div>
      {inGestion.length > 0 && (
        <p className="crm-priv small" role="note">
          También figura en inmoya Gestión como{' '}
          {inGestion.map((g, i) => <span key={g.id}>{i > 0 && ', '}<Link href={`/admin/crm/gestion/${g.id}`}><b>{gRoleLabel(g.role).toLowerCase()}</b> de {g.biz}</Link></span>)}.
          {' '}Esos datos son de la inmobiliaria: usalos solo para ayudar.
        </p>
      )}
      {ok && <div className="okmsg" role="status">{ok === 'persona' ? 'Persona guardada.' : 'Persona quitada.'}</div>}
      <section className="card">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <div><h2 style={{ margin: 0 }}>{c.kind === 'negocio' ? 'Personas del negocio' : 'Personas'}</h2><p className="small muted" style={{ margin: 0 }}>Dueño, socios, administradores y encargados, cada uno con sus datos.</p></div>
        </div>
        {!people.length && <p className="small muted">Todavía no cargaste a nadie. Sumá al dueño o a quien atiende.</p>}
        <div className="crm-people">
          {people.map((p) => <PersonCard key={p.id} p={p} cid={c.id} />)}
        </div>
        <details className="crm-add">
          <summary className="btn btn-line sm">+ Sumar persona</summary>
          <PersonForm cid={c.id} />
        </details>
      </section>
      <div className="two">
        <section className="card">
          <h2>Historia</h2>
          {!items.length && <p className="small muted">Todavía nada.</p>}
          <ol className="tl">
            {items.map((i, n) => (
              <li key={n}><span className={`pill ${i.kind === 'Pago' ? '' : i.kind === 'Nota' ? 'm' : 'n'}`}>{i.kind}</span> <span className="small muted">{dt(i.ts)}</span><div>{i.href ? <a href={i.href} target="_blank">{i.text}</a> : i.text}</div></li>
            ))}
          </ol>
        </section>
        <section className="card">
          <h2>Seguimiento</h2>
          <form action={updateContact} style={{ display: 'grid', gap: 10 }}>
            <input type="hidden" name="id" value={c.id} />
            <label className="fld"><span>Nombre</span><input className="inp" name="name" defaultValue={c.name ?? ''} /></label>
            <div className="halves">
              <label className="fld"><span>WhatsApp / celular</span><input className="inp" name="whatsapp" inputMode="tel" defaultValue={c.whatsapp ?? ''} /></label>
              <label className="fld"><span>Email</span><input className="inp" name="email" type="email" defaultValue={c.email ?? ''} /></label>
            </div>
            <label className="fld"><span>Ciudad o zona</span><input className="inp" name="city" defaultValue={c.city ?? ''} /></label>
            <details open={Object.keys(extra).length > 0}>
              <summary className="small">Más datos {c.kind === 'negocio' ? 'del negocio' : ''}</summary>
              <div style={{ display: 'grid', gap: 10, marginTop: 8 }}>
                <label className="fld"><span>Dirección</span><input className="inp" name="x_direccion" defaultValue={extra.direccion ?? ''} /></label>
                <div className="halves">
                  <label className="fld"><span>CUIT</span><input className="inp" name="x_cuit" defaultValue={extra.cuit ?? ''} /></label>
                  <label className="fld"><span>Rubro</span><input className="inp" name="x_rubro" defaultValue={extra.rubro ?? ''} placeholder="Inmobiliaria, corredor, pintor…" /></label>
                </div>
                <div className="halves">
                  <label className="fld"><span>Web</span><input className="inp" name="x_web" defaultValue={extra.web ?? ''} /></label>
                  <label className="fld"><span>Instagram</span><input className="inp" name="x_instagram" defaultValue={extra.instagram ?? ''} placeholder="@cuenta" /></label>
                </div>
              </div>
            </details>
            <label className="fld"><span>Etapa</span><select className="inp" name="stage" defaultValue={c.stage}>{STAGES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
            <label className="fld"><span>Etiquetas</span><input className="inp" name="tags" defaultValue={tags.join(', ')} placeholder="inversor, chacras, urgente" /><small>Separadas por coma.</small></label>
            <label className="fld"><span>Nueva nota</span><textarea className="inp" name="note" placeholder="Lo llamé, busca para marzo…" /></label>
            <button className="btn btn-primary">Guardar</button>
          </form>
          <p className="tiny muted" style={{ margin: 0 }}>Datos personales protegidos por la Ley 25.326.</p>
          {c.kind === 'cliente' && (
            <details>
              <summary className="small">Si la persona pide que borremos sus datos</summary>
              <form action={forgetContact} className="row" style={{ marginTop: 8 }}>
                <input type="hidden" name="id" value={c.id} />
                <input className="inp" name="confirm" placeholder="Escribí BORRAR" style={{ width: 160 }} />
                <button className="btn sm btn-line">Borrar sus datos</button>
              </form>
              <p className="tiny muted">Borra la ficha y sus alertas, y deja sus consultas sin nombre ni contacto. No se puede deshacer.</p>
            </details>
          )}
        </section>
      </div>
    </>
  );
}

const MES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

function PersonCard({ p, cid }: { p: Person; cid: number }) {
  const wa = waNumber(p.whatsapp);
  const days = daysToBirthday(p.birth);
  const hi = encodeURIComponent(`¡Feliz cumple, ${p.name.split(' ')[0]}! 🎉 Que tengas un gran día. Te saluda todo el equipo de inmoya.`);
  return (
    <article className="crm-person">
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <span className="pill">{roleName(p.role)}</span>
          <h3>{p.name}</h3>
          <div className="small muted">{[p.whatsapp, p.email].filter(Boolean).join(' · ') || 'Sin celular ni mail'}</div>
          {p.birth && (
            <div className="small" style={{ marginTop: 4 }}>
              🎂 {birthLabel(p.birth)}{days === 0 ? ' · ¡hoy!' : days !== null && days <= 30 ? ` · faltan ${days} días` : ''}
              {!p.greet && <span className="muted"> · sin permiso para saludar</span>}
            </div>
          )}
          {p.notes && <p className="small" style={{ margin: '4px 0 0' }}>{p.notes}</p>}
        </div>
        <div className="row" style={{ gap: 6 }}>
          {wa && <a className="btn btn-mint sm" href={`https://wa.me/${wa}${days === 0 && p.greet ? '?text=' + hi : ''}`} target="_blank" rel="noopener">{days === 0 && p.greet ? 'Saludar' : 'WhatsApp'}</a>}
          {p.email && <a className="btn btn-line sm" href={`mailto:${p.email}`}>Mail</a>}
        </div>
      </div>
      <details>
        <summary className="small">Editar</summary>
        <PersonForm cid={cid} p={p} />
        <form action={deletePerson} style={{ marginTop: 6 }}><input type="hidden" name="contact_id" value={cid} /><input type="hidden" name="pid" value={p.id} /><button className="btn sm btn-line">Quitar a {p.name.split(' ')[0]}</button></form>
      </details>
    </article>
  );
}

function PersonForm({ cid, p }: { cid: number; p?: Person }) {
  const m = p?.birth?.match(/^(\d{4}|-)-?(\d{2})-(\d{2})$/);
  return (
    <form action={savePerson} className="crm-pform">
      <input type="hidden" name="contact_id" value={cid} />
      {p && <input type="hidden" name="pid" value={p.id} />}
      <div className="halves">
        <label className="fld"><span>Nombre y apellido</span><input className="inp" name="name" required maxLength={80} defaultValue={p?.name ?? ''} /></label>
        <label className="fld"><span>Rol</span><select className="inp" name="role" defaultValue={p?.role ?? 'dueno'}>{ROLES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
      </div>
      <div className="halves">
        <label className="fld"><span>Celular / WhatsApp</span><input className="inp" name="whatsapp" inputMode="tel" defaultValue={p?.whatsapp ?? ''} placeholder="261 555 1234" /></label>
        <label className="fld"><span>Email</span><input className="inp" name="email" type="email" defaultValue={p?.email ?? ''} /></label>
      </div>
      <div className="fld">
        <span>Cumpleaños <small>(opcional, el año también)</small></span>
        <div className="row" style={{ gap: 6 }}>
          <select className="inp" name="b_d" defaultValue={m ? Number(m[3]) : ''} aria-label="Día" style={{ width: 84 }}><option value="">Día</option>{Array.from({ length: 31 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</select>
          <select className="inp" name="b_m" defaultValue={m ? Number(m[2]) : ''} aria-label="Mes" style={{ width: 96 }}><option value="">Mes</option>{MES.map((x, i) => <option key={x} value={i + 1}>{x}</option>)}</select>
          <input className="inp" name="b_y" inputMode="numeric" maxLength={4} placeholder="Año" aria-label="Año" defaultValue={m && m[1] !== '-' ? m[1] : ''} style={{ width: 84 }} />
        </div>
      </div>
      <label className="row small" style={{ gap: 8 }}><input type="checkbox" name="greet" value="1" defaultChecked={!!p?.greet} /> Aceptó que lo saludemos por su cumple</label>
      <label className="fld"><span>Notas</span><input className="inp" name="notes" maxLength={300} defaultValue={p?.notes ?? ''} placeholder="Ej: prefiere que le escriban a la tarde" /></label>
      <button className="btn btn-primary sm">{p ? 'Guardar cambios' : 'Sumar persona'}</button>
    </form>
  );
}
