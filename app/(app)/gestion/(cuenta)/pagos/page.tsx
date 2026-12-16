import { requireBusiness } from '@/lib/server/auth';
import { db, now } from '@/lib/server/db';
import { CHARGE_STATUS, money, payInfo, type Charge } from '@/lib/server/billing';
import { mpEnabled } from '@/lib/server/mp';
import { payWithMP } from '@/lib/server/actions/pagos';
import { CopyBtn, ReceiptForm } from '@/components/app/ReceiptForm';

export const metadata = { title: 'Pagos' };

const OK: Record<string, [string, string]> = {
  mp: ['okmsg', '¡Listo! Mercado Pago nos avisó del pago y tu abono ya quedó activo.'],
  'mp-pend': ['okmsg', 'Mercado Pago está procesando el pago. Apenas se acredite, se activa solo.'],
  'mp-error': ['err', 'No se pudo completar el pago con Mercado Pago. Probá de nuevo o pagá por transferencia.'],
};

/** Los pagos de inmoya Gestión, aparte de los de Negocios. */
export default async function PagosGestion({ searchParams }: { searchParams: Promise<{ c?: string; ok?: string }> }) {
  const sp = await searchParams;
  const { biz } = await requireBusiness('/gestion/alta');
  const rows = db().prepare("SELECT * FROM charges WHERE business_id = ? AND kind = 'gestion' AND status != 'anulado' ORDER BY created_at DESC LIMIT 60").all(biz.id) as unknown as Charge[];
  const facturas = new Map((db().prepare("SELECT i.id, i.charge_id, i.token FROM invoices i JOIN charges c ON c.id = i.charge_id WHERE i.business_id = ? AND i.status = 'ok' AND c.kind = 'gestion'").all(biz.id) as { id: number; charge_id: number; token: string }[]).map((i) => [i.charge_id, i]));
  const pay = payInfo();
  const mp = mpEnabled();
  const t = now();
  const focus = Number(sp.c) || 0;
  const debt = rows.filter((r) => ['pendiente', 'rechazado', 'informado'].includes(r.status)).reduce((a, r) => a + r.amount, 0);
  const d = (ms: number | null) => (ms ? new Date(ms).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' }) : '');
  return (
    <>
      <div className="ap-head"><div><h1>Pagos</h1><p>El abono de inmoya Gestión: lo que tenés que pagar, cómo pagarlo y tus facturas.</p></div></div>
      {sp.ok && OK[sp.ok] && <div className={OK[sp.ok][0]} role="status">{OK[sp.ok][1]}</div>}
      <div className="two">
        <section className="card" aria-label="Estado de cuenta">
          <div className="row sb"><h2>Estado de cuenta</h2>{debt > 0 && <span className="pill w">{money(debt)} a pagar</span>}</div>
          {!rows.length && <div className="empty"><strong>No tenés cobros</strong><span>Durante la prueba gratis no pagás nada.</span></div>}
          <div>
            {rows.map((c) => {
              const open = c.status === 'pendiente' || c.status === 'rechazado';
              const late = open && c.due_at && c.due_at < t;
              const f = facturas.get(c.id);
              return (
                <div key={c.id} className={`chg${c.id === focus && open ? ' hl' : ''}`} id={`c${c.id}`}>
                  <div><b>{c.concept}</b><div className="small muted">{c.status === 'pagado' ? `Pagado el ${d(c.paid_at)}${c.method ? ' · ' + c.method : ''}` : open ? `Vence el ${d(c.due_at)}` : `Enviado el ${d(c.informed_at)}`}</div></div>
                  <div className="amt">{money(c.amount)}<div><span className={`pill ${c.status === 'pagado' ? '' : c.status === 'informado' ? 'b' : late || c.status === 'rechazado' ? 'w' : 'n'}`}>{late ? 'Vencido' : CHARGE_STATUS[c.status]}</span></div></div>
                  {f && <div className="act"><a className="small" href={`/factura/${f.id}?t=${f.token}`} target="_blank">Ver factura ↗</a></div>}
                  {c.status === 'rechazado' && c.reject_reason && <div className="act err">Motivo: {c.reject_reason}</div>}
                  {(open || c.status === 'informado') && (
                    <div className="act" style={{ display: 'grid', gap: 8 }}>
                      <ReceiptForm id={c.id} again={c.status === 'informado'} />
                      {c.receipt && <a className="small" href={`/api/pagos/comprobante?id=${c.id}`} target="_blank">Ver comprobante enviado</a>}
                      {mp && open && <form action={payWithMP}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="from" value="gestion" /><button className="btn sm btn-mint">Pagar con Mercado Pago</button></form>}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
        <section className="payhow" aria-label="Cómo pagar">
          <h2>Cómo pagar</h2>
          {pay.alias ? (
            <div className="alias"><b>{pay.alias}</b><CopyBtn text={pay.alias} label="Copiar alias" /><span>{[pay.holder, pay.bank, pay.cuit && 'CUIT ' + pay.cuit].filter(Boolean).join(' · ')}{pay.cvu ? ` · CVU ${pay.cvu}` : ''}</span></div>
          ) : <div className="alias"><span>El equipo de inmoya todavía no cargó el alias. Escribinos y te lo pasamos.</span></div>}
          <ol>
            <li>Transferí el monto exacto desde tu banco o billetera.</li>
            <li>Tocá <b>Elegir comprobante</b> en el cobro y subí la captura.</li>
            <li>Lo revisamos y se activa. Te avisamos por mail.</li>
          </ol>
          {mp && <p className="small" style={{ margin: 0, color: '#ead9e0' }}>También podés pagar con Mercado Pago y se activa al instante.</p>}
        </section>
      </div>
    </>
  );
}
