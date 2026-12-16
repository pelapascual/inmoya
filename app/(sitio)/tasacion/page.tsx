import type { Metadata } from 'next';
import Link from 'next/link';
import { ZONES, zoneName } from '@/lib/data';
import { TIPOS, isTipo } from '@/lib/tipos';
import type { ZoneId } from '@/lib/types';
import { estimate } from '@/lib/server/tasacion';
import { pedirTasacion } from '@/lib/server/actions/tasacion';

export const metadata: Metadata = {
  title: '¿Cuánto vale tu casa? Tasación online en Mendoza',
  description: 'Calculá cuánto vale tu propiedad con los precios por m² de las publicadas en tu zona, y pedí que una inmobiliaria de la zona te la tase sin costo.',
  alternates: { canonical: '/tasacion' },
};

type SP = { op?: string; tipo?: string; zona?: string; m2?: string; dorms?: string; ok?: string; err?: string };
const fmt = (n: number, c: string) => (c === 'USD' ? 'US$ ' : '$ ') + Math.round(n).toLocaleString('es-AR');

export default async function Tasacion({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const op = sp.op === 'alquiler' ? 'alquiler' : 'venta';
  const tipo = isTipo(sp.tipo ?? '') ? sp.tipo! : 'Casa';
  const zona = ZONES.some((z) => z.id === sp.zona) ? sp.zona! : '';
  const m2 = Math.max(0, Math.min(100000, Number(sp.m2) || 0));
  const est = zona && m2 ? estimate(op, tipo, zona, m2) : null;
  const asked = !!(zona && m2);
  return (
    <main className="wrap calc-page">
      <p className="eyebrow"><Link href="/calculadoras">Herramientas</Link></p>
      <h1 className="display" style={{ fontSize: 'clamp(30px,5vw,46px)' }}>¿Cuánto vale tu propiedad?</h1>
      <p className="lead">Te damos un valor de referencia con los precios reales por m² de lo publicado en tu zona. Si querés un número firme, pedí que una inmobiliaria de la zona te la tase.</p>
      {sp.ok && <div className="okmsg" role="status">¡Listo! Le pasamos tu pedido a las inmobiliarias de la zona. Te van a escribir al contacto que dejaste.</div>}
      <form className="card calc-form">
        <label className="fld"><span>Para</span><select className="inp" name="op" defaultValue={op}><option value="venta">Vender</option><option value="alquiler">Alquilar</option></select></label>
        <label className="fld"><span>Tipo</span><select className="inp" name="tipo" defaultValue={tipo}>{TIPOS.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
        <label className="fld"><span>Zona</span><select className="inp" name="zona" defaultValue={zona} required><option value="">Elegí…</option>{ZONES.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}</select></label>
        <label className="fld"><span>m² cubiertos</span><input className="inp" name="m2" inputMode="numeric" defaultValue={m2 || ''} required /></label>
        <label className="fld"><span>Dormitorios</span><input className="inp" name="dorms" inputMode="numeric" defaultValue={sp.dorms ?? ''} /></label>
        <div><button className="btn btn-primary">Calcular</button></div>
      </form>

      {asked && (
        <section className="card calc-res">
          {est ? (
            <>
              <p className="small muted" style={{ margin: 0 }}>{op === 'venta' ? 'Valor de venta estimado' : 'Alquiler mensual estimado'} · {TIPOS.find((t) => t.id === tipo)?.name}, {m2} m² en {zoneName(zona as ZoneId)}</p>
              <p className="calc-big">{fmt(est.low, est.currency)} a {fmt(est.high, est.currency)}</p>
              <p className="small">Referencia: {fmt(est.perM2, est.currency)} por m², con {est.n} {est.n === 1 ? 'propiedad publicada' : 'propiedades publicadas'} {est.scope === 'tipo' ? 'del mismo tipo en la zona' : 'en la zona (de todos los tipos)'}.</p>
              {est.scope === 'pocas' && <p className="small" style={{ color: 'var(--sun-d)' }}>Hay pocas publicadas en esta zona: tomalo con pinzas y pedí una tasación.</p>}
            </>
          ) : (
            <p style={{ margin: 0 }}>Todavía no hay suficientes propiedades publicadas en {zoneName(zona as ZoneId)} para calcularlo. Pedí que una inmobiliaria de la zona te la tase.</p>
          )}
          <p className="tiny muted">Es un valor orientativo con los precios pedidos (no los de cierre). No es una tasación profesional: el estado, la ubicación exacta y los detalles cambian mucho el precio.</p>
        </section>
      )}

      {asked && !sp.ok && (
        <form action={pedirTasacion} className="card calc-form" style={{ marginTop: 16 }}>
          <h2 style={{ margin: 0, gridColumn: '1 / -1' }}>Quiero que una inmobiliaria la tase</h2>
          {(['op', 'tipo', 'zona', 'm2'] as const).map((k) => <input key={k} type="hidden" name={k} value={String({ op, tipo, zona, m2 }[k])} />)}
          <input type="hidden" name="dorms" value={sp.dorms ?? ''} />
          {est && <><input type="hidden" name="low" value={est.low} /><input type="hidden" name="high" value={est.high} /></>}
          <label className="fld"><span>Tu nombre</span><input className="inp" name="name" required maxLength={80} /></label>
          <label className="fld"><span>WhatsApp o email</span><input className="inp" name="contact" required maxLength={120} /></label>
          <label className="fld"><span>Barrio</span><input className="inp" name="barrio" maxLength={80} /></label>
          <label className="fld" style={{ gridColumn: '1 / -1' }}><span>Algo más (opcional)</span><textarea className="inp" name="note" rows={2} maxLength={600} /></label>
          <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ position: 'absolute', left: -9999 }} />
          <p className="tiny muted" style={{ gridColumn: '1 / -1', margin: 0 }}>Al enviarlo, aceptás que las inmobiliarias de {zone(zona)} que publican en inmoya te contacten por esta tasación. inmoya no tasa ni intermedia. <Link href="/privacidad">Privacidad</Link></p>
          {sp.err && <p className="err" style={{ gridColumn: '1 / -1' }}>Completá nombre y contacto.</p>}
          <div><button className="btn btn-primary">Pedir tasación</button></div>
        </form>
      )}
    </main>
  );
}

const zone = (z: string) => { try { return zoneName(z as ZoneId); } catch { return 'la zona'; } };
