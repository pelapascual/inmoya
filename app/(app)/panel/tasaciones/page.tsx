import { requireBusiness } from '@/lib/server/auth';
import { db } from '@/lib/server/db';
import { parseJSON } from '@/lib/server/listings';
import { zoneName } from '@/lib/data';
import type { ZoneId } from '@/lib/types';

type T = { id: number; op: string; tipo: string; zona: string; barrio: string | null; m2: number; dorms: number; est_low: number | null; est_high: number | null; currency: string; name: string; contact: string; note: string | null; ts: number };
const fmt = (n: number, c: string) => (c === 'USD' ? 'US$ ' : '$ ') + Math.round(n).toLocaleString('es-AR');

// Pedidos de tasación de dueños de las zonas donde trabaja la inmobiliaria (las elige en Mi negocio).
export default async function Tasaciones() {
  const { biz, user } = await requireBusiness();
  const zones = parseJSON<string[]>(biz.zones, []);
  const all = user.role === 'admin' && biz.kind !== 'inmobiliaria';
  const rows = (biz.kind === 'inmobiliaria' || all) && (zones.length || all)
    ? db().prepare(`SELECT * FROM tasaciones ${all ? '' : `WHERE zona IN (${zones.map(() => '?').join(',')})`} ORDER BY ts DESC LIMIT 200`).all(...(all ? [] : zones)) as T[]
    : [];
  return (
    <>
      <div className="ap-head"><div><h1>Pedidos de tasación</h1><p>Dueños que usaron la tasación online y quieren que una inmobiliaria de su zona les tase. Escribiles rápido: el primero que responde suele quedarse con la propiedad.</p></div></div>
      {biz.kind !== 'inmobiliaria' && !all ? <p className="card muted">Esto es para inmobiliarias.</p> : !zones.length && !all ? <p className="card muted">Elegí tus zonas en Mi negocio para recibir pedidos.</p> : rows.length ? (
        <div className="tbl-wrap card"><table className="tbl">
          <thead><tr><th>Fecha</th><th>Propiedad</th><th>Estimado</th><th>Contacto</th></tr></thead>
          <tbody>{rows.map((r) => {
            const wa = r.contact.replace(/\D/g, '');
            return (
              <tr key={r.id}>
                <td className="small">{new Date(r.ts).toLocaleDateString('es-AR')}</td>
                <td><b>{r.op === 'venta' ? 'Vender' : 'Alquilar'}</b> · {r.tipo}, {r.m2} m²{r.dorms ? `, ${r.dorms} dorm.` : ''}<div className="tiny muted">{r.barrio ? r.barrio + ', ' : ''}{(() => { try { return zoneName(r.zona as ZoneId); } catch { return r.zona; } })()}{r.note ? ' · ' + r.note : ''}</div></td>
                <td className="small">{r.est_low && r.est_high ? `${fmt(r.est_low, r.currency)} a ${fmt(r.est_high, r.currency)}` : '—'}</td>
                <td><b>{r.name}</b><div className="small">{r.contact.includes('@') ? <a href={`mailto:${r.contact}`}>{r.contact}</a> : wa.length >= 8 ? <a href={`https://wa.me/${wa.startsWith('54') ? wa : '549' + wa.replace(/^0/, '')}`} target="_blank" rel="noopener noreferrer">{r.contact}</a> : r.contact}</div></td>
              </tr>
            );
          })}</tbody>
        </table></div>
      ) : <p className="card muted">Todavía no hay pedidos en tus zonas.</p>}
    </>
  );
}
