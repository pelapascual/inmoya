import { db } from '@/lib/server/db';
import { saveSemanal, sendSemanalNow } from '@/lib/server/actions/semanal';
import { bizWeek, bizWeekText, weekData, weeklyCfg, weeklyClientList, weeklyText } from '@/lib/server/weekly';
import { mailReady } from '@/lib/server/mail';
import { CopyButton } from '@/components/app/CopyButton';

export default async function Semanal({ searchParams }: { searchParams: Promise<{ ok?: string; n?: string; a?: string }> }) {
  const sp = await searchParams;
  const d = weekData();
  const txt = weeklyText(d);
  const cfg = weeklyCfg();
  const subs = weeklyClientList().length;
  const bizs = db().prepare(`SELECT id, name, whatsapp, email FROM businesses WHERE status = 'activo' ORDER BY name`).all() as { id: number; name: string; whatsapp: string | null; email: string | null }[];
  const ready = mailReady();
  return (
    <>
      <div className="ap-head"><div><h1>Resumen semanal</h1><p>Lo nuevo de la semana armado solo: para mandar por mail a quienes buscan, para pegar en WhatsApp o redes, y un resumen de visitas y consultas para cada negocio.</p></div></div>
      {sp.ok === 'guardado' && <div className="okmsg" role="status">Guardado.</div>}
      {sp.ok === 'enviado' && <div className="okmsg" role="status">Listo: salieron {sp.n} mails {sp.a === 'negocios' ? 'a negocios' : 'a quienes buscan'}.</div>}
      {!ready && <div className="notice wm-notice">Los mails todavía no salen: falta cargar SMTP_PASS en la aplicación de cPanel. El texto para WhatsApp y redes ya lo podés usar.</div>}

      <div className="two">
        <section className="card">
          <h2>Esta semana</h2>
          <ul className="small" style={{ margin: 0, paddingLeft: 18, lineHeight: 1.8 }}>
            <li><b>{d.nuevas.length}</b> propiedades nuevas</li>
            <li><b>{d.bajas.length}</b> bajaron de precio</li>
            <li><b>{d.negocios}</b> negocios nuevos</li>
            <li><b>{d.total}</b> propiedades publicadas en total</li>
          </ul>
          <p className="small" style={{ marginBottom: 0 }}>Página pública para compartir: <a href="/semana" target="_blank">inmoya.com.ar/semana</a></p>
        </section>
        <section className="card">
          <h2>Mandar solo cada lunes</h2>
          <form action={saveSemanal} className="col" style={{ display: 'grid', gap: 8 }}>
            <label className="switch-row"><input type="checkbox" name="clientes" defaultChecked={cfg.clientes} /> A quienes buscan ({subs} con mail, de alertas, favoritos y CRM con permiso)</label>
            <label className="switch-row"><input type="checkbox" name="negocios" defaultChecked={cfg.negocios} /> A cada negocio, con sus visitas y consultas</label>
            <div><button className="btn btn-line">Guardar</button></div>
          </form>
          <p className="tiny muted" style={{ marginBottom: 0 }}>Sale con el cron diario, los lunes. Cada mail trae un link para darse de baja. Solo se manda si hubo novedades.</p>
        </section>
      </div>

      <section className="card">
        <div className="row" style={{ justifyContent: 'space-between' }}><h2 style={{ margin: 0 }}>Texto para WhatsApp y redes</h2><div className="row" style={{ gap: 8 }}><CopyButton text={txt} /><a className="btn btn-primary" href={`https://wa.me/?text=${encodeURIComponent(txt)}`} target="_blank" rel="noopener">Mandar por WhatsApp</a></div></div>
        <pre className="semanal-txt">{txt}</pre>
        <form action={sendSemanalNow} className="row" style={{ gap: 8 }}>
          <input type="hidden" name="a" value="clientes" />
          <button className="btn btn-line" disabled={!ready || !subs}>Mandarlo ahora por mail a {subs} {subs === 1 ? 'persona' : 'personas'}</button>
        </form>
      </section>

      <section className="card">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <h2 style={{ margin: 0 }}>Resumen para cada negocio</h2>
          <form action={sendSemanalNow}><input type="hidden" name="a" value="negocios" /><button className="btn btn-line" disabled={!ready}>Mandar por mail a todos</button></form>
        </div>
        <div className="tbl-wrap"><table className="tbl">
          <thead><tr><th>Negocio</th><th>Visitas</th><th>Consultas</th><th>Activos</th><th></th></tr></thead>
          <tbody>{bizs.map((b) => {
            const w = bizWeek(b.id);
            const wa = (b.whatsapp || '').replace(/\D/g, '');
            return (
              <tr key={b.id}>
                <td><b>{b.name}</b><div className="tiny muted">{b.email || 'sin mail'}</div></td>
                <td>{w.visitas}</td><td>{w.consultas}</td><td>{w.activas}</td>
                <td>{wa ? <a className="btn sm btn-line" target="_blank" rel="noopener" href={`https://wa.me/${wa}?text=${encodeURIComponent(bizWeekText(b.name, w))}`}>WhatsApp</a> : <span className="tiny muted">sin WhatsApp</span>}</td>
              </tr>
            );
          })}</tbody>
        </table></div>
      </section>
    </>
  );
}
