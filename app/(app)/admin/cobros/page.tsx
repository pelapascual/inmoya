import type { Metadata } from 'next';
import { db, getSetting, now } from '@/lib/server/db';
import { CHARGE_STATUS, expireListings, money, payInfo, prices, refreshPacks, statement, statementText, waLink, type Charge } from '@/lib/server/billing';
import { mpConfigured } from '@/lib/server/mp';
import { addCharge, genMonthly, reviewCharge, savePayment } from '@/lib/server/actions/pagos';
import { Kpi } from '@/components/app/Charts';
import { DEFAULT_PLANS, type Plan } from '@/lib/plans';

export const metadata: Metadata = { title: 'Cobros' };

type Row = Charge & { biz: string; whatsapp: string | null };
const TABS = [['revisar', 'Por revisar'], ['deudas', 'Estado de cuenta'], ['todos', 'Todos los cobros'], ['ajustes', 'Alias y precios']] as const;
const OK: Record<string, string> = { guardado: 'Guardado.', creado: 'Cobro creado.', faltan: 'Completá negocio, concepto y monto.' };

export default async function Cobros({ searchParams }: { searchParams: Promise<{ tab?: string; ok?: string }> }) {
  const sp = await searchParams;
  const tab = TABS.some(([k]) => k === sp.tab) ? sp.tab! : 'revisar';
  expireListings();
  const t = now();
  const q = (where: string, ...a: (string | number)[]) =>
    db().prepare(`SELECT c.*, b.name biz, b.whatsapp FROM charges c JOIN businesses b ON b.id = c.business_id WHERE ${where} ORDER BY c.created_at DESC LIMIT 300`).all(...a) as unknown as Row[];
  const sum = db().prepare(
    `SELECT COALESCE(SUM(CASE WHEN status IN ('pendiente','rechazado','informado') THEN amount END),0) owed,
            COALESCE(SUM(CASE WHEN status IN ('pendiente','rechazado') AND due_at < ? THEN amount END),0) late,
            COALESCE(SUM(CASE WHEN status = 'pagado' AND paid_at > ? THEN amount END),0) month,
            COUNT(CASE WHEN status = 'informado' THEN 1 END) review FROM charges`,
  ).get(t, new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime()) as { owed: number; late: number; month: number; review: number };
  const pay = payInfo();
  const pr = prices();
  const rp = refreshPacks();
  const okMsg = sp.ok?.startsWith('cuotas-') ? `Se generaron ${sp.ok.slice(7)} cuotas de este mes.` : sp.ok && OK[sp.ok];
  const d = (ms: number | null) => (ms ? new Date(ms).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' }) : '');
  const bizs = db().prepare("SELECT id, name, whatsapp FROM businesses WHERE status = 'activo' ORDER BY name").all() as { id: number; name: string; whatsapp: string | null }[];

  return (
    <>
      <div className="ap-head">
        <div><h1>Cobros</h1><p>Transferencias al alias con comprobante, avisos por 30 días, cuotas de planes y estado de cuenta por WhatsApp.</p></div>
        <form action={genMonthly}><button className="btn btn-dark">Generar cuotas del mes</button></form>
      </div>
      {okMsg && <div className={sp.ok === 'faltan' ? 'err' : 'okmsg'} role="status">{okMsg}</div>}
      <div className="kpis">
        <Kpi k="Cobrado este mes" n={money(sum.month)} />
        <Kpi k="A cobrar" n={money(sum.owed)} />
        <Kpi k="Vencido" n={money(sum.late)} />
        <Kpi k="Comprobantes por revisar" n={sum.review} />
      </div>
      <div className="row" role="tablist" aria-label="Secciones">
        {TABS.map(([k, l]) => <a key={k} href={`/admin/cobros?tab=${k}`} className="chip" aria-pressed={tab === k} style={{ textDecoration: 'none' }}>{l}</a>)}
      </div>

      {tab === 'revisar' && (
        <section className="card">
          <h2>Comprobantes para revisar</h2>
          {(() => {
            const rows = q("c.status = 'informado'");
            if (!rows.length) return <div className="empty"><strong>Nada para revisar</strong><span>Cuando un negocio sube un comprobante aparece acá.</span></div>;
            return rows.map((c) => (
              <div className="chg" key={c.id}>
                <div><b>{c.biz}</b><div className="small">{c.concept}</div><div className="small muted">Enviado el {d(c.informed_at)}{c.note ? ` · “${c.note}”` : ''}</div></div>
                <div className="amt">{money(c.amount)}</div>
                <div className="act row">
                  {c.receipt && <a className="btn sm btn-line" href={`/api/pagos/comprobante?id=${c.id}`} target="_blank">Ver comprobante</a>}
                  <form action={reviewCharge}><input type="hidden" name="id" value={c.id} /><button className="btn sm btn-primary" name="op" value="ok">Aprobar y activar</button></form>
                  <form action={reviewCharge} className="row" style={{ gap: 4 }}>
                    <input type="hidden" name="id" value={c.id} />
                    <input className="inp" name="reason" placeholder="Motivo si rechazás" style={{ minHeight: 36, width: 200, fontSize: 14 }} />
                    <button className="btn sm btn-line" name="op" value="no">Rechazar</button>
                  </form>
                </div>
              </div>
            ));
          })()}
        </section>
      )}

      {tab === 'deudas' && (
        <section className="card">
          <h2>Estado de cuenta por negocio</h2>
          <p className="small muted" style={{ margin: 0 }}>El botón de WhatsApp abre el chat con el mensaje armado; lo mandás vos.</p>
          {(() => {
            const debtors = bizs.map((b) => ({ ...b, s: statement(b.id) })).filter((b) => b.s.debt > 0).sort((a, b) => b.s.overdue - a.s.overdue || b.s.debt - a.s.debt);
            if (!debtors.length) return <div className="empty"><strong>Todos al día</strong></div>;
            return debtors.map((b) => (
              <div className="chg" key={b.id}>
                <div><b>{b.name}</b><div className="small muted">{b.s.owed.length} cobro{b.s.owed.length > 1 ? 's' : ''} abiertos{b.s.overdue ? ` · ${money(b.s.overdue)} vencido` : ''}</div></div>
                <div className="amt">{money(b.s.debt)}</div>
                <div className="act row">
                  {b.whatsapp ? <a className="btn sm btn-mint" href={waLink(b.whatsapp, statementText(b))} target="_blank" rel="noopener">Enviar por WhatsApp</a> : <span className="small muted">Sin WhatsApp cargado</span>}
                  <details><summary className="small">Ver mensaje</summary><pre style={{ whiteSpace: 'pre-wrap', fontSize: 13, margin: '6px 0 0' }}>{statementText(b)}</pre></details>
                </div>
              </div>
            ));
          })()}
        </section>
      )}

      {tab === 'todos' && (
        <div className="two">
          <section className="card">
            <h2>Últimos cobros</h2>
            <div className="tbl-wrap"><table className="tbl">
              <thead><tr><th>Negocio</th><th>Concepto</th><th>Monto</th><th>Estado</th><th></th></tr></thead>
              <tbody>
                {q('1 = 1').map((c) => (
                  <tr key={c.id}>
                    <td>{c.biz}<div className="tiny muted">{d(c.created_at)}</div></td>
                    <td>{c.concept}</td>
                    <td>{money(c.amount)}</td>
                    <td><span className={`pill ${c.status === 'pagado' ? '' : c.status === 'informado' ? 'b' : 'n'}`}>{CHARGE_STATUS[c.status]}</span>{c.method && c.status === 'pagado' ? <div className="tiny muted">{c.method}</div> : null}</td>
                    <td>
                      {c.status === 'pendiente' && (
                        <div className="row" style={{ gap: 4, flexWrap: 'nowrap' }}>
                          <form action={reviewCharge}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="method" value="efectivo u otro" /><button className="btn sm btn-line" name="op" value="ok">Marcar pagado</button></form>
                          <form action={reviewCharge}><input type="hidden" name="id" value={c.id} /><button className="btn sm btn-line" name="op" value="anular">Anular</button></form>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table></div>
          </section>
          <section className="card">
            <h2>Nuevo cobro</h2>
            <p className="small muted" style={{ margin: 0 }}>Para publicidad, banners o cualquier cargo a mano.</p>
            <form action={addCharge} style={{ display: 'grid', gap: 10 }}>
              <label className="fld"><span>Negocio</span><select className="inp" name="biz" required>{bizs.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
              <label className="fld"><span>Tipo</span><select className="inp" name="kind"><option value="publicidad">Publicidad o banner</option><option value="plan">Plan</option><option value="otro">Otro</option></select></label>
              <label className="fld"><span>Concepto</span><input className="inp" name="concept" placeholder="Banner portada · enero" required maxLength={160} /></label>
              <label className="fld"><span>Monto en pesos</span><input className="inp" name="amount" inputMode="numeric" placeholder="25000" required /></label>
              <button className="btn btn-primary">Crear cobro</button>
            </form>
          </section>
        </div>
      )}

      {tab === 'ajustes' && (
        <form action={savePayment} className="two">
          <section className="card">
            <h2>Dónde te pagan</h2>
            <div className="f2">
              <label className="fld"><span>Alias</span><input className="inp" name="alias" defaultValue={pay.alias} placeholder="inmoya.lemon" /></label>
              <label className="fld"><span>Titular</span><input className="inp" name="holder" defaultValue={pay.holder} /></label>
              <label className="fld"><span>Banco o billetera</span><input className="inp" name="bank" defaultValue={pay.bank} /></label>
              <label className="fld"><span>CVU (opcional)</span><input className="inp" name="cvu" defaultValue={pay.cvu} inputMode="numeric" /></label>
              <label className="fld"><span>CUIT (opcional)</span><input className="inp" name="cuit" defaultValue={pay.cuit} /></label>
              <label className="fld"><span>Días para pagar las cuotas</span><input className="inp" name="due_days" type="number" min={1} max={60} defaultValue={pay.due_days} /></label>
            </div>
            <h3>Mercado Pago</h3>
            <label className="row"><input type="checkbox" name="mp_on" defaultChecked={pay.mp_on} disabled={!mpConfigured()} /> <span>Ofrecer pagar con Mercado Pago (se activa solo al pagar)</span></label>
            <p className="small muted" style={{ margin: 0 }}>{mpConfigured() ? 'Credencial cargada. Prendelo cuando quieras.' : 'Queda listo para prender. Falta cargar la credencial MP_ACCESS_TOKEN en la configuración de la app en cPanel.'}</p>
          </section>
          <section className="card">
            <h2>Precios</h2>
            <div className="f2">
              <label className="fld"><span>Aviso simple 30 días</span><input className="inp" name="p_aviso" inputMode="numeric" defaultValue={pr.aviso} /></label>
              <label className="fld"><span>Aviso destacado 30 días</span><input className="inp" name="p_aviso_dest" inputMode="numeric" defaultValue={pr.aviso_dest} /></label>
              <label className="fld"><span>Renovación 30 días</span><input className="inp" name="p_renov" inputMode="numeric" defaultValue={pr.renov} /></label>
              <label className="fld"><span>Destacar un aviso 30 días</span><input className="inp" name="p_destacado" inputMode="numeric" defaultValue={pr.destacado} /></label>
            </div>
            <h3>Refresh (subir al principio)</h3>
            <p className="small muted" style={{ margin: 0 }}>Cada plan trae refresh por mes (se edita en Planes y precios). Estos packs se compran aparte y no vencen.</p>
            <div className="f2">
              <label className="fld"><span>Pack chico: cantidad</span><input className="inp" name="rp_s" inputMode="numeric" defaultValue={rp.s} /></label>
              <label className="fld"><span>Pack chico: precio</span><input className="inp" name="p_refresh_s" inputMode="numeric" defaultValue={pr.refresh_s} /></label>
              <label className="fld"><span>Pack grande: cantidad</span><input className="inp" name="rp_l" inputMode="numeric" defaultValue={rp.l} /></label>
              <label className="fld"><span>Pack grande: precio</span><input className="inp" name="p_refresh_l" inputMode="numeric" defaultValue={pr.refresh_l} /></label>
              <label className="fld"><span>Horas de espera para volver a subir la misma propiedad</span><input className="inp" name="rp_cooldown" inputMode="numeric" defaultValue={rp.cooldown_h} /></label>
            </div>
            <h3>inmoya Gestión</h3>
            <p className="small muted" style={{ margin: 0 }}>Módulo aparte para administrar alquileres. Se cobra como abono mensual, además del plan.</p>
            <div className="f2">
              <label className="fld"><span>Abono mensual (precio de lista)</span><input className="inp" name="p_gestion" inputMode="numeric" defaultValue={pr.gestion} /></label>
              <label className="fld"><span>Descuento de lanzamiento (%)</span><input className="inp" name="p_gestion_off" inputMode="numeric" defaultValue={pr.gestion_off} /><small>Poné 0 para sacarlo. Se cobra {money(Math.round((pr.gestion * (100 - pr.gestion_off)) / 100))} por mes.</small></label>
              <label className="fld"><span>Días de prueba gratis</span><input className="inp" name="p_gestion_trial" inputMode="numeric" defaultValue={pr.gestion_trial} /></label>
            </div>
            <h3>Planes sin cuota por ahora</h3>
            <p className="small muted" style={{ margin: 0 }}>Los planes que marques no generan cuota mensual (por ejemplo, si algún día querés regalar un plan).</p>
            <div className="chips">
              {getSetting<Plan[]>('plans', DEFAULT_PLANS).filter((p) => p.price).map((p) => (
                <label key={p.id}><input type="checkbox" name="free_plans" value={p.id} defaultChecked={getSetting<string[]>('free_plans', []).includes(p.id)} /><span>{p.name} ({money(p.price)})</span></label>
              ))}
            </div>
            <button className="btn btn-primary">Guardar</button>
          </section>
        </form>
      )}
    </>
  );
}
