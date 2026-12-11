import { db } from '@/lib/server/db';
import { updateRegion } from '@/lib/server/actions/admin';
import { AddRegionForm } from '@/components/app/AdminForms';

type R = { id: number; parent_id: number | null; level: string; slug: string; name: string; status: string; currency: string | null; manager: string | null; sort: number };
const LV: Record<string, string> = { country: 'País', province: 'Provincia', region: 'Región' };
const PILL: Record<string, string> = { activa: 'pill', beta: 'pill w', pronto: 'pill n', pausada: 'pill b' };

export default async function Regiones() {
  const all = db().prepare('SELECT * FROM regions ORDER BY sort, name').all() as unknown as R[];
  const bizBy = new Map((db().prepare('SELECT region, COUNT(*) n FROM businesses GROUP BY region').all() as { region: string; n: number }[]).map((r) => [r.region, r.n]));
  const tree: { r: R; depth: number }[] = [];
  const walk = (pid: number | null, depth: number) => all.filter((r) => r.parent_id === pid).forEach((r) => (tree.push({ r, depth }), walk(r.id, depth + 1)));
  walk(null, 0);
  const label = (r: R) => {
    const p = all.find((x) => x.id === r.parent_id);
    return p ? `${r.name}, ${p.name}` : r.name;
  };
  return (
    <>
      <div className="ap-head"><div><h1>Países, provincias y zonas</h1><p>Se abre lugar por lugar: <b>activa</b> se ve en el sitio, <b>beta</b> acepta negocios, <b>pronto</b> muestra “muy pronto”, <b>pausada</b> se oculta.</p></div></div>
      <section className="card">
        <div className="tbl-wrap"><table className="tbl tree">
          <thead><tr><th>Lugar</th><th>Estado</th><th>Negocios</th><th>Responsable</th><th></th></tr></thead>
          <tbody>
            {tree.map(({ r, depth }) => (
              <tr key={r.id}>
                <td className={'lvl' + depth}>{depth ? <span className="muted">└ </span> : null}<b>{r.name}</b><div className="tiny muted">{LV[r.level]}{r.currency ? ' · ' + r.currency : ''}</div></td>
                <td><span className={PILL[r.status] ?? 'pill n'}>{r.status}</span></td>
                <td>{r.level === 'region' ? bizBy.get(r.slug) ?? 0 : ''}</td>
                <td colSpan={2}>
                  <form action={updateRegion} className="row" style={{ gap: 4, flexWrap: 'nowrap' }}>
                    <input type="hidden" name="id" value={r.id} />
                    <input className="inp" name="manager" defaultValue={r.manager ?? ''} placeholder="Sin asignar" style={{ minHeight: 34, fontSize: 13, maxWidth: 160 }} aria-label="Responsable" />
                    <select name="status" defaultValue={r.status} className="inp" style={{ minHeight: 34, padding: '2px 8px', fontSize: 13, width: 'auto' }} aria-label="Estado">
                      {['activa', 'beta', 'pronto', 'pausada'].map((s) => <option key={s}>{s}</option>)}
                    </select>
                    <button className="btn sm btn-line" style={{ minHeight: 34 }}>Guardar</button>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </section>
      <AddRegionForm parents={all.filter((r) => r.level !== 'region').map((r) => ({ id: r.id, label: label(r) }))} />
      <p className="small muted">Cada región nueva necesita sus zonas dibujadas en el mapa ilustrado: eso lo sumo yo cuando la activen.</p>
    </>
  );
}
