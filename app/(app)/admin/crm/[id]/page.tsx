import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { db } from '@/lib/server/db';
import { STAGES, timeline, type Contact } from '@/lib/server/crm';
import { forgetContact, updateContact } from '@/lib/server/actions/crm';
import { waNumber } from '@/lib/server/billing';
import { viewAs } from '@/lib/server/actions/admin';

export const metadata: Metadata = { title: 'Contacto' };

export default async function Ficha({ params }: { params: Promise<{ id: string }> }) {
  const c = db().prepare('SELECT * FROM contacts WHERE id = ?').get(Number((await params).id)) as Contact | undefined;
  if (!c) notFound();
  const items = timeline(c);
  const tags: string[] = JSON.parse(c.tags);
  const wa = waNumber(c.whatsapp);
  const dt = (ms: number) => new Date(ms).toLocaleString('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  return (
    <>
      <div className="ap-head">
        <div>
          <p className="small"><Link href="/admin/crm">← CRM</Link></p>
          <h1>{c.name || c.email || c.whatsapp}</h1>
          <p>{c.kind === 'negocio' ? 'Negocio' : 'Persona que busca'} · desde el {new Date(c.first_at).toLocaleDateString('es-AR')}{c.city ? ` · ${c.city}` : ''}{c.consent ? ' · aceptó que le escribamos' : ''}</p>
        </div>
        <div className="row">
          {wa && <a className="btn btn-mint" href={`https://wa.me/${wa}`} target="_blank" rel="noopener">WhatsApp</a>}
          {c.email && <a className="btn btn-line" href={`mailto:${c.email}`}>Email</a>}
          {c.business_id && <form action={viewAs}><input type="hidden" name="id" value={c.business_id} /><button className="btn btn-dark">Ver su panel</button></form>}
        </div>
      </div>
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
