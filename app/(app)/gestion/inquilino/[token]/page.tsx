import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { db } from '@/lib/server/db';
import { ensureRents, rentState, type GRent } from '@/lib/server/gestion';
import { gconf, loadPortal, touchPortal } from '@/lib/server/portal';
import { submitTenantData, tenantAddBill, tenantNotifyPaid, tenantPayBill, tenantPayMP } from '@/lib/server/actions/portal';
import { KindSelect } from '@/components/gestion/Forms';
import { FilePick } from '@/components/gestion/FilePick';
import { waLink } from '@/lib/server/billing';
import { StatePill } from '@/components/gestion/Wa';
import { billLabel, billPart, catLabel, fmtDate, fmtPeriod, money, today } from '@/lib/gestion';
import { PortalInstall } from '@/components/gestion/PortalInstall';
import { reportToken } from '@/lib/server/reports';
import { SITE_URL } from '@/lib/seo';
import { addMonths } from '@/lib/gestion';

// App del inquilino, con la marca de la inmobiliaria: "inmoya Gestión · <inmobiliaria>".
export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const { token } = await params;
  const P = loadPortal(token);
  const name = P ? `inmoya Gestión · ${P.biz.name}` : 'inmoya Gestión';
  return {
    title: { absolute: name },
    robots: { index: false, follow: false },
    manifest: `/gestion/inquilino/${token}/app.webmanifest`,
    icons: { icon: `/gestion/inquilino/${token}/icono/192`, apple: `/gestion/inquilino/${token}/icono/180` },
    appleWebApp: { capable: true, title: P?.biz.name.slice(0, 20) ?? 'inmoya Gestión', statusBarStyle: 'default' },
    referrer: 'no-referrer',
  };
}

const OK: Record<string, [string, string]> = {
  gracias: ['okmsg', '¡Gracias! Ya le llegaron tus datos a la inmobiliaria. Guardá este link: acá vas a ver tus cuotas, recibos y pagar.'],
  guardado: ['okmsg', 'Guardamos los cambios.'],
  faltan: ['err', 'Completá tu nombre y apellido y tu DNI.'],
  avisado: ['okmsg', 'Listo, le avisamos a la inmobiliaria que pagaste. Cuando lo confirme, vas a ver el recibo acá.'],
  mp: ['okmsg', '¡Pago recibido! En unos minutos queda acreditado y aparece el recibo.'],
  'mp-pend': ['okmsg', 'Tu pago quedó pendiente en Mercado Pago. Cuando se acredite, lo vas a ver acá.'],
  gasto: ['okmsg', 'Listo, le mandamos el gasto a la inmobiliaria para que lo apruebe.'],
  boleta: ['okmsg', 'Listo, le avisamos a la inmobiliaria que lo pagaste.'],
  'gasto-falta': ['err', 'Poné el monto o subí el comprobante.'],
  'archivo-mal': ['err', 'No pudimos leer el archivo. Subí una foto o un PDF de hasta 8 MB.'],
  'mp-error': ['err', 'No se pudo completar el pago con Mercado Pago. Probá de nuevo o pagá por transferencia.'],
};

