import { db, getSetting } from '@/lib/server/db';
import { DEFAULT_PLANS, KINDS, type Plan } from '@/lib/plans';
import { bonusOf, planCost, type Bonus } from '@/lib/server/launch';
import { removeBonus, removeGestionGift, saveBonus, saveGestionGift } from '@/lib/server/actions/launch';
import { gestionBonusOf, gestionPrice, type GBonus } from '@/lib/server/billing';
import { money } from '@/lib/gestion';

const OK: Record<string, string> = {
  guardado: 'Listo, quedó guardado. Se aplica desde el próximo cierre del mes.', quitado: 'Le sacamos la bonificación o el canje.', falta: 'Elegí un negocio.',
  gestion: 'Listo. Si es de regalo, ya puede usar inmoya Gestión; si es un %, se le descuenta del abono.', 'gestion-quitada': 'Le sacamos la Gestión bonificada. Lo que cargó queda guardado.',
  fecha: 'La fecha "hasta" ya pasó: elegí una que venga.',
};
const d = (ms: number | null) => (ms ? new Date(ms).toLocaleDateString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires' }) : 'sin vencimiento');

type R = { id: number; name: string; kind: string; plan: string; settings: string };
type G = { id: number; name: string; kind: string; email: string | null; settings: string; gestion_status: string | null; gestion_until: number | null };

export default async function Bonificaciones({ searchParams }: { searchParams: Promise<{ ok?: string; biz?: string }> }) {
  const sp = await searchParams;
  const plans = getSetting<Plan[]>('plans', DEFAULT_PLANS);
  const all = db().prepare("SELECT id, name, kind, plan, settings FROM businesses WHERE kind != 'gestion' ORDER BY name COLLATE NOCASE").all() as R[];
  const withB = all.filter((b) => (b.settings || '').includes('"bonus":{')).map((b) => {
    const raw = (JSON.parse(b.settings || '{}') as { bonus: Bonus }).bonus;
    const p = plans.find((x) => x.id === b.plan);
    const c = planCost(b.settings, b.plan, p?.price ?? 0);
    return { b, raw, p, c, live: !!bonusOf(b.settings) };
  });
  const log = db().prepare(
    'SELECT l.*, b.name FROM bonus_log l JOIN businesses b ON b.id = l.business_id ORDER BY l.period DESC, b.name LIMIT 200',
  ).all() as { id: number; name: string; period: string; plan: string; list_price: number; cash: number; canje: number; why: string }[];
  // inmoya Gestión: a cualquier negocio, también a las cuentas que son solo de Gestión.
  const gAll = db().prepare('SELECT id, name, kind, email, settings, gestion_status, gestion_until FROM businesses ORDER BY name COLLATE NOCASE').all() as G[];
  const gList = gAll.filter((b) => b.gestion_status === 'cortesia' || (b.settings || '').includes('"gbonus":{')).map((b) => {
    const raw = (() => { try { return (JSON.parse(b.settings || '{}') as { gbonus?: GBonus }).gbonus ?? null; } catch { return null; } })();
    const pct = b.gestion_status === 'cortesia' ? 100 : raw?.pct ?? 0;
    const live = b.gestion_status === 'cortesia' ? !b.gestion_until || b.gestion_until > Date.now() : !!gestionBonusOf(b.settings);
    return { b, raw, pct, live, until: b.gestion_status === 'cortesia' ? b.gestion_until : raw?.until ?? null };
  });
  const gp = gestionPrice();
  const GKINDS = [...KINDS, { id: 'gestion', label: 'Solo inmoya Gestión' }];
  const tot = log.reduce((a, r) => ({ bon: a.bon + (r.canje ? 0 : r.list_price - r.cash), canje: a.canje + r.canje }), { bon: 0, canje: 0 });
  return (
    <>
      <div className="ap-head"><div><h1>Bonificaciones y canjes</h1><p>Regalale el canon o inmoya Gestión (todo o un %) a quien quieras, o cobráselo en canje con un % extra. El cierre de cada mes lo tiene en cuenta solo.</p></div></div>
      {sp.ok && OK[sp.ok] && <div className="okmsg" role="status">{OK[sp.ok]}</div>}
      <form action={saveBonus} className="card" style={{ display: 'grid', gap: 12 }}>
        <h2 style={{ margin: 0 }}>Nueva bonificación o canje</h2>
        <div className="grid2">
          <label className="fld"><span>Negocio</span><select className="inp" name="biz" defaultValue={sp.biz ?? ''} required><option value="">Elegí…</option>
            {KINDS.map((k) => { const g = all.filter((b) => b.kind === k.id); return g.length ? <optgroup key={k.id} label={k.label}>{g.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</optgroup> : null; })}
          </select></label>
          <label className="fld"><span>Plan</span><select className="inp" name="plan" defaultValue=""><option value="">Dejar el que tiene</option>{plans.filter((p) => p.price).map((p) => <option key={p.id} value={p.id}>{p.name} · {money(p.price)}/mes</option>)}</select></label>
        </div>
        <fieldset className="fld" style={{ border: 0, padding: 0, margin: 0 }}>
          <span>¿Cómo?</span>
          <label className="row small" style={{ gap: 6 }}><input type="radio" name="mode" value="bonif" defaultChecked /> Bonificar: no paga, o paga menos</label>
          <label className="row small" style={{ gap: 6 }}><input type="radio" name="mode" value="canje" /> Canje: me paga con productos o servicios</label>
        </fieldset>
        <div className="grid2">
          <label className="fld"><span>Bonificación (%)</span><input className="inp" name="pct" type="number" min={1} max={100} defaultValue={100} /><small>100 = gratis. 50 = paga la mitad.</small></label>
          <label className="fld"><span>Si es canje: % extra sobre el precio</span><input className="inp" name="canje_pct" type="number" min={0} max={500} defaultValue={30} /><small>Ej. plan de $90.000 con 30% → el canje vale $117.000 por mes.</small></label>
          <label className="fld"><span>Si es canje: qué te da</span><input className="inp" name="canje_what" placeholder="Ej. publicidad en su local, mudanza, muebles" /></label>
          <label className="fld"><span>Hasta</span><input className="inp" name="until" type="date" /><small>Vacío = sin vencimiento.</small></label>
        </div>
        <label className="fld"><span>Nota (solo la ves vos)</span><input className="inp" name="note" placeholder="Ej. amigo, aliado, prensa" /></label>
        <div><button className="btn btn-primary">Guardar</button></div>
      </form>

      <form action={saveGestionGift} className="card" id="gestion" style={{ display: 'grid', gap: 12 }}>
        <h2 style={{ margin: 0 }}>Regalar o bonificar inmoya Gestión</h2>
        <p className="small muted" style={{ margin: 0 }}>A quien quieras, sin que pague. Hoy el abono sale {money(gp.final)} por mes{gp.off ? ` (${gp.off}% off de lanzamiento sobre ${money(gp.list)})` : ''}. ¿Todavía no tiene cuenta? Creásela en <a href="/admin/negocios/nuevo">Negocios → Crear negocio</a> y después elegila acá.</p>
        <div className="grid2">
          <label className="fld"><span>Negocio o persona</span><select className="inp" name="biz" defaultValue={sp.biz ?? ''} required><option value="">Elegí…</option>
            {GKINDS.map((k) => { const g = gAll.filter((b) => b.kind === k.id); return g.length ? <optgroup key={k.id} label={k.label}>{g.map((b) => <option key={b.id} value={b.id}>{b.name}{b.email ? ` · ${b.email}` : ''}</option>)}</optgroup> : null; })}
          </select></label>
          <label className="fld"><span>Hasta</span><input className="inp" name="guntil" type="date" /><small>Vacío = sin vencimiento.</small></label>
        </div>
        <fieldset className="fld" style={{ border: 0, padding: 0, margin: 0 }}>
          <span>¿Cómo?</span>
          <label className="row small" style={{ gap: 6 }}><input type="radio" name="gmode" value="regalo" defaultChecked /> De regalo: la usa gratis, ya mismo</label>
          <label className="row small" style={{ gap: 6 }}><input type="radio" name="gmode" value="bonif" /> Con descuento: paga el abono con un % menos</label>
        </fieldset>
        <div className="grid2">
          <label className="fld"><span>Si es con descuento: bonificación (%)</span><input className="inp" name="gpct" type="number" min={1} max={99} defaultValue={50} /><small>50 = paga la mitad.</small></label>
          <label className="fld"><span>Nota (solo la ves vos)</span><input className="inp" name="gnote" placeholder="Ej. amigo, aliado, prensa" /></label>
        </div>
        <div><button className="btn btn-primary">Guardar</button></div>
        {gList.length > 0 && (
          <div className="tbl-wrap"><table className="tbl">
            <thead><tr><th>Con Gestión bonificada ({gList.length})</th><th>Cómo</th><th>Paga por mes</th><th>Hasta</th><th>Nota</th><th /></tr></thead>
            <tbody>{gList.map(({ b, raw, pct, live, until }) => (
              <tr key={b.id} style={live ? undefined : { opacity: 0.55 }}>
                <td><b>{b.name}</b><div className="tiny muted">{b.kind === 'gestion' ? 'Solo Gestión' : 'Negocio'}{live ? '' : ' · vencida'}</div></td>
                <td>{pct >= 100 ? 'De regalo' : `${pct}% bonificado`}</td>
                <td>{money(Math.round((gp.final * (100 - pct)) / 100))}</td>
                <td className="small">{d(until)}</td><td className="small">{raw?.note || '—'}</td>
                <td><button className="btn sm btn-line" form={`gq-${b.id}`}>Quitar</button></td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </form>
      {gList.map(({ b }) => <form key={b.id} id={`gq-${b.id}`} action={removeGestionGift}><input type="hidden" name="id" value={b.id} /></form>)}

      <section className="card">
        <h2 style={{ marginTop: 0 }}>Bonificados y canjes ({withB.length})</h2>
        {withB.length ? (
          <div className="tbl-wrap"><table className="tbl">
            <thead><tr><th>Negocio</th><th>Plan</th><th>Lista</th><th>Paga en plata</th><th>Canje por mes</th><th>Hasta</th><th>Nota</th><th /></tr></thead>
            <tbody>{withB.map(({ b, raw, p, c, live }) => (
              <tr key={b.id} style={live ? undefined : { opacity: 0.55 }}>
                <td><b>{b.name}</b><div className="tiny muted">{raw.mode === 'canje' ? `Canje +${raw.canje_pct}%${raw.canje_what ? ' · ' + raw.canje_what : ''}` : `${raw.pct}% bonificado`}{live ? '' : ' · vencido'}</div></td>
                <td>{p?.name ?? b.plan}</td><td>{p ? money(p.price) : '—'}</td>
                <td>{p ? money(c.cash) : '—'}</td><td>{c.canje ? money(c.canje) : '—'}</td>
                <td className="small">{d(raw.until)}</td><td className="small">{raw.note || '—'}</td>
                <td><form action={removeBonus}><input type="hidden" name="id" value={b.id} /><button className="btn sm btn-line">Quitar</button></form></td>
              </tr>
            ))}</tbody>
          </table></div>
        ) : <p className="muted small">Todavía no bonificaste a nadie.</p>}
      </section>

      <section className="card">
        <h2 style={{ marginTop: 0 }}>Historial por mes</h2>
        <p className="small muted">Bonificado en total: <b>{money(tot.bon)}</b> · Cobrado en canje: <b>{money(tot.canje)}</b></p>
        {log.length ? (
          <div className="tbl-wrap"><table className="tbl">
            <thead><tr><th>Mes</th><th>Negocio</th><th>Qué</th><th>Lista</th><th>Pagó en plata</th><th>Canje</th><th>Motivo</th></tr></thead>
            <tbody>{log.map((r) => <tr key={r.id}><td>{r.period}</td><td>{r.name}</td><td>{r.plan === 'gestion' ? 'inmoya Gestión' : 'Plan'}</td><td>{money(r.list_price)}</td><td>{money(r.cash)}</td><td>{r.canje ? money(r.canje) : '—'}</td><td className="small">{r.why}</td></tr>)}</tbody>
          </table></div>
        ) : <p className="muted small">Se va llenando con cada cierre de mes.</p>}
      </section>
    </>
  );
}
