import { db, getSetting } from '@/lib/server/db';
import { DEFAULT_PLANS, KINDS, type Plan } from '@/lib/plans';
import { bonusOf, planCost, type Bonus } from '@/lib/server/launch';
import { removeBonus, saveBonus } from '@/lib/server/actions/launch';
import { money } from '@/lib/gestion';

const OK: Record<string, string> = { guardado: 'Listo, quedó guardado. Se aplica desde el próximo cierre del mes.', quitado: 'Le sacamos la bonificación o el canje.', falta: 'Elegí un negocio.' };
const d = (ms: number | null) => (ms ? new Date(ms).toLocaleDateString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires' }) : 'sin vencimiento');

type R = { id: number; name: string; kind: string; plan: string; settings: string };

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
  const tot = log.reduce((a, r) => ({ bon: a.bon + (r.canje ? 0 : r.list_price - r.cash), canje: a.canje + r.canje }), { bon: 0, canje: 0 });
  return (
    <>
      <div className="ap-head"><div><h1>Bonificaciones y canjes</h1><p>Regalale el canon (todo o un %) a quien quieras, o cobráselo en canje con un % extra. El cierre de cada mes lo tiene en cuenta solo.</p></div></div>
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
            <thead><tr><th>Mes</th><th>Negocio</th><th>Lista</th><th>Pagó en plata</th><th>Canje</th><th>Motivo</th></tr></thead>
            <tbody>{log.map((r) => <tr key={r.id}><td>{r.period}</td><td>{r.name}</td><td>{money(r.list_price)}</td><td>{money(r.cash)}</td><td>{r.canje ? money(r.canje) : '—'}</td><td className="small">{r.why}</td></tr>)}</tbody>
          </table></div>
        ) : <p className="muted small">Se va llenando con cada cierre de mes.</p>}
      </section>
    </>
  );
}
