import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AuthSide } from '@/components/app/AuthSide';
import { SignupForm, type RegionOpt } from '@/components/app/SignupForm';
import { KINDS } from '@/lib/plans';
import { businessOf, currentUser, googleEnabled } from '@/lib/server/auth';
import { db } from '@/lib/server/db';

export const metadata: Metadata = { title: 'Sumá tu negocio', description: 'Inmobiliarias, corredores, comercios y servicios: sumate a inmoya en 1 minuto.' };

export default async function Sumate({ searchParams }: { searchParams: Promise<{ tipo?: string; op?: string; ir?: string }> }) {
  const sp = await searchParams;
  // Desde la portada (Vender / Poner en alquiler) llega ?tipo=particular&op=venta|alquiler.
  const op = sp.op === 'venta' || sp.op === 'alquiler' || sp.op === 'temporario' ? sp.op : null;
  const importar = sp.ir === 'importar';
  const kind = KINDS.some((k) => k.id === sp.tipo) ? sp.tipo : undefined;
  const u = await currentUser();
  if (u && businessOf(u.id)) redirect(importar ? '/panel/importar' : op ? `/panel/propiedades/nueva?op=${op}` : '/panel');
  const regions = db().prepare(
    `SELECT c.slug c, c.name cn, p.slug p, p.name pn, r.slug r, r.name rn, r.status s FROM regions r
     JOIN regions p ON p.id = r.parent_id JOIN regions c ON c.id = p.parent_id
     WHERE r.level = 'region' AND r.status != 'pausada' ORDER BY c.sort, p.sort, r.sort`,
  ).all() as unknown as { c: string; cn: string; p: string; pn: string; r: string; rn: string; s: string }[];
  const opts: RegionOpt[] = regions.map((x) => ({ value: `${x.c}|${x.p}|${x.r}`, label: `${x.rn}, ${x.pn} (${x.cn})`, live: x.s === 'activa' }));
  return (
    <main className="auth">
      {kind === 'particular' ? (
        <AuthSide
          title={op === 'alquiler' ? 'Poné tu propiedad en alquiler.' : op === 'venta' ? 'Vendé tu propiedad.' : op === 'temporario' ? 'Ponela como temporario.' : 'Publicá tu propiedad.'}
          text="Como dueño directo: creás tu cuenta en un minuto, cargás fotos y datos, y las consultas te llegan a vos. Pagás solo por aviso."
        />
      ) : (
        <AuthSide title="Sumá tu negocio en 1 minuto." text="Inmobiliarias, corredores, comercios y servicios. Nos decís qué hacés y dónde, y ya estás publicando. Lo demás lo completás cuando quieras." />
      )}
      <div className="form-side">
        <SignupForm regions={opts} loggedEmail={u?.email ?? null} google={googleEnabled()} initialKind={kind} op={op} importar={importar} />
      </div>
    </main>
  );
}
