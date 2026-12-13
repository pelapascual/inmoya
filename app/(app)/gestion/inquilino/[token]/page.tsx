import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { db } from '@/lib/server/db';
import { ensureRents, rentState, type GRent } from '@/lib/server/gestion';
import { gconf, loadPortal, touchPortal } from '@/lib/server/portal';
import { submitTenantData, tenantNotifyPaid, tenantPayMP } from '@/lib/server/actions/portal';
import { waLink } from '@/lib/server/billing';
import { StatePill } from '@/components/gestion/Wa';
import { fmtDate, fmtPeriod, money, today } from '@/lib/gestion';
import { PortalInstall } from '@/components/gestion/PortalInstall';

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
  const bizWa = biz.whatsapp ? waLink(biz.whatsapp, `Hola, soy ${tenant?.name ?? 'el inquilino'} de ${unit.name}.`) : null;
  const g = (i: number) => guarantors[i];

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
