import Link from 'next/link';
import { db, getSetting } from '@/lib/server/db';
import { viewAs } from '@/lib/server/actions/admin';
import { adminSendInvite } from '@/lib/server/actions/negocio-admin';
import { AdminBizForm } from '@/components/app/AdminBizForm';
import { DEFAULT_PLANS, KINDS, kindLabel, type Plan } from '@/lib/plans';
import { ZONES } from '@/lib/data';
import { INV_MSG, invitesByBiz } from '@/lib/server/invite';

export default async function NuevoNegocio({ searchParams }: { searchParams: Promise<{ creado?: string; inv?: string }> }) {
  const sp = await searchParams;
  const creado = Number(sp.creado) || 0;
  const b = creado
    ? (db().prepare('SELECT b.id, b.name, b.slug, b.kind, b.plan, u.email, u.pass FROM businesses b JOIN users u ON u.id = b.owner_id WHERE b.id = ?').get(creado) as
        { id: number; name: string; slug: string; kind: string; plan: string; email: string; pass: string | null } | undefined)
    : undefined;
  const plans = getSetting<Plan[]>('plans', DEFAULT_PLANS);
  const regions = (db().prepare(
    `SELECT c.slug c, c.name cn, p.slug p, p.name pn, r.slug r, r.name rn, r.status s FROM regions r
     JOIN regions p ON p.id = r.parent_id JOIN regions c ON c.id = p.parent_id
     WHERE r.level = 'region' ORDER BY c.sort, p.sort, r.sort`,
  ).all() as unknown as { c: string; cn: string; p: string; pn: string; r: string; rn: string; s: string }[])
    .map((x) => ({ value: `${x.c}|${x.p}|${x.r}`, label: `${x.rn}, ${x.pn} (${x.cn})${x.s === 'activa' ? '' : ` · ${x.s}`}` }));
  const inv = b ? invitesByBiz().get(b.id) : undefined;
  const msg = sp.inv ? INV_MSG[sp.inv] : undefined;
  return (
    <>
      <div className="ap-head">
        <div><h1>Crear negocio</h1><p>Le armás la cuenta a una inmobiliaria, comercio o servicio, le asignás el plan y le cargás propiedades. Cuando esté lista, le mandás la invitación y elige su contraseña.</p></div>
        <Link className="btn btn-line" href="/admin/negocios">Volver a Negocios</Link>
      </div>
      {msg && <div className={msg[0]} role="status">{msg[1]}</div>}
      {b ? (
        <section className="card" style={{ gap: 12 }}>
          <h2>✓ {b.name} ya está creado</h2>
          <p className="small muted" style={{ margin: 0 }}>
            {kindLabel(b.kind)} · plan {plans.find((x) => x.id === b.plan)?.name ?? b.plan} · entra con <b>{b.email}</b>.{' '}
            {b.pass ? 'Ya eligió su contraseña.' : inv?.sent ? `Invitación enviada el ${new Date(inv.ts).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' })}; todavía no eligió contraseña.` : 'Todavía no le mandaste la invitación, así que no sabe nada.'}
          </p>
          <div className="row" style={{ gap: 8 }}>
            {b.kind === 'gestion' ? (
              <form action={viewAs}><input type="hidden" name="id" value={b.id} /><input type="hidden" name="next" value="/gestion" /><button className="btn btn-primary">Abrir su Gestión</button></form>
            ) : (
              <>
                <form action={viewAs}><input type="hidden" name="id" value={b.id} /><input type="hidden" name="next" value="/panel/propiedades/nueva" /><button className="btn btn-primary">Cargarle una propiedad</button></form>
                <form action={viewAs}><input type="hidden" name="id" value={b.id} /><button className="btn btn-dark">Ver como negocio</button></form>
              </>
            )}
            {!b.pass && <form action={adminSendInvite}><input type="hidden" name="id" value={b.id} /><input type="hidden" name="back" value="nuevo" /><button className="btn btn-line">{inv?.sent ? 'Reenviar invitación' : 'Enviar invitación'}</button></form>}
            {b.kind !== 'gestion' && <a className="btn btn-line" href={`/inmobiliaria/${b.slug}`} target="_blank">Su página</a>}
            <Link className="btn btn-line" href="/admin/negocios/nuevo">Crear otro</Link>
          </div>
        </section>
      ) : (
        <AdminBizForm
          kinds={[...KINDS.map((k) => ({ value: k.id, label: k.label })), { value: 'gestion', label: 'Solo inmoya Gestión (administra alquileres, no publica)' }]}
          plans={plans.map((x) => ({ value: x.id, label: x.name }))}
          regions={regions}
          zones={ZONES.filter((z) => z.region === 'gran-mendoza').map((z) => ({ value: z.id, label: z.name }))}
        />
      )}
    </>
  );
}
