import type { Metadata } from 'next';
import Link from 'next/link';
import { bajaEnvios } from '@/lib/server/actions/envios';

export const metadata: Metadata = { title: 'Dejar de recibir mails de inmoya', robots: { index: false } };

export default async function Baja({ searchParams }: { searchParams: Promise<{ e?: string; t?: string; listo?: string }> }) {
  const { e = '', t = '', listo } = await searchParams;
  return (
    <main className="wrap" style={{ padding: '60px 0', maxWidth: 560 }}>
      {listo === '1' ? (
        <>
          <h1 className="display">Listo, no te mandamos más estos mails</h1>
          <p className="lead">Los avisos de tu cuenta (pagos, consultas, tus alertas y favoritos) siguen llegando igual.</p>
          <Link href="/" className="btn btn-line">Volver a inmoya</Link>
        </>
      ) : listo === '0' || !e ? (
        <>
          <h1 className="display">Ese link no es válido</h1>
          <p className="lead">Abrí el link completo desde el mail, o respondé el mail y te damos de baja.</p>
          <Link href="/" className="btn btn-line">Volver a inmoya</Link>
        </>
      ) : (
        <form action={bajaEnvios}>
          <h1 className="display">¿Dejás de recibir novedades de inmoya por mail?</h1>
          <p className="lead">No le mandamos más novedades ni el resumen semanal a <b>{e.slice(0, 120)}</b>. Los avisos de tu cuenta siguen llegando.</p>
          <input type="hidden" name="e" value={e.slice(0, 120)} />
          <input type="hidden" name="t" value={t.slice(0, 40)} />
          <button className="btn btn-primary">Sí, darme de baja</button>
        </form>
      )}
    </main>
  );
}
