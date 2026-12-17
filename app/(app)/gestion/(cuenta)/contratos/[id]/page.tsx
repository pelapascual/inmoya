import Link from 'next/link';
import { notFound } from 'next/navigation';
import { db } from '@/lib/server/db';
import { ensureRents, fileUrl, peopleOf, rentState, requireGestion, unitsOf, type GContract, type GMsg, type GRent } from '@/lib/server/gestion';
import { applyAdjustment, deleteContract, payPastRents, payRent, sendWhatsApp, setContractStatus, setRentAmount, unpayRent, uploadContractFile } from '@/lib/server/actions/gestion';
import { ContractForm } from '@/components/gestion/ContractForm';
import { StatePill, WaButton } from '@/components/gestion/Wa';
import { FilePick } from '@/components/gestion/FilePick';
import { suggestFor } from '@/lib/server/indices';
import { templatesOf } from '@/lib/server/gestion-docs';
import { inviteText, portalOf, portalUrl } from '@/lib/server/portal';
import { sendPortalLink } from '@/lib/server/actions/gestion';
import { CopyLink } from '@/components/gestion/CopyLink';
import { isMonthly } from '@/lib/indices';
import { TEMPLATES, everyLabel, fmtDate, fmtPeriod, indexLabel, money, nextAdjust, templateLabel, today, type MsgCtx } from '@/lib/gestion';

export const metadata = { title: 'Contrato' };

const OK: Record<string, [string, string]> = {
  guardado: ['okmsg', 'Guardado. Las cuotas de cada mes ya están armadas.'],
  ajuste: ['okmsg', 'Aumento aplicado: las cuotas que faltan ya tienen el monto nuevo. Avisale al inquilino con el mensaje de abajo.'],
  'ajuste-viejo': ['okmsg', 'Aumento de antes cargado: cambiamos los meses hasta el aumento siguiente. El alquiler de hoy quedó igual.'],
  'ajuste-mal': ['err', 'Revisá el porcentaje o los valores del índice.'],
  archivo: ['okmsg', 'Subimos el contrato.'],
  'archivo-mal': ['err', 'No pudimos leer el archivo. Subí una foto (JPG, PNG) o un PDF de hasta 8 MB.'],
  cobrado: ['okmsg', 'Cobro anotado.'],
  historial: ['okmsg', 'Listo: las cuotas de los meses anteriores quedaron como cobradas.'],
  estado: ['okmsg', 'Listo, cambiamos el estado del contrato.'],
  'sin-whatsapp': ['err', 'El inquilino no tiene WhatsApp cargado.'],
  'faltan-datos': ['err', 'Faltan datos: revisá las fechas y el monto del alquiler.'],
  'link-mail': ['okmsg', 'Le mandamos el link por mail al inquilino.'],
  'link-copiar': ['okmsg', 'El inquilino no tiene WhatsApp ni mail cargado: copiá el link de abajo y mandáselo vos.'],
};
const WHERE: Record<string, [string, string]> = {
  ipc: ['INDEC', 'https://www.indec.gob.ar/indec/web/Nivel4-Tema-3-5-31'],
  icl: ['BCRA', 'https://www.bcra.gob.ar/PublicacionesEstadisticas/Principales_variables.asp'],
  cer: ['BCRA', 'https://www.bcra.gob.ar/PublicacionesEstadisticas/Principales_variables.asp'],
  casa_propia: ['Ministerio de Desarrollo Territorial y Hábitat', 'https://www.argentina.gob.ar/habitat/casapropia'],
};

