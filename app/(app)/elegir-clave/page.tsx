import type { Metadata } from 'next';
import Link from 'next/link';
import { AuthSide } from '@/components/app/AuthSide';
import { ChoosePassForm } from '@/components/app/PassForms';
import { readPassToken } from '@/lib/server/invite';

export const metadata: Metadata = { title: 'Elegí tu contraseña', robots: { index: false } };

export default async function ElegirClave({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const t = (await searchParams).t ?? '';
  const u = readPassToken(t);
  return (
    <main className="auth">
      <AuthSide title="Tu negocio, ya en inmoya." text="Elegí tu contraseña y entrá a tu panel: tus propiedades, las consultas y quién mira cada aviso, todo en un lugar." />
      <div className="form-side">
        {u ? <ChoosePassForm token={t} email={u.email} first={!u.hasPass} /> : (
          <div className="form-box">
            <h1>Este link ya no sirve</h1>
            <p className="muted" style={{ margin: 0 }}>Puede que ya lo hayas usado o que haya vencido. Pedí uno nuevo y te llega al toque.</p>
            <Link className="btn btn-primary" href="/olvide-clave">Pedir un link nuevo</Link>
            <p className="small muted" style={{ margin: 0 }}>¿Ya elegiste tu contraseña? <Link href="/entrar">Entrá</Link></p>
          </div>
        )}
      </div>
    </main>
  );
}
