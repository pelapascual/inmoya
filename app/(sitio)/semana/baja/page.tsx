import type { Metadata } from 'next';
import Link from 'next/link';
import { bajaSemanal } from '@/lib/server/actions/semanal';

export const metadata: Metadata = { title: 'Darse de baja del resumen semanal', robots: { index: false } };

export default async function Baja({ searchParams }: { searchParams: Promise<{ e?: string; t?: string; listo?: string }> }) {
  const { e = '', t = '', listo } = await searchParams;
  return (
    <main className="wrap" style={{ padding: '60px 0', maxWidth: 560 }}>
      {listo === '1' ? (
        <>
          <h1 className="display">Listo, no te mandamos más el resumen semanal</h1>
          <p className="lead">Tus alertas y favoritos siguen andando igual.</p>
          <Link href="/" className="btn btn-line">Volver a inmoya</Link>
        </>
      ) : listo === '0' || !e ? (
        <>
          <h1 className="display">Ese link no es válido</h1>
          <p className="lead">Abrí el link completo desde el mail, o escribinos y te damos de baja.</p>
          <Link href="/" className="btn btn-line">Volver a inmoya</Link>
        </>
      ) : (
        <form action={bajaSemanal}>
          <h1 className="display">¿Dejás de recibir el resumen semanal?</h1>
          <p className="lead">Lo dejamos de mandar a <b>{e.slice(0, 120)}</b>. Tus alertas y favoritos siguen igual.</p>
          <input type="hidden" name="e" value={e.slice(0, 120)} />
          <input type="hidden" name="t" value={t.slice(0, 40)} />
          <button className="btn btn-primary">Sí, darme de baja</button>
        </form>
      )}
    </main>
  );
}
