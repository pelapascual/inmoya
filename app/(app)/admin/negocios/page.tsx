import { db, getSetting } from '@/lib/server/db';
import { setGestion, updateBusiness, viewAs } from '@/lib/server/actions/admin';
import { DEFAULT_PLANS, kindLabel, type Plan } from '@/lib/plans';

type B = { id: number; name: string; slug: string; kind: string; plan: string; verified: number; status: string; created_at: number; email: string; whatsapp: string | null; props: number; leads: number; gestion_status: string | null; gestion_until: number | null; import_off: number; consent_ts: number | null };

const GES: Record<string, string> = { prueba: 'Prueba gratis', activa: 'Abono pago', cortesia: 'De regalo', baja: 'Dada de baja' };

export default async function Negocios({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const q = ((await searchParams).q ?? '').trim();
  const plans = getSetting<Plan[]>('plans', DEFAULT_PLANS);
  const rows = db().prepare(
    `SELECT b.id, b.name, b.slug, b.kind, b.plan, b.verified, b.status, b.created_at, u.email, b.whatsapp, b.gestion_status, b.gestion_until, b.import_off,
       (SELECT MAX(ts) FROM import_consents WHERE business_id = b.id) consent_ts,
       (SELECT COUNT(*) FROM listings WHERE business_id = b.id AND status = 'activa') props,
       (SELECT COUNT(*) FROM leads WHERE business_id = b.id) leads
     FROM businesses b JOIN users u ON u.id = b.owner_id
     WHERE (? = '' OR b.name LIKE ? OR u.email LIKE ? OR b.cuit LIKE ?) ORDER BY b.created_at DESC LIMIT 300`,
  ).all(q, `%${q}%`, `%${q}%`, `%${q}%`) as unknown as B[];
  const sel = (b: B, field: string, value: string, opts: [string, string][]) => (
    <form action={updateBusiness} className="row" style={{ gap: 4, flexWrap: 'nowrap' }}>
      <input type="hidden" name="id" value={b.id} /><input type="hidden" name="field" value={field} />
      <select name="value" defaultValue={value} className="inp" style={{ minHeight: 34, padding: '2px 8px', fontSize: 13, width: 'auto' }} aria-label={field}>
        {opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
      <button className="btn sm btn-line" style={{ minHeight: 34 }}>OK</button>
    </form>
  );
  return (
    <>
      <div className="ap-head">
        <div><h1>Negocios</h1><p>{rows.length} {q ? 'encontrados' : 'en total'}. Cambiá plan, verificación, importador o entrá a su panel para ayudarlos.</p></div>
        <form className="row"><input className="inp" name="q" defaultValue={q} placeholder="Buscar por nombre, email o CUIT" style={{ width: 280 }} /><button className="btn btn-line">Buscar</button></form>
      </div>
      <section className="card">
        {!rows.length ? <div className="empty"><strong>Todavía no se sumó ningún negocio</strong><span>Compartí inmoya.com.ar/sumate con las inmobiliarias.</span></div> : (
          <div className="tbl-wrap"><table className="tbl">
            <thead><tr><th>Negocio</th><th>Plan</th><th>Verificado</th><th>Cuenta</th><th>Publicadas</th><th>Consultas</th><th>Importador</th><th>inmoya Gestión</th><th></th></tr></thead>
            <tbody>
              {rows.map((b) => (
                <tr key={b.id}>
                  <td><b>{b.name}</b><div className="small muted">{kindLabel(b.kind)} · {b.email}{b.whatsapp ? ' · ' + b.whatsapp : ''}</div><div className="tiny muted">Alta {new Date(b.created_at).toLocaleDateString('es-AR')}</div></td>
                  <td>{sel(b, 'plan', b.plan, plans.map((p) => [p.id, p.name] as [string, string]))}</td>
                  <td>{sel(b, 'verified', String(b.verified), [['0', 'No'], ['1', 'Sí']])}</td>
                  <td>{sel(b, 'status', b.status, [['activo', 'Activo'], ['suspendido', 'Suspendido']])}</td>
                  <td>{b.props}</td><td>{b.leads}</td>
                  <td>
                    {sel(b, 'import', b.import_off ? 'off' : 'on', [['on', 'Prendido'], ['off', 'Apagado']])}
                    <div className="tiny muted" style={{ marginTop: 4 }}>{b.consent_ts ? `Aceptó responsabilidad: ${new Date(b.consent_ts).toLocaleDateString('es-AR')}` : 'Nunca importó'}</div>
                  </td>
                  <td>
                    <div className="small" style={{ marginBottom: 4 }}>{b.gestion_status ? <><b>{GES[b.gestion_status] ?? b.gestion_status}</b>{b.gestion_until ? ` hasta ${new Date(b.gestion_until).toLocaleDateString('es-AR')}` : b.gestion_status === 'cortesia' ? ' sin vencimiento' : ''}</> : <span className="muted">No la tiene</span>}</div>
                    <form action={setGestion} className="row" style={{ gap: 4, flexWrap: 'nowrap' }}>
                      <input type="hidden" name="id" value={b.id} />
                      <select name="mode" className="inp" defaultValue="cortesia" style={{ minHeight: 34, padding: '2px 8px', fontSize: 13, width: 'auto' }} aria-label="Gestión">
                        <option value="cortesia">Regalar</option><option value="prueba">Prueba gratis</option><option value="activa">Abono pago</option><option value="no">Sacar</option>
                      </select>
                      <select name="months" className="inp" defaultValue="0" style={{ minHeight: 34, padding: '2px 8px', fontSize: 13, width: 'auto' }} aria-label="Por cuánto (solo para regalar)">
                        <option value="0">Sin vencimiento</option><option value="1">1 mes</option><option value="3">3 meses</option><option value="6">6 meses</option><option value="12">12 meses</option>
                      </select>
                      <button className="btn sm btn-line" style={{ minHeight: 34 }}>OK</button>
                    </form>
                  </td>
                  <td>
                    <div className="row" style={{ gap: 4, flexWrap: 'nowrap' }}>
                      {b.kind !== 'gestion' && <form action={viewAs}><input type="hidden" name="id" value={b.id} /><button className="btn sm btn-dark">Ver como negocio</button></form>}
                      {b.gestion_status && <form action={viewAs}><input type="hidden" name="id" value={b.id} /><input type="hidden" name="next" value="/gestion" /><button className="btn sm btn-dark">Abrir su Gestión</button></form>}
                      {b.kind !== 'gestion' && <a className="btn sm btn-line" href={`/inmobiliaria/${b.slug}`} target="_blank">Página</a>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table></div>
        )}
      </section>
    </>
  );
}
