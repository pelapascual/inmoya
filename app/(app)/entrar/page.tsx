import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AuthSide } from '@/components/app/AuthSide';
import { LoginForm } from '@/components/app/LoginForm';
import { currentUser, googleEnabled } from '@/lib/server/auth';

export const metadata: Metadata = { title: 'Ingresar', robots: { index: false } };

export default async function Entrar({ searchParams }: { searchParams: Promise<{ next?: string; e?: string }> }) {
  const sp = await searchParams;
  const u = await currentUser();
  if (u) redirect(sp.next && sp.next.startsWith('/') && !sp.next.startsWith('//') ? sp.next : '/panel');
  return (
    <main className="auth">
      <AuthSide title="Tu inmobiliaria, en un solo panel." text="Cargá o importá tus propiedades, sumá videos e Instagram, respondé consultas y mirá quién ve cada aviso." />
      <div className="form-side">
        <LoginForm google={googleEnabled()} next={sp.next ?? ''} googleError={sp.e === 'google'} />
      </div>
    </main>
  );
}
