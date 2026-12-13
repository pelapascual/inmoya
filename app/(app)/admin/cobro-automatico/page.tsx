import type { Metadata } from 'next';
import { db } from '@/lib/server/db';
import { money, payInfo } from '@/lib/server/billing';
import { arcaConf, mask, mpConf, mpToken } from '@/lib/server/payconf';
import { SUB_STATUS, type Sub } from '@/lib/server/mp';
import { COND_IVA, TIPO_CBTE, arcaReady, checkCert, invoiceNumber, invoiceUrl, type Invoice } from '@/lib/server/arca';
import { invoiceNow, makeCsr, saveArca, saveMp, testArca, testMp, uploadCrt } from '@/lib/server/actions/cobroauto';
import { DEFAULT_PLANS, type Plan } from '@/lib/plans';
import { getSetting } from '@/lib/server/db';

export const metadata: Metadata = { title: 'Mercado Pago y factura' };

const TABS = [['mp', 'Mercado Pago'], ['arca', 'Factura ARCA'], ['facturas', 'Facturas emitidas'], ['guia', 'Guía paso a paso']] as const;
const SITE = (process.env.SITE_URL || 'https://inmoya.com.ar').replace(/\/$/, '');

export default async function CobroAuto({ searchParams }: { searchParams: Promise<{ tab?: string; ok?: string; err?: string }> }) {
  const sp = await searchParams;
  const tab = TABS.some(([k]) => k === sp.tab) ? sp.tab! : 'mp';
  const mc = mpConf();
  const tokenFromEnv = !!process.env.MP_ACCESS_TOKEN;
  const pay = payInfo();
  const ac = arcaConf();
  let cert: { vto: Date; sub: string } | null = null;
  try { if (ac.crt && ac.key) cert = checkCert(ac.crt, ac.key); } catch { cert = null; }
  const d = (ms: number | null | undefined) => (ms ? new Date(ms).toLocaleDateString('es-AR', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
  const plans = getSetting<Plan[]>('plans', DEFAULT_PLANS);

  return (
    <>
      <div className="ap-head">
        <div>
          <h1>Mercado Pago y factura</h1>
          <p>Cobro automático: cuando entra un pago, se activa solo lo pagado y sale la factura. Todo arranca apagado.</p>
        </div>
      </div>
      {sp.ok && <div className="okmsg" role="status">{sp.ok}</div>}
      {sp.err && <div className="err" role="alert">{sp.err}</div>}
      <div className="kpis">
        <div className="card"><span className="small muted">Pago con Mercado Pago</span><b>{mpToken() && pay.mp_on ? '🟢 Prendido' : '⚪ Apagado'}</b></div>
        <div className="card"><span className="small muted">Débito automático de planes</span><b>{mpToken() && mc.subs_on ? '🟢 Prendido' : '⚪ Apagado'}</b></div>
        <div className="card"><span className="small muted">Pausa por falta de pago</span><b>{mc.pause_on ? `🟢 A los ${mc.grace_days} días` : '⚪ Apagada'}</b></div>
        <div className="card"><span className="small muted">Factura electrónica</span><b>{ac.on && arcaReady(ac) ? `🟢 ${TIPO_CBTE[ac.cond === 'monotributo' ? 11 : 6]}` : '⚪ Apagada'}</b></div>
      </div>
      <div className="row" role="tablist" aria-label="Secciones">
        {TABS.map(([k, l]) => <a key={k} href={`/admin/cobro-automatico?tab=${k}`} className="chip" aria-pressed={tab === k} style={{ textDecoration: 'none' }}>{l}</a>)}
      </div>

      {tab === 'mp' && (
        <div className="two">
          <form action={saveMp} className="card" style={{ display: 'grid', gap: 12 }}>
            <h2>Credenciales</h2>
            <p className="small muted" style={{ margin: 0 }}>Se guardan en el servidor, nunca en el código. Por seguridad, después de guardarlas solo se ven los últimos 4 caracteres.</p>
            <label className="fld"><span>Access Token de producción {mpToken() && <b>· cargado {tokenFromEnv ? '(desde cPanel)' : mask(mc.token)}</b>}</span>
              <input className="inp" name="token" type="password" autoComplete="off" placeholder={mpToken() ? 'Dejalo vacío para no cambiarlo' : 'APP_USR-…'} /></label>
            {mc.token && <label className="row small"><input type="checkbox" name="del_token" /> Borrar el Access Token guardado</label>}
            <label className="fld"><span>Clave secreta de webhooks (recomendada) {mc.secret && <b>· cargada {mask(mc.secret)}</b>}</span>
              <input className="inp" name="secret" type="password" autoComplete="off" placeholder={mc.secret ? 'Dejala vacía para no cambiarla' : 'La da Mercado Pago al configurar Webhooks'} /></label>
            {mc.secret && <label className="row small"><input type="checkbox" name="del_secret" /> Borrar la clave secreta</label>}
            <div className="small" style={{ background: 'var(--card)', padding: 10, borderRadius: 10 }}>
              URL para avisos (Webhooks) en Mercado Pago:<br /><code style={{ userSelect: 'all' }}>{SITE}/api/pagos/mp</code><br />
              Eventos: <b>Pagos</b>, <b>Planes y suscripciones</b>.
            </div>
            <h2>Qué se prende</h2>
            <label className="row"><input type="checkbox" name="mp_on" defaultChecked={pay.mp_on} disabled={!mpToken()} /> <span><b>Pagar con Mercado Pago</b>: avisos, destacados, refresh, publicidad y cuotas sueltas. Se activa al instante.</span></label>
            <label className="row"><input type="checkbox" name="subs_on" defaultChecked={mc.subs_on} disabled={!mpToken()} /> <span><b>Débito automático de planes</b>: el negocio se suscribe una vez y Mercado Pago le cobra cada mes.</span></label>
            <label className="row"><input type="checkbox" name="pause_on" defaultChecked={mc.pause_on} /> <span><b>Pausar avisos si no paga el plan</b>. Avisa por mail y vuelven solos al pagar. Los avisos sueltos pagados aparte siguen.</span></label>
            <label className="fld" style={{ maxWidth: 260 }}><span>Días de gracia después del vencimiento</span><input className="inp" name="grace_days" type="number" min={1} max={30} defaultValue={mc.grace_days} /></label>
            <div className="row"><button className="btn btn-primary">Guardar</button></div>
          </form>
          <section className="card" style={{ display: 'grid', gap: 12, alignContent: 'start' }}>
            <h2>Probar la conexión</h2>
            <p className="small muted" style={{ margin: 0 }}>Se fija que la credencial ande. No cobra nada.</p>
            <form action={testMp}><button className="btn btn-line" disabled={!mpToken()}>Probar con Mercado Pago</button></form>
            <h2>Suscripciones de los negocios</h2>
            {(() => {
              const rows = db().prepare("SELECT id, name, plan, plan_until, settings FROM businesses WHERE settings LIKE '%mp_sub%' ORDER BY name").all() as { id: number; name: string; plan: string; plan_until: number | null; settings: string }[];
              if (!rows.length) return <div className="empty"><strong>Todavía ninguna</strong><span>Cuando un negocio active el débito automático desde su panel (Plan), aparece acá.</span></div>;
              return (
                <div className="tbl-wrap"><table className="tbl">
                  <thead><tr><th>Negocio</th><th>Plan</th><th>Monto</th><th>Estado</th><th>Pagado hasta</th></tr></thead>
                  <tbody>{rows.map((r) => {
                    const s = (JSON.parse(r.settings) as { mp_sub: Sub }).mp_sub;
                    return <tr key={r.id}><td>{r.name}</td><td>{plans.find((p) => p.id === s.plan)?.name ?? s.plan}</td><td>{money(s.amount)}</td><td>{SUB_STATUS[s.status] ?? s.status}</td><td>{d(r.plan_until)}</td></tr>;
                  })}</tbody>
                </table></div>
              );
            })()}
          </section>
        </div>
      )}

      {tab === 'arca' && (
        <div className="two">
          <form action={saveArca} className="card" style={{ display: 'grid', gap: 12 }}>
            <h2>Tus datos fiscales</h2>
            <div className="f2">
              <label className="fld"><span>CUIT</span><input className="inp" name="cuit" defaultValue={ac.cuit} inputMode="numeric" placeholder="20-12345678-9" /></label>
              <label className="fld"><span>Condición</span><select className="inp" name="cond" defaultValue={ac.cond}><option value="monotributo">Monotributo (Factura C)</option><option value="ri">Responsable inscripto (Factura A/B)</option></select><span className="small muted">Con responsable inscripto, los precios del sitio pasan a mostrar “+ IVA”.</span></label>
              <label className="fld"><span>Razón social o nombre</span><input className="inp" name="razon" defaultValue={ac.razon} /></label>
              <label className="fld"><span>Punto de venta (Web Services)</span><input className="inp" name="pv" type="number" min={1} max={99999} defaultValue={ac.pv || ''} placeholder="Ej: 3" /></label>
              <label className="fld"><span>Domicilio comercial</span><input className="inp" name="domicilio" defaultValue={ac.domicilio} /></label>
              <label className="fld"><span>Inicio de actividades</span><input className="inp" name="inicio" type="date" defaultValue={ac.inicio} /></label>
              <label className="fld"><span>Ingresos Brutos (opcional)</span><input className="inp" name="iibb" defaultValue={ac.iibb} /></label>
              <label className="fld"><span>Ambiente</span><select className="inp" name="prod" defaultValue={ac.prod ? 'prod' : 'homo'}><option value="prod">Producción (facturas reales)</option><option value="homo">Homologación (pruebas)</option></select></label>
            </div>
            <label className="row"><input type="checkbox" name="on" defaultChecked={ac.on} disabled={!arcaReady(ac)} /> <span><b>Emitir factura sola</b> cada vez que se acredita un pago, y mandarla por mail al negocio.</span></label>
            {!arcaReady(ac) && <p className="small muted" style={{ margin: 0 }}>Para prenderla faltan: {[!ac.cuit && 'CUIT', !ac.razon && 'razón social', !ac.pv && 'punto de venta', !ac.crt && 'certificado'].filter(Boolean).join(', ')}.</p>}
            <div className="row"><button className="btn btn-primary">Guardar</button></div>
          </form>
          <section className="card" style={{ display: 'grid', gap: 12, alignContent: 'start' }}>
            <h2>Certificado digital</h2>
            <p className="small muted" style={{ margin: 0 }}>inmoya genera la clave (queda guardada solo en tu servidor) y un pedido de certificado. Lo subís en ARCA, te devuelve el certificado y lo cargás acá. Seguí la guía paso a paso.</p>
            <ol className="small" style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 10 }}>
              <li>
                <form action={makeCsr} className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                  <button className="btn btn-line" disabled={!ac.cuit || !ac.razon}>{ac.csr ? 'Generar otro pedido' : 'Generar pedido de certificado'}</button>
                  {ac.crt && <label className="row small"><input type="checkbox" name="confirm" /> Sí, reemplazar el certificado actual</label>}
                </form>
              </li>
              <li>{ac.csr ? <a className="btn btn-line" href="/api/admin/arca-csr">Bajar pedido (inmoya-arca.csr)</a> : <span className="muted">Bajar el pedido (aparece cuando lo generes)</span>}</li>
              <li>
                <form action={uploadCrt} style={{ display: 'grid', gap: 8 }}>
                  <span>Subir el certificado que te da ARCA (.crt):</span>
                  <input type="file" name="crt" accept=".crt,.pem,.cer,text/plain" disabled={!ac.key} />
                  <button className="btn btn-line" disabled={!ac.key}>Cargar certificado</button>
                </form>
              </li>
            </ol>
            {cert ? <div className="okmsg">Certificado cargado ✓ · vence el {cert.vto.toLocaleDateString('es-AR')}</div> : ac.crt ? <div className="err">El certificado cargado no coincide con la clave. Generá un pedido nuevo.</div> : null}
            <h2>Probar la conexión</h2>
            <p className="small muted" style={{ margin: 0 }}>Entra a ARCA con el certificado y lee el último número del punto de venta. No emite ninguna factura.</p>
            <form action={testArca}><button className="btn btn-line" disabled={!arcaReady(ac)}>Probar con ARCA</button></form>
          </section>
        </div>
      )}

      {tab === 'facturas' && (
        <section className="card">
          <h2>Facturas</h2>
          {(() => {
            const rows = db().prepare('SELECT i.*, b.name biz FROM invoices i JOIN businesses b ON b.id = i.business_id ORDER BY i.id DESC LIMIT 200').all() as unknown as (Invoice & { biz: string })[];
            const unbilled = db().prepare("SELECT c.id, c.concept, c.amount, c.paid_at, b.name biz FROM charges c JOIN businesses b ON b.id = c.business_id LEFT JOIN invoices i ON i.charge_id = c.id WHERE c.status = 'pagado' AND c.amount > 0 AND i.id IS NULL ORDER BY c.paid_at DESC LIMIT 50").all() as { id: number; concept: string; amount: number; paid_at: number; biz: string }[];
            return (
              <>
                {!rows.length ? <div className="empty"><strong>Todavía no hay facturas</strong><span>Con la factura prendida, sale una por cada pago acreditado.</span></div> : (
                  <div className="tbl-wrap"><table className="tbl">
                    <thead><tr><th>Comprobante</th><th>Negocio</th><th>Concepto</th><th>Total</th><th>Receptor</th><th>Estado</th><th /></tr></thead>
                    <tbody>{rows.map((i) => (
                      <tr key={i.id}>
                        <td>{TIPO_CBTE[i.tipo]} {i.numero ? invoiceNumber(i) : '—'}{!i.prod && <span className="pill n">prueba</span>}</td>
                        <td>{i.biz}</td><td className="small">{i.concept}</td><td>{money(i.total)}</td>
                        <td className="small">{i.doc_tipo === 80 ? `CUIT ${i.doc_nro} · ${COND_IVA[i.cond] ?? ''}` : 'Consumidor final'}</td>
                        <td className="small">{i.status === 'ok' ? `✓ CAE ${i.cae}` : i.status === 'error' ? <span style={{ color: 'var(--red, #c33)' }}>Error: {i.error}</span> : 'Pendiente'}</td>
                        <td>{i.status === 'ok' ? <a className="btn sm btn-line" href={invoiceUrl(i)} target="_blank">Ver</a> : (
                          <form action={invoiceNow}><input type="hidden" name="charge" value={i.charge_id} /><button className="btn sm btn-line" disabled={!arcaReady(ac)}>Reintentar</button></form>
                        )}</td>
                      </tr>
                    ))}</tbody>
                  </table></div>
                )}
                {unbilled.length > 0 && (
                  <>
                    <h3>Pagos sin factura</h3>
                    <p className="small muted" style={{ margin: 0 }}>Cobros pagados antes de prender la factura (o mientras estaba apagada). Podés facturarlos uno por uno.</p>
                    <div className="tbl-wrap"><table className="tbl">
                      <tbody>{unbilled.map((c) => (
                        <tr key={c.id}><td>{c.biz}</td><td className="small">{c.concept}</td><td>{money(c.amount)}</td><td className="small">{d(c.paid_at)}</td>
                          <td><form action={invoiceNow}><input type="hidden" name="charge" value={c.id} /><button className="btn sm btn-line" disabled={!arcaReady(ac)}>Facturar</button></form></td></tr>
                      ))}</tbody>
                    </table></div>
                  </>
                )}
              </>
            );
          })()}
        </section>
      )}

      {tab === 'guia' && (
        <div className="two">
          <section className="card guia">
            <h2>1. Mercado Pago (unos 10 minutos)</h2>
            <ol>
              <li>Entrá a <a href="https://www.mercadopago.com.ar/developers/panel/app" target="_blank" rel="noopener">Mercado Pago Developers → Tus integraciones</a> con tu cuenta de Mercado Pago y tocá <b>Crear aplicación</b>.</li>
              <li>Nombre: <b>inmoya</b>. Tipo de pago: <b>Pagos online</b>. Producto: <b>Checkout Pro</b> (y marcá también <b>Suscripciones</b> si te lo pregunta).</li>
              <li>Dentro de la aplicación, andá a <b>Credenciales de producción</b> y activalas (te pide rubro y sitio: poné <b>inmoya.com.ar</b>).</li>
              <li>Copiá el <b>Access Token</b> (empieza con <code>APP_USR-</code>) y pegalo acá en la pestaña <b>Mercado Pago</b>. No lo mandes por chat ni por mail.</li>
              <li>En la aplicación, andá a <b>Webhooks → Configurar notificaciones</b>, modo producción. URL: <code>{SITE}/api/pagos/mp</code>. Eventos: <b>Pagos</b> y <b>Planes y suscripciones</b>. Guardá.</li>
              <li>Mercado Pago te muestra una <b>clave secreta</b>: copiala y pegala acá también (sirve para comprobar que los avisos vienen de verdad de Mercado Pago).</li>
              <li>Tocá <b>Probar con Mercado Pago</b>. Si dice "Conectado", prendé <b>Pagar con Mercado Pago</b> y, cuando quieras, el <b>Débito automático</b>.</li>
            </ol>
          </section>
          <section className="card guia">
            <h2>2. Factura electrónica ARCA (unos 20 minutos)</h2>
            <ol>
              <li>Pestaña <b>Factura ARCA</b>: cargá tu CUIT, razón social y domicilio, y guardá.</li>
              <li>En <a href="https://auth.afip.gob.ar/contribuyente_/login.xhtml" target="_blank" rel="noopener">ARCA</a> con tu clave fiscal, entrá a <b>Administración de puntos de venta y domicilios</b> y creá un punto de venta nuevo, tipo <b>Factura electrónica - Monotributo - Web Services</b>. Anotá el número y cargalo acá.</li>
              <li>En ARCA, <b>Administrador de Relaciones de Clave Fiscal</b> → <b>Adherir servicio</b> → <b>ARCA</b> → <b>Servicios interactivos</b> → <b>Administración de Certificados Digitales</b>. (Si ya lo tenés, salteá este paso.)</li>
              <li>Acá tocá <b>Generar pedido de certificado</b> y después <b>Bajar pedido</b>.</li>
              <li>En ARCA, <b>Administración de Certificados Digitales</b> → <b>Agregar alias</b>: alias <b>inmoya</b>, subí el archivo <code>inmoya-arca.csr</code> y tocá <b>Agregar alias</b>. Después bajá el certificado (archivo .crt).</li>
              <li>Acá, <b>Cargar certificado</b> con ese archivo.</li>
              <li>En ARCA, <b>Administrador de Relaciones</b> → <b>Nueva relación</b> → <b>ARCA → Web Services → Facturación electrónica</b>. En "Representante", elegí el certificado <b>inmoya</b> y confirmá.</li>
              <li>Acá tocá <b>Probar con ARCA</b>. Si está todo OK, prendé <b>Emitir factura sola</b>.</li>
            </ol>
            <p className="small muted">Como sos monotributista sale <b>Factura C</b> (sin IVA discriminado). El negocio elige en "Mi negocio" si es consumidor final, monotributista o responsable inscripto, y si cargó su CUIT va en la factura.</p>
          </section>
        </div>
      )}
    </>
  );
}
