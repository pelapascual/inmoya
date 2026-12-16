import Link from 'next/link';
import { db } from '@/lib/server/db';
import { requireGestion } from '@/lib/server/gestion';
import { PersonForm } from '@/components/gestion/Forms';
import { ROLES, roleLabel } from '@/lib/gestion';

export const metadata = { title: 'Inquilinos y dueños' };

type Row = { id: number; role: string; name: string; whatsapp: string | null; email: string | null; doc: string | null; units: string | null };

export default async function Personas({ searchParams }: { searchParams: Promise<{ r?: string; q?: string; ok?: string }> }) {
  const sp = await searchParams;
  const { biz } = await requireGestion();
  const role = ROLES.some((r) => r.id === sp.r) ? sp.r! : '';
  const q = (sp.q ?? '').trim().slice(0, 60);
  const rows = db().prepare(
    `SELECT p.id, p.role, p.name, p.whatsapp, p.email, p.doc,
       COALESCE((SELECT group_concat(u.name, ', ') FROM g_contracts c JOIN g_units u ON u.id = c.unit_id WHERE c.tenant_id = p.id AND c.status = 'vigente'),
                (SELECT group_concat(u.name, ', ') FROM g_units u WHERE u.owner_id = p.id),
                (SELECT group_concat(u.name, ', ') FROM g_contracts c JOIN json_each(c.guarantors) j JOIN g_units u ON u.id = c.unit_id WHERE j.value = p.id AND c.status = 'vigente'),
                (SELECT group_concat(DISTINCT u.name) FROM g_links l JOIN g_units u ON u.id = l.unit_id WHERE l.person_id = p.id)) units
     FROM g_people p WHERE p.business_id = ? AND (? = '' OR p.role = ?) AND (? = '' OR p.name LIKE ? OR p.doc LIKE ? OR p.whatsapp LIKE ?)
     ORDER BY p.name COLLATE NOCASE LIMIT 500`,
  ).all(biz.id, role, role, q, `%${q}%`, `%${q}%`, `%${q}%`) as unknown as Row[];
  const counts = Object.fromEntries((db().prepare('SELECT role, COUNT(*) n FROM g_people WHERE business_id = ? GROUP BY role').all(biz.id) as { role: string; n: number }[]).map((r) => [r.role, r.n]));
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  return (
    <>
      <div className="ap-head"><div><h1>Inquilinos y dueños</h1><p>Inquilinos, propietarios, garantes y otros contactos, con sus datos y sus propiedades.</p></div></div>
      {sp.ok === 'borrado' && <div className="okmsg" role="status">Listo, lo borramos.</div>}
      <div className="row sb">
        <nav className="gtabs" aria-label="Filtrar">
          <Link href="/gestion/personas" aria-current={!role ? 'page' : undefined}>Todos ({total})</Link>
          {ROLES.map((r) => <Link key={r.id} href={`/gestion/personas?r=${r.id}`} aria-current={role === r.id ? 'page' : undefined}>{r.plural} ({counts[r.id] ?? 0})</Link>)}
        </nav>
        <form className="ginline">{role && <input type="hidden" name="r" value={role} />}<input className="inp" name="q" defaultValue={q} placeholder="Buscar por nombre, DNI o teléfono" /><button className="btn btn-line sm">Buscar</button></form>
      </div>
      <details className="card gmore" open={!total}>
        <summary>Cargar una persona</summary>
        <PersonForm role={role || undefined} />
      </details>
      {rows.length > 0 && (
        <section className="card">
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr><th>Nombre</th><th>Es</th><th>WhatsApp</th><th>DNI</th><th>Propiedad</th></tr></thead>
              <tbody>
                {rows.map((p) => (
                  <tr key={p.id}>
                    <td><Link href={`/gestion/personas/${p.id}`}><b>{p.name}</b></Link>{p.email && <div className="small muted">{p.email}</div>}</td>
                    <td><span className={p.role === 'inquilino' ? 'pill' : p.role === 'propietario' ? 'pill m' : 'pill n'}>{roleLabel(p.role)}</span></td>
                    <td>{p.whatsapp ?? <span className="muted">—</span>}</td>
                    <td>{p.doc ?? <span className="muted">—</span>}</td>
                    <td className="small">{p.units ?? <span className="muted">—</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      {total > 0 && !rows.length && <p className="small muted">No encontramos a nadie con eso.</p>}
    </>
  );
}
