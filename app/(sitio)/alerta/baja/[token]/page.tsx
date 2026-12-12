import type { Metadata } from 'next';
import Link from 'next/link';
import { unsubscribe } from '@/lib/server/alerts';

export const metadata: Metadata = { title: 'Alerta cancelada', robots: { index: false } };
export const dynamic = 'force-dynamic';

export default async function Baja({ params }: { params: Promise<{ token: string }> }) {
  const ok = unsubscribe((await params).token.slice(0, 40));
  return (
    <main className="wrap" style={{ padding: '60px 16px', maxWidth: 560, textAlign: 'center' }}>
      <h1 className="display" style={{ fontSize: 32 }}>{ok ? 'Listo, no te escribimos más' : 'Ese link ya no sirve'}</h1>
      <p style={{ color: 'var(--muted)' }}>{ok ? 'Cancelamos tu alerta. Si querés, podés armar otra cuando quieras desde el buscador.' : 'Puede que la alerta ya estuviera cancelada.'}</p>
      <Link href="/buscar" className="btn btn-primary">Ir al buscador</Link>
    </main>
  );
}
