import type { Metadata } from 'next';
import Link from 'next/link';
import { getSetting } from '@/lib/server/db';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Calculadora de gastos de escritura en Mendoza',
  description: 'Calculá cuánto cuesta escriturar una propiedad: impuesto de sellos, honorarios del escribano, comisión inmobiliaria y certificados, para comprador y vendedor.',
  alternates: { canonical: '/calculadoras/escritura' },
};

// Porcentajes orientativos. Se pueden cambiar en la calculadora y el super admin puede ajustar los de partida (setting 'calc_escritura').
type Rates = { sellos: number; escribano: number; iva_escribano: number };
const DEF: Rates = { sellos: 3, escribano: 1.5, iva_escribano: 21 };

const n = (v: string | undefined, d: number) => { const x = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(x) && x >= 0 ? x : d; };
const money = (v: number, cur: string) => (cur === 'USD' ? 'US$ ' : '$ ') + Math.round(v).toLocaleString('es-AR');

export default async function CalcEscritura({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const base = { ...DEF, ...getSetting<Partial<Rates>>('calc_escritura', {}) };
  const precio = Number(String(sp.precio ?? '').replace(/\D/g, '')) || 0;
  const cur = sp.moneda === 'ARS' ? 'ARS' : 'USD';
  const sellos = n(sp.sellos, base.sellos);
  const esc = n(sp.escribano, base.escribano);
  const comC = n(sp.com_c, 0);
  const comV = n(sp.com_v, 0);
  const cert = Number(String(sp.cert ?? '').replace(/\D/g, '')) || 0;
  const rows = precio ? [
    { t: `Impuesto de sellos (${sellos}% en total, mitad cada uno)`, c: precio * sellos / 200, v: precio * sellos / 200 },
    { t: `Honorarios del escribano (${esc}% + IVA)`, c: precio * esc / 100 * (1 + base.iva_escribano / 100), v: 0 },
    { t: `Comisión inmobiliaria`, c: precio * comC / 100, v: precio * comV / 100 },
    { t: 'Certificados y gastos fijos', c: 0, v: cert },
  ] : [];
  const totC = rows.reduce((a, r) => a + r.c, 0);
  const totV = rows.reduce((a, r) => a + r.v, 0);
  return (
    <main className="wrap calc-page">
      <Link href="/calculadoras" className="small">← Calculadoras</Link>
      <h1 className="display" style={{ fontSize: 'clamp(28px,5vw,42px)' }}>Gastos de escritura</h1>
      <p className="lead">Una idea de cuánto suma escriturar, para el comprador y para el vendedor.</p>
      <form className="card calc-form">
        <label className="fld"><span>Precio de la propiedad</span><input className="inp" name="precio" inputMode="numeric" defaultValue={precio || ''} placeholder="120000" required /></label>
        <label className="fld"><span>Moneda</span><select className="inp" name="moneda" defaultValue={cur}><option value="USD">Dólares</option><option value="ARS">Pesos</option></select></label>
        <label className="fld"><span>Impuesto de sellos, % total</span><input className="inp" name="sellos" inputMode="decimal" defaultValue={sellos} /></label>
        <label className="fld"><span>Escribano, % (paga el comprador)</span><input className="inp" name="escribano" inputMode="decimal" defaultValue={esc} /></label>
        <label className="fld"><span>Comisión inmobiliaria comprador, %</span><input className="inp" name="com_c" inputMode="decimal" defaultValue={comC || ''} placeholder="La que te cobre la inmo" /></label>
        <label className="fld"><span>Comisión inmobiliaria vendedor, %</span><input className="inp" name="com_v" inputMode="decimal" defaultValue={comV || ''} placeholder="La que te cobre la inmo" /></label>
        <label className="fld"><span>Certificados y gastos del vendedor (monto)</span><input className="inp" name="cert" inputMode="numeric" defaultValue={cert || ''} placeholder="Opcional" /></label>
        <button className="btn btn-primary">Calcular</button>
      </form>
      {precio > 0 && (
        <section className="card calc-res">
          <div className="tbl-wrap"><table className="tbl">
            <thead><tr><th>Concepto</th><th>Comprador</th><th>Vendedor</th></tr></thead>
            <tbody>
              {rows.map((r) => <tr key={r.t}><td>{r.t}</td><td>{r.c ? money(r.c, cur) : '—'}</td><td>{r.v ? money(r.v, cur) : '—'}</td></tr>)}
              <tr><td><b>Total</b></td><td><b>{money(totC, cur)}</b> <span className="small muted">({(totC / precio * 100).toFixed(1)}%)</span></td><td><b>{money(totV, cur)}</b> <span className="small muted">({(totV / precio * 100).toFixed(1)}%)</span></td></tr>
            </tbody>
          </table></div>
        </section>
      )}
      <p className="small muted">Valores orientativos. Los porcentajes se pueden cambiar arriba. El impuesto de sellos puede tener exenciones (por ejemplo, vivienda única) y los honorarios dependen del arancel notarial y del valor de la escritura: confirmá siempre con tu escribano. Si el vendedor tiene que pagar impuestos a la transferencia o ganancias, se suman aparte.</p>
    </main>
  );
}
