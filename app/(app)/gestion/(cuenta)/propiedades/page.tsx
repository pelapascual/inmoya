import Link from 'next/link';
import { db } from '@/lib/server/db';
import { peopleOf, requireGestion } from '@/lib/server/gestion';
import { UnitForm } from '@/components/gestion/Forms';
import { fmtDate, modalidadLabel, money, unitTipoLabel } from '@/lib/gestion';

export const metadata = { title: 'Propiedades' };

type Row = { id: number; name: string; tipo: string; modalidad: string; address: string | null; owner: string | null; cid: number | null; tenant: string | null; rent: number | null; currency: string | null; end: string | null; bills: number };

export default async function Propiedades({ searchParams }: { searchParams: Promise<{ ok?: string; nueva?: string }> }) {
  const sp = await searchParams;
  const { biz } = await requireGestion();
  const rows = db().prepare(
    `SELECT u.id, u.name, u.tipo, u.modalidad, u.address, o.name owner, c.id cid, t.name tenant, c.rent, c.currency, c.end,
       (SELECT COUNT(*) FROM g_bills b WHERE b.unit_id = u.id AND b.status = 'pendiente' AND b.approval = 'aprobado') bills
     FROM g_units u LEFT JOIN g_people o ON o.id = u.owner_id
     LEFT JOIN g_contracts c ON c.id = (SELECT id FROM g_contracts WHERE unit_id = u.id AND status = 'vigente' ORDER BY start DESC LIMIT 1)
     LEFT JOIN g_people t ON t.id = c.tenant_id
     WHERE u.business_id = ? ORDER BY u.name COLLATE NOCASE`,
  ).all(biz.id) as unknown as Row[];
  const listings = db().prepare("SELECT id, title, tipo, barrio FROM listings WHERE business_id = ? AND op = 'alquiler' ORDER BY updated_at DESC LIMIT 200").all(biz.id) as { id: number; title: string | null; tipo: string; barrio: string | null }[];
  const free = rows.filter((r) => !r.cid).length;
  return (
    <>
      <div className="ap-head"><div><h1>Propiedades</h1><p>{rows.length ? `${rows.length} administradas · ${rows.length - free} alquiladas · ${free} libres` : 'Todas las propiedades que administrás: casas, deptos, oficinas, locales y temporarios.'}</p></div></div>
      {sp.ok === 'borrado' && <div className="okmsg" role="status">Listo, la borramos con sus contratos e impuestos.</div>}
      <details className="card gmore" open={!rows.length || !!sp.nueva}>
        <summary>Cargar una propiedad</summary>
        <UnitForm owners={peopleOf(biz.id, 'propietario')} listings={listings} />
      </details>
      {rows.length > 0 && (
        <section className="card">
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr><th>Propiedad</th><th>Propietario</th><th>Inquilino</th><th className="num">Alquiler</th><th>Contrato hasta</th><th></th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td><Link href={`/gestion/propiedades/${r.id}`}><b>{r.name}</b></Link><div className="small muted">{unitTipoLabel(r.tipo)} · {modalidadLabel(r.modalidad)}{r.address ? ` · ${r.address}` : ''}</div></td>
                    <td>{r.owner ?? <span className="muted">—</span>}</td>
                    <td>{r.cid ? r.tenant ?? 'Sin cargar' : <span className="pill n">Libre</span>}</td>
                    <td className="num">{r.rent ? money(r.rent, r.currency ?? 'ARS') : '—'}</td>
                    <td>{r.end ? fmtDate(r.end) : '—'}{r.bills ? <div className="small" style={{ color: 'var(--sun-d)' }}>{r.bills} impuestos pendientes</div> : null}</td>
                    <td>{r.cid ? <Link className="btn btn-line sm" href={`/gestion/contratos/${r.cid}`}>Contrato</Link> : <Link className="btn btn-primary sm" href={`/gestion/contratos/nuevo?unit=${r.id}`}>Alquilar</Link>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}