export default async function Inquilino({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ ok?: string; editar?: string }> }) {
  const { token } = await params;
  const sp = await searchParams;
  const P = loadPortal(token);
  if (!P) notFound();
  const { p, biz, c, unit, tenant, guarantors } = P;
  touchPortal(token);
  const conf = gconf(biz);
  const editing = !p.filled_at || sp.editar === '1';
  const d = today();
  if (c.status === 'vigente') ensureRents(biz.id);
  const rents = db().prepare('SELECT * FROM g_rents WHERE contract_id = ? AND period <= ? ORDER BY period DESC LIMIT 18').all(c.id, d.slice(0, 7) > c.start.slice(0, 7) ? d.slice(0, 7) : c.start.slice(0, 7)) as unknown as (GRent & { notified_at: number | null; receipt_no: number | null })[];
  const pending = rents.filter((r) => r.status !== 'pagado');
  const mpOn = !!(conf.mp_on && conf.mp_token) && c.currency === 'ARS';
  const hasTransfer = !!(conf.alias || conf.cbu);
  const bizWa = biz.whatsapp ? waLink(biz.whatsapp, `Hola, soy ${tenant?.name ?? 'el inquilino'} de ${unit.name}.\n${SITE_URL}/gestion/contratos/${c.id}`) : null;
  const g = (i: number) => guarantors[i];
  const bills = db().prepare(
    `SELECT id, kind, category, amount, due, payer, share, status, approval, source, review_note, note FROM g_bills
     WHERE business_id = ? AND unit_id = ? AND (((payer = 'inquilino' OR (payer = 'propietario' AND share < 100)) AND approval = 'aprobado' AND (status = 'pendiente' OR paid_at > ?)) OR (contract_id = ? AND source = 'inquilino'))
     ORDER BY status = 'pagado', COALESCE(due, '9999'), id DESC LIMIT 25`,
  ).all(biz.id, unit.id, Date.now() - 90 * 864e5, c.id) as { id: number; kind: string; category: string; amount: number; due: string | null; payer: string; share: number; status: string; approval: string; source: string; review_note: string | null; note: string | null }[];

  return (
    <div className="gport">
      <header className="gport-head">
        {biz.logo ? <img src={biz.logo} alt="" className="gport-logo" /> : <span className="gport-ini" aria-hidden>{biz.name.slice(0, 1).toUpperCase()}</span>}
        <div><b>{biz.name}</b><span><img src="/icons/ges-96.png" alt="" width={16} height={16} /> inmoya Gestión</span></div>
        {bizWa && <a className="btn gwa sm" href={bizWa} target="_blank" rel="noopener">WhatsApp</a>}
      </header>

      <main className="gport-main">
        <section className="gport-hero">
          <p className="small muted" style={{ margin: 0 }}>Tu alquiler</p>
          <h1>{unit.name}</h1>
          {unit.address && <p style={{ margin: 0 }}>{unit.address}</p>}
          {c.status === 'borrador'
            ? <p className="small" style={{ margin: '6px 0 0' }}>{biz.name} está preparando el contrato.</p>
            : <p className="small" style={{ margin: '6px 0 0' }}>{money(c.rent, c.currency)} por mes, hasta el día {c.pay_day} · del {fmtDate(c.start)} al {fmtDate(c.end)}</p>}
        </section>

        {sp.ok && OK[sp.ok] && <div className={OK[sp.ok][0]} role="status">{OK[sp.ok][1]}</div>}

        {editing ? (
          <form action={submitTenantData} className="card gport-form" id="datos">
            <input type="hidden" name="token" value={token} />
            <h2>{p.filled_at ? 'Tus datos' : 'Completá tus datos para el contrato'}</h2>
            <p className="small muted" style={{ margin: 0 }}>Solo los ve {biz.name}. Los usa para armar el contrato y los recibos.</p>
            <label className="fld"><span>Nombre y apellido</span><input className="inp" name="name" defaultValue={tenant?.name ?? ''} required minLength={3} maxLength={120} autoComplete="name" /></label>
            <div className="f2">
              <label className="fld"><span>DNI</span><input className="inp" name="doc" defaultValue={tenant?.doc ?? ''} required inputMode="numeric" maxLength={20} /></label>
              <label className="fld"><span>CUIT o CUIL <small className="muted">(si tenés)</small></span><input className="inp" name="cuit" defaultValue={tenant?.cuit ?? ''} inputMode="numeric" maxLength={20} /></label>
            </div>
            <label className="fld"><span>Domicilio actual</span><input className="inp" name="address" defaultValue={tenant?.address ?? ''} maxLength={200} autoComplete="street-address" /></label>
            <div className="f2">
              <label className="fld"><span>WhatsApp</span><input className="inp" name="whatsapp" defaultValue={tenant?.whatsapp ?? ''} inputMode="tel" maxLength={30} autoComplete="tel" /></label>
              <label className="fld"><span>Email</span><input className="inp" name="email" type="email" defaultValue={tenant?.email ?? ''} maxLength={120} autoComplete="email" /></label>
            </div>
            {[0, 1].map((i) => (
              <details className="gmore" key={i} open={!!g(i) || (i === 0 && !p.filled_at)}>
                <summary>{i === 0 ? 'Garante (opcional)' : 'Otro garante (opcional)'}</summary>
                <div style={{ display: 'grid', gap: 10, marginTop: 10 }}>
                  <label className="fld"><span>Nombre y apellido</span><input className="inp" name={`g${i + 1}_name`} defaultValue={g(i)?.name ?? ''} maxLength={120} /></label>
                  <div className="f2">
                    <label className="fld"><span>DNI</span><input className="inp" name={`g${i + 1}_doc`} defaultValue={g(i)?.doc ?? ''} inputMode="numeric" maxLength={20} /></label>
                    <label className="fld"><span>WhatsApp</span><input className="inp" name={`g${i + 1}_whatsapp`} defaultValue={g(i)?.whatsapp ?? ''} inputMode="tel" maxLength={30} /></label>
                  </div>
                  <label className="fld"><span>Domicilio</span><input className="inp" name={`g${i + 1}_address`} defaultValue={g(i)?.address ?? ''} maxLength={200} /></label>
                  <label className="fld"><span>Email</span><input className="inp" name={`g${i + 1}_email`} type="email" defaultValue={g(i)?.email ?? ''} maxLength={120} /></label>
                  <label className="fld"><span>Garantía que ofrece <small className="muted">(propiedad, recibo de sueldo, seguro de caución…)</small></span><input className="inp" name={`g${i + 1}_notes`} defaultValue={g(i)?.notes ?? ''} maxLength={300} /></label>
                </div>
              </details>
            ))}
            <div><button className="btn btn-primary">{p.filled_at ? 'Guardar cambios' : 'Enviar mis datos'}</button></div>
          </form>
        ) : (
          <>
            {c.status === 'vigente' && (
              <section className="card" id="cuotas">
                <h2>Tus cuotas</h2>
                {!rents.length && <p className="small muted" style={{ margin: 0 }}>Todavía no hay cuotas para mostrar.</p>}
                <ul className="gport-rents">
                  {rents.map((r) => {
                    const s = r.status === 'parcial' ? 'parcial' : rentState(r);
                    return (
                      <li key={r.id}>
                        <div><b>{fmtPeriod(r.period)}</b><span className="small muted">{r.status === 'pagado' ? `Pagado${r.paid_at ? ` el ${new Date(r.paid_at).toLocaleDateString('es-AR')}` : ''}` : `Vence el ${fmtDate(r.due)}`}</span></div>
                        <div className="gport-amt">{money(r.status === 'pagado' ? r.paid || r.amount : r.amount - r.paid, c.currency)}<StatePill s={s} /></div>
                        <div className="gport-act">
                          {r.status === 'pagado' || r.status === 'parcial' ? <a className="btn btn-line sm" href={`/gestion/inquilino/${token}/recibo/${r.id}`}>Recibo</a> : null}
                          {r.status !== 'pagado' && mpOn && <form action={tenantPayMP}><input type="hidden" name="token" value={token} /><input type="hidden" name="rent" value={r.id} /><button className="btn btn-primary sm">Pagar con Mercado Pago</button></form>}
                          {r.status !== 'pagado' && (r.notified_at
                            ? <span className="small muted">Avisaste que pagaste</span>
                            : <form action={tenantNotifyPaid}><input type="hidden" name="token" value={token} /><input type="hidden" name="rent" value={r.id} /><button className="btn btn-line sm">Ya pagué</button></form>)}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}
            {c.status === 'vigente' && pending.length > 0 && hasTransfer && (
              <section className="card">
                <h2>Pagar por transferencia</h2>
                <dl className="gdl">
                  {conf.alias && <><dt>Alias</dt><dd><b>{conf.alias}</b></dd></>}
                  {conf.cbu && <><dt>CBU / CVU</dt><dd>{conf.cbu}</dd></>}
                  {conf.titular && <><dt>Titular</dt><dd>{conf.titular}</dd></>}
                  {conf.banco && <><dt>Banco</dt><dd>{conf.banco}</dd></>}
                </dl>
                <p className="small muted" style={{ margin: 0 }}>Después de transferir, tocá &quot;Ya pagué&quot; en la cuota.</p>
              </section>
            )}
            <section className="card" id="gastos">
              <h2>Gastos e impuestos</h2>
              {!bills.length && <p className="small muted" style={{ margin: 0 }}>No hay impuestos ni gastos para mostrar.</p>}
              <ul className="gport-rents">
                {bills.map((b) => (
                  <li key={b.id}>
                    <div><b>{billLabel(b.kind)}</b><span className="small muted">{catLabel(b.category)}{b.due ? ` · ${b.status === 'pagado' ? '' : 'vence '}${fmtDate(b.due)}` : ''}{b.payer === 'propietario' ? (b.share < 100 ? ` · lo paga el propietario; te toca el ${100 - b.share}%` : ' · lo paga el propietario') : b.share < 100 ? ` · te toca el ${b.share}%, el resto lo pone el propietario` : ''}</span>{b.note && <span className="small muted">{b.note}</span>}</div>
                    <div className="gport-amt">{b.amount ? money(b.source === 'inquilino' && b.payer === 'propietario' ? b.amount : billPart(b, 'inquilino')) : '—'}{b.approval === 'pendiente' ? <span className="pill w">En revisión</span> : b.approval === 'rechazado' ? <span className="pill b">Rechazado</span> : <StatePill s={b.status === 'pagado' ? 'pagado' : b.due && b.due < d ? 'vencido' : 'pendiente'} />}</div>
                    {b.approval === 'rechazado' && b.review_note && <div className="gport-act small muted">Motivo: {b.review_note}</div>}
                    {b.status !== 'pagado' && b.approval === 'aprobado' && b.payer === 'inquilino' && (
                      <form action={tenantPayBill} className="gport-act">
                        <input type="hidden" name="token" value={token} /><input type="hidden" name="bill" value={b.id} />
                        <FilePick name="receipt" label="📎 Comprobante" accept="image/*,application/pdf" />
                        <button className="btn btn-line sm">Ya lo pagué</button>
                      </form>
                    )}
                  </li>
                ))}
              </ul>
              <details className="gmore">
                <summary>Cargar un gasto</summary>
                <form action={tenantAddBill} className="gport-form" style={{ marginTop: 10 }}>
                  <input type="hidden" name="token" value={token} />
                  <label className="fld"><span>Qué es</span><KindSelect defaultValue="reparacion" /></label>
                  <div className="f2">
                    <label className="fld"><span>Monto</span><input className="inp" name="amount" inputMode="numeric" placeholder="25.000" /></label>
                    <label className="fld"><span>Fecha</span><input className="inp" name="date" type="date" defaultValue={d} /></label>
                  </div>
                  <label className="fld"><span>¿A quién le corresponde pagarlo?</span><select className="inp" name="payer" defaultValue="propietario"><option value="propietario">Al propietario (pido que me lo reintegren)</option><option value="inquilino">A mí (es para que quede registrado)</option></select></label>
                  <label className="fld"><span>Detalle</span><input className="inp" name="note" maxLength={300} placeholder="Ej.: cambio de flexible del calefón" /></label>
                  <FilePick name="receipt" label="📎 Foto o PDF del comprobante" accept="image/*,application/pdf" />
                  <label className="row small" style={{ alignItems: 'center', gap: 8 }}><input type="checkbox" name="paid" defaultChecked /> Ya lo pagué</label>
                  <p className="small muted" style={{ margin: 0 }}>Las fotos se achican solas para que pesen poco. Le llega a {biz.name} para que lo apruebe.</p>
                  <div><button className="btn btn-primary">Enviar gasto</button></div>
                </form>
              </details>
            </section>
            {tenant && c.status !== 'borrador' && (
              <section className="card">
                <h2>Tus reportes</h2>
                <p className="small muted" style={{ margin: 0 }}>Lo que pagaste y lo que te queda pendiente en cada mes, para descargar en PDF.</p>
                <div className="row">
                  {[0, -1, -2].map((n) => addMonths(d.slice(0, 8) + '01', n).slice(0, 7)).filter((per) => per >= c.start.slice(0, 7)).map((per) => (
                    <a key={per} className="btn btn-line sm" href={`/gestion/reporte/${reportToken(biz.id, 'inquilino', tenant.id, per)}`}>{fmtPeriod(per)}</a>
                  ))}
                </div>
              </section>
            )}
            <section className="card">
              <div className="row sb"><h2 style={{ margin: 0 }}>Tus datos</h2><a href={`/gestion/inquilino/${token}?editar=1#datos`} className="btn btn-line sm">Cambiar</a></div>
              <dl className="gdl">
                <dt>Nombre</dt><dd>{tenant?.name}</dd>
                <dt>DNI</dt><dd>{tenant?.doc ?? '—'}</dd>
                <dt>Garantes</dt><dd>{guarantors.length ? guarantors.map((x) => x.name).join(', ') : '—'}</dd>
              </dl>
            </section>
            <PortalInstall name={biz.name} />
          </>
        )}
      </main>
      <footer className="gport-foot">Este link es personal: no lo compartas. · inmoya Gestión</footer>
    </div>
  );
}
