import type { Metadata } from 'next';
import { db } from '@/lib/server/db';
import { audienceSubs, pushStats } from '@/lib/server/push';
import { pushSend } from '@/lib/server/actions/push';
import { ZONES } from '@/lib/data';
import { Kpi } from '@/components/app/Charts';
import { PushButton } from '@/components/pwa/PushButton';

export const metadata: Metadata = { title: 'Notificaciones push' };

type Camp = { id: number; title: string; body: string | null; url: string | null; audience: string; targets: number; sent: number; failed: number; received: number; opened: number; author: string | null; created_at: number };
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) + '%' : '—');

export default async function Push({ searchParams }: { searchParams: Promise<{ e?: string; prueba?: string; enviada?: string }> }) {
  const sp = await searchParams;
  const st = pushStats();
  const all = audienceSubs({}).length;
  const camps = db().prepare('SELECT * FROM push_campaigns ORDER BY id DESC LIMIT 30').all() as unknown as Camp[];
  const [pOk, pT] = (sp.prueba ?? '').split('-').map(Number);
  const [eOk, eT] = (sp.enviada ?? '').split('-').map(Number);
  return (
    <>
      <div className="ap-head">
        <div><h1>Notificaciones push</h1><p>Mensajes al celu o la compu de quienes activaron los avisos. Gratis y sin apps de terceros.</p></div>
        <PushButton kind="negocio" className="btn btn-line" label="Activarlas en este dispositivo (para probar)" />
      </div>
      {sp.e === 'titulo' && <div className="err" role="alert">Falta el título.</div>}
      {sp.e === 'confirmar' && <div className="err" role="alert">Tildá la confirmación para mandarla a todos.</div>}
      {sp.prueba && <div className={pT ? 'okmsg' : 'err'} role="status">{pT ? `Prueba enviada a ${pOk} de tus ${pT} dispositivos.` : 'No tenés dispositivos con notificaciones activadas. Tocá “Activarlas en este dispositivo” arriba.'}</div>}
      {sp.enviada && <div className="okmsg" role="status">Enviada a {eOk} de {eT} dispositivos.</div>}
      <div className="kpis">
        <Kpi k="Dispositivos con avisos" n={st.total}><span className="small muted">{st.week} nuevos esta semana</span></Kpi>
        <Kpi k="Gente que busca" n={st.cli} />
        <Kpi k="Negocios" n={st.neg}><span className="small muted">reciben cada consulta al instante</span></Kpi>
        <Kpi k="En el celu" n={st.celu}><span className="small muted">{st.total - st.celu} en compu</span></Kpi>
      </div>
      <div className="two">
        <form action={pushSend} className="card" style={{ display: 'grid', gap: 12 }}>
          <h2 style={{ margin: 0 }}>Nueva notificación</h2>
          <label className="fld"><span>Título</span><input className="inp" name="title" required maxLength={60} placeholder="Ej: Entraron 40 casas nuevas en Chacras" /></label>
          <label className="fld"><span>Texto</span><textarea className="inp" name="body" maxLength={160} rows={2} placeholder="Una línea que invite a tocar" /></label>
          <label className="fld"><span>Al tocar, abre</span><input className="inp" name="url" placeholder="/buscar?zonas=chacras o https://…" /><small>Vacío = la portada.</small></label>
          <label className="fld"><span>Imagen grande (opcional, link)</span><input className="inp" name="image" placeholder="https://… (se ve en Android y compu)" /></label>
          <fieldset className="pt-item"><legend>A quién</legend>
            <div className="row">{[['todos', 'Todos'], ['cliente', 'Gente que busca'], ['negocio', 'Negocios']].map(([v, l], i) => <label key={v} className="row small" style={{ gap: 6 }}><input type="radio" name="kind" value={v} defaultChecked={i === 0} />{l}</label>)}</div>
            <div className="chips">{ZONES.map((z) => <label key={z.id}><input type="checkbox" name="zonas" value={z.id} /><span>{z.name}</span></label>)}</div>
            <small className="muted">Sin zonas = todas. Las zonas salen de lo que cada persona buscó.</small>
            <div className="row">{[['todos', 'Celu y compu'], ['celu', 'Solo celu'], ['compu', 'Solo compu']].map(([v, l], i) => <label key={v} className="row small" style={{ gap: 6 }}><input type="radio" name="device" value={v} defaultChecked={i === 0} />{l}</label>)}</div>
          </fieldset>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <button className="btn btn-line" name="test" value="1">Mandarme una prueba</button>
            <span className="row" style={{ gap: 10 }}>
              <label className="row small" style={{ gap: 6 }}><input type="checkbox" name="confirm" value="1" /> Confirmo, mandar ahora</label>
              <button className="btn btn-primary">Enviar a {all} dispositivos</button>
            </span>
          </div>
          <p className="tiny muted" style={{ margin: 0 }}>Las alertas de búsqueda y los favoritos también avisan solos por notificación a quien las activó, todos los días con el cron.</p>
        </form>
        <section className="card">
          <h2 style={{ marginTop: 0 }}>Enviadas</h2>
          {!camps.length && <p className="small muted">Todavía no mandaste ninguna.</p>}
          {camps.length > 0 && <div className="tbl-wrap"><table className="tbl">
            <thead><tr><th>Mensaje</th><th>Llegó</th><th>Abrieron</th></tr></thead>
            <tbody>{camps.map((c) => (
              <tr key={c.id}>
                <td><b>{c.title}</b><div className="small muted">{new Date(c.created_at).toLocaleString('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · a {c.targets}{c.author ? ` · ${c.author}` : ''}</div></td>
                <td>{c.sent}<div className="tiny muted">{c.failed ? `${c.failed} fallaron` : ''}</div></td>
                <td>{c.opened} <span className="tiny muted">({pct(c.opened, c.sent)})</span></td>
              </tr>
            ))}</tbody>
          </table></div>}
        </section>
      </div>
    </>
  );
}
