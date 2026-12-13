import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AuthSide } from '@/components/app/AuthSide';
import { SignupForm, type RegionOpt } from '@/components/app/SignupForm';
import { businessOf, currentUser, googleEnabled } from '@/lib/server/auth';
import { db } from '@/lib/server/db';

export const metadata: Metadata = { title: 'Sumá tu negocio', description: 'Inmobiliarias, corredores, comercios y servicios: sumate a inmoya en 1 minuto.' };

export default async function Sumate({ searchParams }: { searchParams: Promise<{ k?: string; op?: string; ir?: string }> }) {
  const sp = await searchParams;
  const dueno = sp.k === 'particular';
  const u = await currentUser();
  if (u && businessOf(u.id)) redirect(dueno ? (sp.ir === 'importar' ? '/panel/importar' : `/panel/propiedades/nueva?op=${sp.op ?? 'venta'}`) : '/panel');
  const regions = db().prepare(
    `SELECT c.slug c, c.name cn, p.slug p, p.name pn, r.slug r, r.name rn, r.status s FROM regions r
     JOIN regions p ON p.id = r.parent_id JOIN regions c ON c.id = p.parent_id
     WHERE r.level = 'region' AND r.status != 'pausada' ORDER BY c.sort, p.sort, r.sort`,
  ).all() as unknown as { c: string; cn: string; p: string; pn: string; r: string; rn: string; s: string }[];
  const opts: RegionOpt[] = regions.map((x) => ({ value: `${x.c}|${x.p}|${x.r}`, label: `${x.rn}, ${x.pn} (${x.cn})`, live: x.s === 'activa' }));
  return (
    <main className="auth">
      {dueno
        ? <AuthSide title="Publicá tu casa en 1 minuto." text="Vendé, alquilá o ponela como temporario. Te creás la cuenta, cargás fotos y precio (o pegás el link de Airbnb, Booking o donde ya esté) y listo." />
        : <AuthSide title="Sumá tu negocio en 1 minuto." text="Inmobiliarias, corredores, comercios y servicios. Nos decís qué hacés y dónde, y ya estás publicando. Lo demás lo completás cuando quieras." />}
      <div className="form-side">
        <SignupForm regions={opts} loggedEmail={u?.email ?? null} google={googleEnabled()} initialKind={dueno ? 'particular' : undefined} next={dueno ? (sp.ir === 'importar' ? '/panel/importar' : `/panel/propiedades/nueva?op=${['venta', 'alquiler', 'temporario'].includes(sp.op ?? '') ? sp.op : 'venta'}`) : undefined} />
      </div>
    </main>
  );
}
