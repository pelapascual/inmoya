import type { Metadata } from 'next';
import { requireBusiness } from '@/lib/server/auth';
import { db, now } from '@/lib/server/db';
import { CHARGE_STATUS, expireListings, money, payInfo, prices, refreshPacks, statement } from '@/lib/server/billing';
import { mpEnabled } from '@/lib/server/mp';
import { launch, ownerFreeAvailable } from '@/lib/server/launch';
import { buyForListing, buyRefresh, payWithMP } from '@/lib/server/actions/pagos';
import { CopyBtn, ReceiptForm } from '@/components/app/ReceiptForm';
import { Kpi } from '@/components/app/Charts';
import { STATUS_LABEL } from '@/lib/plans';
import { bumpBalance } from '@/lib/server/bumps';

export const metadata: Metadata = { title: 'Pagos' };

const OK: Record<string, [string, string]> = {
  mp: ['okmsg', '¡Listo! Mercado Pago nos avisó del pago y ya quedó activo.'],
  'mp-pend': ['okmsg', 'Mercado Pago está procesando el pago. Apenas se acredite, se activa solo.'],
  'mp-error': ['err', 'No se pudo completar el pago con Mercado Pago. Probá de nuevo o pagá por transferencia.'],
};

export default async function Pagos({ searchParams }: { searchParams: Promise<{ c?: string; ok?: string }> }) {
  const { biz } = await requireBusiness();
  const sp = await searchParams;
  expireListings();
  const s = statement(biz.id);
  const pay = payInfo();
  const pr = prices();
  const mp = mpEnabled();
  const ownerFree = ownerFreeAvailable(biz.id, biz.kind);
  const facturas = new Map((db().prepare("SELECT id, charge_id, token, tipo, pv, numero FROM invoices WHERE business_id = ? AND status = 'ok'").all(biz.id) as { id: number; charge_id: number; token: string; tipo: number; pv: number; numero: number }[]).map((i) => [i.charge_id, i]));
  const rp = refreshPacks();
  const bal = bumpBalance(biz);
  const focus = Number(sp.c) || 0;
  const t = now();
  const listings = db().prepare(
    `SELECT id, title, tipo, barrio, status, paid_until, featured_until FROM listings WHERE business_id = ? AND status != 'vendida' ORDER BY updated_at DESC LIMIT 50`,
  ).all(biz.id) as { id: number; title: string | null; tipo: string; barrio: string | null; status: string; paid_until: number | null; featured_until: number | null }[];
  const d = (ms: number | null) => (ms ? new Date(ms).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' }) : '');
  return (
    <>
      <div className="ap-head">
        <div>
          <h1>Pagos</h1>
          <p>Tu estado de cuenta, cómo pagar y los avisos que podés publicar por 30 días.</p>
        </div>
      </div>
      {sp.ok && OK[sp.ok] && <div className={OK[sp.ok][0]} role="status">{OK[sp.ok][1]}</div>}

      <div className="kpis">
        <Kpi k="A pagar" n={money(s.debt)}>{s.overdue ? <span className="pill w">{money(s.overdue)} vencido</span> : <span className="small muted">{s.debt ? 'Al día' : 'Nada pendiente'}</span>}</Kpi>
        <Kpi k="Pagado en total" n={money(s.paid)}><span className="small muted">Desde que te sumaste</span></Kpi>
        <Kpi k="Avisos pagos activos" n={listings.filter((l) => l.paid_until && l.paid_until > t).length}><span className="small muted">Duran 30 días cada uno</span></Kpi>
      </div>

      <div className="two">
        <section className="card" aria-label="Estado de cuenta">
          <h2>Estado de cuenta</h2>
          {!s.rows.length && <div className="empty"><strong>No tenés cobros</strong><span>Cuando publiques un aviso pago o tu plan tenga cuota, aparece acá.</span></div>}
          <div>
            {s.rows.map((c) => {
              const open = c.status === 'pendiente' || c.status === 'rechazado';
              const late = open && c.due_at && c.due_at < t;
              return (
                <div key={c.id} className={`chg${c.id === focus && open ? ' hl' : ''}`} id={`c${c.id}`}>
                  <div>
                    <b>{c.concept}</b>
                    <div className="small muted">
                      {c.status === 'pagado' ? `Pagado el ${d(c.paid_at)}${c.method ? ' · ' + c.method : ''}` : open ? `Vence el ${d(c.due_at)}` : `Enviado el ${d(c.informed_at)}`}
                    </div>
                  </div>
                  <div className="amt">{money(c.amount)}<div><span className={`pill ${c.status === 'pagado' ? '' : c.status === 'informado' ? 'b' : late || c.status === 'rechazado' ? 'w' : 'n'}`}>{late ? 'Vencido' : CHARGE_STATUS[c.status]}</span></div></div>
                  {facturas.get(c.id) && <div className="act"><a className="small" href={`/factura/${facturas.get(c.id)!.id}?t=${facturas.get(c.id)!.token}`} target="_blank">Ver factura ↗</a></div>}
                  {c.status === 'rechazado' && c.reject_reason && <div className="act err">Motivo: {c.reject_reason}</div>}
                  {(open || c.status === 'informado') && (
                    <div className="act" style={{ display: 'grid', gap: 8 }}>
                      <ReceiptForm id={c.id} again={c.status === 'informado'} />
                      {c.receipt && <a className="small" href={`/api/pagos/comprobante?id=${c.id}`} target="_blank">Ver comprobante enviado</a>}
                      {mp && open && <form action={payWithMP}><input type="hidden" name="id" value={c.id} /><button className="btn sm btn-mint">Pagar con Mercado Pago</button></form>}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        <div style={{ display: 'grid', gap: 16, alignContent: 'start' }}>
          <section className="payhow" aria-label="Cómo pagar">
            <h2>Cómo pagar</h2>
            {pay.alias ? (
              <div className="alias">
                <b>{pay.alias}</b>
                <CopyBtn text={pay.alias} label="Copiar alias" />
                <span>{[pay.holder, pay.bank, pay.cuit && 'CUIT ' + pay.cuit].filter(Boolean).join(' · ')}{pay.cvu ? ` · CVU ${pay.cvu}` : ''}</span>
              </div>
            ) : (
              <div className="alias"><span>El equipo de inmoya todavía no cargó el alias. Escribinos y te lo pasamos.</span></div>
            )}
            <ol>
              <li>Transferí el monto exacto desde tu banco o billetera.</li>
              <li>Tocá <b>Elegir comprobante</b> en el cobro y subí la captura.</li>
              <li>Lo revisamos y se activa. Te avisamos por acá.</li>
            </ol>
            {mp && <p className="small" style={{ margin: 0, color: '#ead9e0' }}>También podés pagar con Mercado Pago y se activa al instante.</p>}
          </section>

          <section className="card" aria-label="Refresh" id="refresh">
            <h2>Refresh: subí tus propiedades</h2>
            <p className="small muted" style={{ margin: 0 }}>
              Cada refresh vuelve a poner una propiedad arriba de todo en &quot;Más nuevas&quot;, cuando vos quieras.
              {bal.included ? ` Tu plan trae ${bal.included} por mes (te quedan ${bal.leftPlan}).` : ''} Los que comprás aparte no vencen{bal.extra ? `: tenés ${bal.extra}` : ''}.
            </p>
            <form action={buyRefresh} className="buy">
              <button className="btn btn-line" name="pack" value="s"><b>{money(pr.refresh_s)}</b><span>{rp.s} refresh</span></button>
              <button className="btn btn-primary" name="pack" value="l"><b>{money(pr.refresh_l)}</b><span>{rp.l} refresh</span></button>
            </form>
          </section>

          <section className="card" aria-label="Avisos por 30 días">
            <h2>Publicá por aviso</h2>
            <p className="small muted" style={{ margin: 0 }}>Como en los clasificados: pagás un aviso y queda publicado 30 días. Sin plan ni permanencia.</p>
            {!listings.length && <p className="small muted">Primero cargá la propiedad en <a href="/panel/propiedades/nueva">Cargar propiedad</a>.</p>}
            {listings.slice(0, 8).map((l) => {
              const paid = l.paid_until && l.paid_until > t;
              const name = l.title || `${l.tipo}${l.barrio ? ' en ' + l.barrio : ''}`;
              return (
                <div key={l.id} style={{ display: 'grid', gap: 6, borderTop: '1px solid var(--line)', paddingTop: 10 }}>
                  <div className="row sb"><b className="small">{name}</b><span className="pill n">{paid ? `Hasta ${d(l.paid_until)}` : STATUS_LABEL[l.status] ?? l.status}</span></div>
                  <form action={buyForListing} className="buy">
                    <input type="hidden" name="id" value={l.id} />
                    {paid ? (
                      <>
                        <button className="btn btn-line" name="kind" value="renov"><b>{money(pr.renov)}</b><span>Sumar 30 días más</span></button>
                        {launch().biz_feature && <button className="btn btn-line" name="kind" value="destacado"><b>{money(pr.destacado)}</b><span>Destacarlo 30 días</span></button>}
                      </>
                    ) : (
                      <>
                        {l.status !== 'vencida' && ownerFree ? (
                          <button className="btn btn-primary" name="kind" value="aviso"><b>Gratis</b><span>Tu primer aviso, {launch().owner_free_days} días</span></button>
                        ) : (
                          <button className="btn btn-line" name="kind" value={l.status === 'vencida' ? 'renov' : 'aviso'}><b>{money(l.status === 'vencida' ? pr.renov : pr.aviso)}</b><span>{l.status === 'vencida' ? 'Renovar 30 días' : 'Aviso simple 30 días'}</span></button>
                        )}
                        {launch().biz_feature && <button className="btn btn-primary" name="kind" value="aviso_dest"><b>{money(pr.aviso_dest)}</b><span>Destacado 30 días</span></button>}
                      </>
                    )}
                  </form>
                </div>
              );
            })}
          </section>
        </div>
      </div>
    </>
  );
}
