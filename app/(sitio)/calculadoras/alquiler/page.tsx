import type { Metadata } from 'next';
import Link from 'next/link';
import { indexPoints } from '@/lib/server/indices';
import { suggest } from '@/lib/indices';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Calculadora de aumento de alquiler ICL e IPC',
  description: 'Calculá cuánto aumenta tu alquiler por ICL (BCRA) o IPC (INDEC), con los índices oficiales actualizados todos los días.',
  alternates: { canonical: '/calculadoras/alquiler' },
};

const $ = (n: number) => '$ ' + Math.round(n).toLocaleString('es-AR');
const fd = (d: string) => d.split('-').reverse().join('/');

export default async function CalcAlquiler({ searchParams }: { searchParams: Promise<{ monto?: string; desde?: string; hasta?: string; indice?: string }> }) {
  const sp = await searchParams;
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Argentina/Buenos_Aires' });
  const monto = Number(String(sp.monto ?? '').replace(/\D/g, '')) || 0;
  const desde = /^\d{4}-\d{2}-\d{2}$/.test(sp.desde ?? '') ? sp.desde! : '';
  const hasta = /^\d{4}-\d{2}-\d{2}$/.test(sp.hasta ?? '') ? sp.hasta! : today;
  const indice = sp.indice === 'icl' ? 'icl' : 'ipc';
  const r = monto && desde && desde < hasta ? suggest(indice, indexPoints(indice, new Date(Date.parse(desde) - 75 * 864e5).toISOString().slice(0, 10)), desde, hasta) : null;
  return (
    <main className="wrap calc-page">
      <Link href="/calculadoras" className="small">← Calculadoras</Link>
      <h1 className="display" style={{ fontSize: 'clamp(28px,5vw,42px)' }}>Aumento de alquiler</h1>
      <p className="lead">Poné el alquiler actual y las fechas: te decimos el nuevo monto con el índice oficial.</p>
      <form className="card calc-form">
        <label className="fld"><span>Alquiler actual</span><input className="inp" name="monto" inputMode="numeric" defaultValue={monto || ''} placeholder="450000" required /></label>
        <label className="fld"><span>Desde (inicio del contrato o último aumento)</span><input className="inp" name="desde" type="date" defaultValue={desde} required /></label>
        <label className="fld"><span>Hasta (fecha del aumento)</span><input className="inp" name="hasta" type="date" defaultValue={hasta} required /></label>
        <label className="fld"><span>Índice</span><select className="inp" name="indice" defaultValue={indice}><option value="ipc">IPC (inflación, INDEC)</option><option value="icl">ICL (BCRA, contratos de locación)</option></select></label>
        <button className="btn btn-primary">Calcular</button>
      </form>
      {monto > 0 && desde && (r ? (
        <section className="card calc-res" aria-live="polite">
          <span className="small muted">Nuevo alquiler</span>
          <b className="calc-big">{$(monto * (1 + r.pct / 100))}</b>
          <span>Aumento de <b>{r.pct.toLocaleString('es-AR')}%</b> ({$(monto * r.pct / 100)} más por mes).</span>
          <span className="small muted">{indice.toUpperCase()}: {r.from.value.toLocaleString('es-AR')} ({fd(r.from.date)}) → {r.to.value.toLocaleString('es-AR')} ({fd(r.to.date)}).{r.partial ? ' El índice de la fecha final todavía no se publicó: usamos el último disponible.' : ''}{indice === 'ipc' ? ' En IPC se toma el mes anterior a cada fecha, que es el último publicado.' : ''}</span>
        </section>
      ) : (
        <div className="err" role="alert">No tenemos el índice para esas fechas. Probá con otras fechas o con el otro índice.</div>
      ))}
      <p className="small muted">Cálculo orientativo con datos del BCRA y el INDEC. Lo que vale es lo que dice tu contrato (índice, frecuencia y fecha de cada aumento).</p>
    </main>
  );
}