export default async function Contrato({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; msg?: string; editar?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const { biz } = await requireGestion();
  ensureRents(biz.id);
  const c = db().prepare('SELECT * FROM g_contracts WHERE id = ? AND business_id = ?').get(Number(id), biz.id) as GContract | undefined;
  if (!c) notFound();
  const unit = db().prepare('SELECT id, name, owner_id FROM g_units WHERE id = ?').get(c.unit_id) as { id: number; name: string; owner_id: number | null };
  const person = (pid: number | null) => (pid ? (db().prepare('SELECT id, name, whatsapp FROM g_people WHERE id = ?').get(pid) as { id: number; name: string; whatsapp: string | null } | undefined) : undefined);
  const tenant = person(c.tenant_id);
  const owner = person(unit.owner_id);
  const gids: number[] = JSON.parse(c.guarantors || '[]');
  const guarantors = gids.map(person).filter(Boolean) as { id: number; name: string }[];
  const rents = db().prepare('SELECT * FROM g_rents WHERE contract_id = ? ORDER BY period DESC').all(c.id) as unknown as GRent[];
  const adjs = db().prepare('SELECT * FROM g_adjustments WHERE contract_id = ? ORDER BY date DESC').all(c.id) as { id: number; date: string; from_amount: number; to_amount: number; pct: number; note: string | null }[];
  const msgs = db().prepare('SELECT * FROM g_msgs WHERE contract_id = ? ORDER BY ts DESC LIMIT 20').all(c.id) as unknown as GMsg[];
  const next = nextAdjust(c);
  const sug = next ? suggestFor(c, next) : null;
  const ix = (p: { date: string; value: number }) => `${p.value.toLocaleString('es-AR', { maximumFractionDigits: 4 })} (${isMonthly(c.index_kind) ? fmtPeriod(p.date.slice(0, 7)).toLowerCase() : fmtDate(p.date)})`;
  const d = today();
  const back = `/gestion/contratos/${c.id}`;
  const cur = rents.find((r) => r.status !== 'pagado' && r.period <= d.slice(0, 7)) ?? rents.find((r) => r.status !== 'pagado');
  const lastAdj = adjs[0];
  const ctx: MsgCtx = {
    tenant: tenant?.name.split(' ')[0] ?? '', unit: unit.name, biz: biz.name, end: fmtDate(c.end),
    period: cur ? fmtPeriod(cur.period).toLowerCase() : '', amount: cur ? money(cur.amount - cur.paid, c.currency) : '', due: cur ? fmtDate(cur.due) : '',
    from: lastAdj ? fmtDate(lastAdj.date) : '', newAmount: money(c.rent, c.currency), pct: lastAdj ? `${lastAdj.pct.toLocaleString('es-AR')}%` : '',
  };
  const tplId = TEMPLATES.some((t) => t.id === sp.msg) ? sp.msg! : cur && cur.due < d ? 'vencido' : 'recordatorio';
  const msgText = TEMPLATES.find((t) => t.id === tplId)!.text(ctx);
  const portal = portalOf(biz.id, c.id);
  const hid = (rid: number) => (<><input type="hidden" name="id" value={rid} /><input type="hidden" name="back" value={back} /></>);

  if (sp.editar) {
    return (
      <>
        <div className="ap-head"><div><h1>Editar contrato</h1><p>{unit.name}</p></div><Link href={back} className="btn btn-line">Volver</Link></div>
        <ContractForm c={c} units={unitsOf(biz.id)} people={peopleOf(biz.id)} />
      </>
    );
  }

  return (
    <>
      <div className="ap-head">
        <div><h1>{unit.name}</h1><p>{tenant ? <>Alquila <Link href={`/gestion/personas/${tenant.id}`}>{tenant.name}</Link></> : 'Sin inquilino cargado'} · {fmtDate(c.start)} al {fmtDate(c.end)}{c.status !== 'vigente' ? ` · ${c.status === 'finalizado' ? 'terminado' : c.status === 'borrador' ? 'por completar' : 'rescindido'}` : ''}</p></div>
        <div className="row"><Link href={`${back}?editar=1`} className="btn btn-line">Editar</Link></div>
      </div>
      {sp.ok && OK[sp.ok] && <div className={OK[sp.ok][0]} role="status">{OK[sp.ok][1]}</div>}
      {c.status === 'borrador' && (
        <div className="okmsg row sb" role="status" style={{ background: 'var(--gold-bg, #fff3d6)', color: 'var(--ink)' }}>
          <span><b>Contrato por completar.</b> Lo armamos desde el aviso alquilado con el precio publicado. Revisá fechas, monto y ajuste, y confirmalo: ahí empiezan a contar las cuotas.</span>
          <span className="row">
            <Link href={`${back}?editar=1`} className="btn btn-line sm">Revisar</Link>
            <form action={setContractStatus}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="status" value="vigente" /><button className="btn btn-primary sm">Confirmar contrato</button></form>
          </span>
        </div>
      )}
      <section className="card" id="inquilino">
        <div className="row sb">
          <h2 style={{ margin: 0 }}>App del inquilino</h2>
          {portal?.filled_at ? <span className="pill">Completó sus datos el {new Date(portal.filled_at).toLocaleDateString('es-AR')}</span> : portal ? <span className="pill n">Esperando sus datos</span> : null}
        </div>
        <p className="small muted" style={{ margin: 0 }}>Un link privado con tu marca: el inquilino carga sus datos y los del garante, ve sus cuotas, baja los recibos y paga.{portal?.seen_at ? ` Entró por última vez el ${new Date(portal.seen_at).toLocaleDateString('es-AR')}.` : ''}</p>
        <div className="glink">
          {portal && <CopyLink url={portalUrl(portal.token)} />}
          <form action={sendPortalLink}><input type="hidden" name="id" value={c.id} /><button className="btn gwa sm" title={portal ? inviteText({ tenant: tenant?.name, biz: biz.name, unit: unit.name, token: portal.token, filled: !!portal.filled_at }) : undefined}>{portal ? 'Volver a mandar el link' : tenant?.whatsapp ? 'Mandarle el link por WhatsApp' : 'Crear el link'}</button></form>
        </div>
      </section>

      <div className="two">
        <section className="card">
          <h2>Resumen</h2>
          <dl className="gdl">
            {c.since && <><dt>La administramos desde</dt><dd>{fmtDate(c.since)}</dd></>}
            <dt>Alquiler actual</dt><dd>{money(c.rent, c.currency)} por mes, hasta el día {c.pay_day}</dd>
            <dt>Ajuste</dt><dd>{indexLabel(c.index_kind)}{c.index_kind === 'fijo' ? ` (${c.index_pct}%)` : ''}{c.index_kind !== 'sin' ? ` · ${everyLabel(c.index_every).toLowerCase()}` : ''}</dd>
            <dt>Próximo ajuste</dt><dd>{next ? fmtDate(next) : '—'}</dd>
            <dt>Depósito</dt><dd>{c.deposit ? money(c.deposit, c.currency) : '—'}</dd>
            {c.commission > 0 && <><dt>Comisión</dt><dd>{c.commission}% del alquiler</dd></>}
            <dt>Propietario</dt><dd>{owner ? <Link href={`/gestion/personas/${owner.id}`}>{owner.name}</Link> : '—'}</dd>
            <dt>Garantes</dt><dd>{guarantors.length ? guarantors.map((g, i) => <span key={g.id}>{i ? ', ' : ''}<Link href={`/gestion/personas/${g.id}`}>{g.name}</Link></span>) : '—'}</dd>
            <dt>Contrato firmado</dt><dd>{c.file ? <a href={fileUrl(c.file)!} target="_blank">Ver el contrato</a> : 'Sin subir'}</dd>
          </dl>
          <form action={`/gestion/imprimir/contrato/${c.id}`} method="get" className="ginline">
            <select className="inp" name="t" aria-label="Modelo de contrato">{templatesOf(biz.id).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
            <button className="btn btn-line sm">Generar contrato</button>
            <Link href="/gestion/plantillas" className="small">Modelos</Link>
          </form>
          <form action={uploadContractFile} className="ginline"><input type="hidden" name="id" value={c.id} /><FilePick name="file" label="Elegir PDF o foto" required /><button className="btn btn-line sm">{c.file ? 'Reemplazar contrato' : 'Subir contrato'}</button></form>
          {c.notes && <p className="small" style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{c.notes}</p>}
        </section>

        <section className="card" id="ajuste">
          <h2>Aumento</h2>
          {c.index_kind === 'sin' ? <p className="small muted" style={{ margin: 0 }}>Este contrato no tiene ajustes. Si hace falta cambiar el monto, editá el contrato.</p> : (
            <>
              <p className="small" style={{ margin: 0 }}>{next ? <>El próximo es el <b>{fmtDate(next)}</b>{next <= d ? ' (ya toca)' : ''}.</> : 'No quedan ajustes antes del fin del contrato.'} {WHERE[c.index_kind] && <>El valor del índice lo publica el <a href={WHERE[c.index_kind][1]} target="_blank" rel="noopener">{WHERE[c.index_kind][0]}</a>.</>}</p>
              {sug && (
                <div className="okmsg" style={{ display: 'grid', gap: 4 }}>
                  <span>Según el {indexLabel(c.index_kind)}: <b>+{sug.pct.toLocaleString('es-AR')}%</b> → {money(Math.round(c.rent * (1 + sug.pct / 100)), c.currency)} por mes.</span>
                  <span className="small">De {ix(sug.from)} a {ix(sug.to)}.{sug.partial ? ' Todavía no salió el último dato: es un cálculo con lo publicado hasta hoy y se completa solo.' : ''}</span>
                </div>
              )}
              <form action={applyAdjustment} style={{ display: 'grid', gap: 10 }}>
                <input type="hidden" name="id" value={c.id} />
                <div className="f2">
                  <label className="fld"><span>Desde</span><input className="inp" type="date" name="date" defaultValue={next ?? d} /></label>
                  <label className="fld"><span>Porcentaje de aumento</span><input className="inp" name="pct" inputMode="decimal" defaultValue={c.index_kind === 'fijo' ? c.index_pct : sug && !sug.partial ? String(sug.pct).replace('.', ',') : ''} placeholder={sug ? String(sug.pct).replace('.', ',') : 'Ej: 8,4'} /></label>
                </div>
                {c.index_kind !== 'fijo' && (
                  <details className="gmore"><summary>Calcular con los valores del índice</summary>
                    <div className="f2">
                      <label className="fld"><span>Valor al inicio</span><input className="inp" name="idx_from" inputMode="decimal" placeholder="Ej: 7.864,13" /></label>
                      <label className="fld"><span>Valor al final</span><input className="inp" name="idx_to" inputMode="decimal" placeholder="Ej: 8.523,40" /></label>
                    </div>
                    <small className="muted">Calculamos el porcentaje con el valor final dividido el inicial.</small>
                  </details>
                )}
                <details className="gmore"><summary>O poné el monto nuevo directo</summary>
                  <label className="fld"><span>Nuevo alquiler</span><input className="inp" name="new_amount" inputMode="numeric" placeholder={String(Math.round(c.rent * 1.1))} /></label>
                </details>
                <div><button className="btn btn-primary">Aplicar aumento</button></div>
                {c.since && <small className="muted">¿Un aumento de antes de pasarla a inmoya? Poné su fecha: cambia solo los meses hasta el aumento siguiente y el alquiler de hoy queda igual.</small>}
              </form>
            </>
          )}
          {adjs.length > 0 && (
            <div className="tbl-wrap">
              <table className="tbl"><thead><tr><th>Desde</th><th className="num">Antes</th><th className="num">Ahora</th><th className="num">%</th></tr></thead>
                <tbody>{adjs.map((a) => <tr key={a.id}><td>{fmtDate(a.date)}</td><td className="num">{money(a.from_amount, c.currency)}</td><td className="num">{money(a.to_amount, c.currency)}</td><td className="num">{a.pct.toLocaleString('es-AR')}%</td></tr>)}</tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <section className="card">
        <h2>Cuotas del alquiler</h2>
        {!rents.length && <p className="small muted" style={{ margin: 0 }}>Las cuotas aparecen solas desde el mes en que cargaste el contrato{c.since ? ' (o desde que la administrás)' : ''}.</p>}
        {(() => {
          const past = rents.filter((r) => r.status !== 'pagado' && r.period < d.slice(0, 7)).length;
          return past > 1 && c.since ? (
            <form action={payPastRents} className="row small" style={{ gap: 8 }}>
              <input type="hidden" name="id" value={c.id} />
              <span>Hay {past} meses anteriores sin cobrar. Si ya se cobraron antes de pasarla a inmoya:</span>
              <button className="btn btn-line sm">Marcarlos todos como cobrados</button>
            </form>
          ) : null;
        })()}
        {rents.length > 0 && (
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr><th>Mes</th><th className="num">Monto</th><th>Vence</th><th>Estado</th><th></th></tr></thead>
              <tbody>
                {rents.map((r) => {
                  const s = r.status === 'parcial' && r.due >= d ? 'parcial' : rentState(r);
                  return (
                    <tr key={r.id}>
                      <td><b>{fmtPeriod(r.period)}</b></td>
                      <td className="num">{r.status === 'pagado' ? money(r.amount, c.currency) : (
                        <form action={setRentAmount} className="ginline" style={{ justifyContent: 'flex-end' }}>{hid(r.id)}<input className="inp" name="amount" defaultValue={r.amount} inputMode="numeric" style={{ width: 120, textAlign: 'right' }} aria-label="Monto" /></form>
                      )}{r.status === 'parcial' && <div className="small muted">pagó {money(r.paid, c.currency)}</div>}</td>
                      <td>{fmtDate(r.due)}</td>
                      <td><StatePill s={r.status === 'parcial' ? 'parcial' : s} />{r.status !== 'pagado' && (r as GRent & { notified_at?: number | null }).notified_at && <div className="small" style={{ color: 'var(--green-d, #0b7a5e)' }}>Avisó que pagó</div>}{r.paid_at && r.status === 'pagado' && <div className="small muted">{new Date(r.paid_at).toLocaleDateString('es-AR')}{r.method ? ` · ${r.method}` : ''}</div>}</td>
                      <td>
                        <div className="ginline">
                          {r.status !== 'pagado' ? (
                            <form action={payRent} className="ginline">{hid(r.id)}
                              <input className="inp" name="paid" inputMode="numeric" placeholder={String(r.amount - r.paid)} style={{ width: 110 }} aria-label="Monto cobrado" />
                              <select className="inp" name="method" aria-label="Cómo pagó"><option>transferencia</option><option>efectivo</option><option>depósito</option><option>Mercado Pago</option></select>
                              <button className="btn btn-primary sm">Cobrado</button>
                            </form>
                          ) : (
                            <>
                              {(r.paid_at ?? 0) > Date.now() - 7 * 864e5 && <WaButton person={tenant?.id ?? null} phone={tenant?.whatsapp ?? null} contract={c.id} kind="recibido" back={back} label="Confirmar recibido" text={TEMPLATES.find((t) => t.id === 'recibido')!.text({ ...ctx, period: fmtPeriod(r.period).toLowerCase(), amount: money(r.paid || r.amount, c.currency) })} />}
                              <Link href={`/gestion/imprimir/recibo/${r.id}`} className="btn btn-line sm">Recibo{r.receipt_no ? ` N.º ${r.receipt_no}` : ''}</Link>
                              <form action={unpayRent}>{hid(r.id)}<button className="btn btn-line sm">Deshacer</button></form>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="halves">
        <section className="card" id="mensaje">
          <h2>Mensaje al inquilino</h2>
          <nav className="gtabs" aria-label="Elegí el mensaje">
            {TEMPLATES.filter((t) => t.id !== 'boleta' && t.id !== 'recibido').map((t) => <Link key={t.id} href={`${back}?msg=${t.id}#mensaje`} aria-current={tplId === t.id ? 'page' : undefined} scroll={false}>{t.label}</Link>)}
          </nav>
          {tenant?.whatsapp ? (
            <form action={sendWhatsApp} style={{ display: 'grid', gap: 10 }}>
              <input type="hidden" name="person_id" value={tenant.id} /><input type="hidden" name="contract_id" value={c.id} /><input type="hidden" name="kind" value={tplId} /><input type="hidden" name="back" value={back} />
              <textarea className="inp" name="text" defaultValue={msgText} key={tplId} rows={5} maxLength={2000} />
              <div><button className="btn gwa">Mandar por WhatsApp</button></div>
            </form>
          ) : <p className="small muted" style={{ margin: 0 }}>{tenant ? <>Cargale el WhatsApp a <Link href={`/gestion/personas/${tenant.id}`}>{tenant.name}</Link> para mandarle mensajes.</> : 'Cargá el inquilino para mandarle mensajes.'}</p>}
          {msgs.length > 0 && <h3>Enviados</h3>}
          {msgs.map((m) => <div key={m.id}><div className="small muted">{templateLabel(m.kind)} · {new Date(m.ts).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Argentina/Buenos_Aires' })}</div><div className="gmsg">{m.text}</div></div>)}
        </section>
        <section className="card">
          <h2>Estado del contrato</h2>
          <p className="small muted" style={{ margin: 0 }}>Al terminarlo dejamos de generar cuotas. Lo que ya se cobró queda en el historial.</p>
          <div className="row">
            {c.status === 'borrador' ? null : c.status === 'vigente' ? (
              <>
                <form action={setContractStatus}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="status" value="finalizado" /><button className="btn btn-line">Terminó</button></form>
                <form action={setContractStatus}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="status" value="rescindido" /><button className="btn btn-line">Se rescindió</button></form>
              </>
            ) : (
              <form action={setContractStatus}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="status" value="vigente" /><button className="btn btn-line">Volver a ponerlo vigente</button></form>
            )}
          </div>
          <details className="gmore"><summary>Borrar el contrato</summary>
            <form action={deleteContract} className="row"><input type="hidden" name="id" value={c.id} /><span className="small muted">Se borran también sus cuotas y ajustes.</span><button className="btn btn-line sm">Borrar definitivamente</button></form>
          </details>
        </section>
      </div>
    </>
  );
}
