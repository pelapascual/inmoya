import { requireBusiness } from '@/lib/server/auth';
import { db } from '@/lib/server/db';
import { addBusinessAdmin, removeBusinessAdmin, resendBusinessAdmin } from '@/lib/server/actions/admins';

const OK: Record<string, string> = {
  sumado: 'Listo, lo sumamos como administrador.',
  quitado: 'Listo, ya no administra este negocio.',
  reenviado: 'Le volvimos a mandar el mail.',
};
const INV: Record<string, string> = {
  enviado: 'Le llegó un mail para entrar.',
  'sin-mail': 'Ojo: el mail no salió porque falta configurar el correo del sitio. Avisale que entre con "Me olvidé la contraseña".',
  error: 'Ojo: no pudimos mandarle el mail. Probá "Reenviar mail" en un rato.',
};
const ERR: Record<string, string> = {
  mail: 'Ese mail no parece válido.',
  max: 'Llegaste al máximo de 10 administradores. Quitá a alguien para sumar a otra persona.',
  dueno: 'Ese mail es el del dueño de la cuenta: ya administra el negocio.',
  ya: 'Esa persona ya es administradora.',
  otro: 'Ese mail ya tiene su propio negocio en inmoya o administra otro. Para sumarla, que use otro mail.',
  permiso: 'Solo el dueño de la cuenta puede quitar a otros administradores.',
};
const fdate = (ts: number) => new Date(ts).toLocaleDateString('es-AR', { day: 'numeric', month: 'short', year: 'numeric' });

/** Pantalla "Administradores": la misma en Publicar (/panel) y en Gestión (/gestion). */
export async function AdminsPage({ base, sp }: { base: '/panel/administradores' | '/gestion/administradores'; sp: Record<string, string | undefined> }) {
  const { user, biz, impersonating } = await requireBusiness(base.startsWith('/gestion') ? '/gestion/alta' : '/sumate');
  const owner = db().prepare('SELECT id, email, name FROM users WHERE id = ?').get(biz.owner_id) as { id: number; email: string; name: string | null } | undefined;
  const admins = db().prepare(
    `SELECT u.id, u.email, u.name, (u.pass IS NOT NULL OR u.google_sub IS NOT NULL) active, a.created_at, b.name by_name, b.email by_email
     FROM business_admins a JOIN users u ON u.id = a.user_id LEFT JOIN users b ON b.id = a.added_by
     WHERE a.business_id = ? ORDER BY a.created_at`,
  ).all(biz.id) as { id: number; email: string; name: string | null; active: number; created_at: number; by_name: string | null; by_email: string | null }[];
  const canRemove = biz.owner_id === user.id || impersonating;
  return (
    <>
      <div className="ap-head">
        <div>
          <h1>Administradores</h1>
          <p>Las personas que manejan {biz.name} en inmoya. Cada una entra con su propio mail y contraseña, y ve y puede hacer lo mismo que vos.</p>
        </div>
      </div>
      {sp.ok && OK[sp.ok] && <div className="okmsg" role="status">{OK[sp.ok]} {sp.inv && INV[sp.inv]}</div>}
      {sp.e && ERR[sp.e] && <div className="err" role="alert">{ERR[sp.e]}</div>}

      <section className="card">
        <h2>Sumar un administrador</h2>
        <form action={addBusinessAdmin} className="row adm-add">
          <input type="hidden" name="back" value={base} />
          <input className="inp" type="email" name="email" required placeholder="mail@ejemplo.com" aria-label="Mail de la persona" autoComplete="off" />
          <button className="btn btn-dark">Sumar</button>
        </form>
        <p className="small muted" style={{ margin: 0 }}>Le llega un mail para elegir su contraseña y entrar. Si ya tiene cuenta en inmoya, entra con la que usa siempre.</p>
      </section>

      <section className="card">
        <h2>Quiénes administran</h2>
        <ul className="adm-list">
          {owner && (
            <li>
              <div className="av">{(owner.name || owner.email)[0].toUpperCase()}</div>
              <div className="adm-who"><b>{owner.name || owner.email}{owner.id === user.id ? ' (vos)' : ''}</b><span>{owner.name ? owner.email + ' · ' : ''}Dueño de la cuenta</span></div>
            </li>
          )}
          {admins.map((a) => (
            <li key={a.id}>
              <div className="av">{(a.name || a.email)[0].toUpperCase()}</div>
              <div className="adm-who">
                <b>{a.name || a.email}{a.id === user.id ? ' (vos)' : ''}</b>
                <span>
                  {a.name ? a.email + ' · ' : ''}Administrador desde el {fdate(a.created_at)}{a.by_name || a.by_email ? `, lo sumó ${a.by_name || a.by_email}` : ''}
                  {!a.active && <em className="adm-pend"> · Todavía no eligió su contraseña</em>}
                </span>
              </div>
              <div className="row adm-act">
                {!a.active && a.id !== user.id && (
                  <form action={resendBusinessAdmin}>
                    <input type="hidden" name="back" value={base} /><input type="hidden" name="user" value={a.id} />
                    <button className="btn sm btn-line">Reenviar mail</button>
                  </form>
                )}
                {(canRemove || a.id === user.id) && (
                  <form action={removeBusinessAdmin}>
                    <input type="hidden" name="back" value={base} /><input type="hidden" name="user" value={a.id} />
                    <button className="btn sm btn-line">{a.id === user.id ? 'Dejar de administrar' : 'Quitar'}</button>
                  </form>
                )}
              </div>
            </li>
          ))}
        </ul>
        {!admins.length && <p className="small muted" style={{ margin: 0 }}>Por ahora solo vos. Sumá a tus socios, empleados o a quien te ayude con los avisos.</p>}
      </section>
    </>
  );
}
