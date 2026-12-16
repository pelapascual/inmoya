import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Calculadoras: aumento de alquiler y gastos de escritura',
  description: 'Calculá el aumento de tu alquiler por IPC, ICL, CER o Casa Propia con los índices oficiales, y cuánto vas a gastar para escriturar en Mendoza.',
  alternates: { canonical: '/calculadoras' },
};

export default function Calculadoras() {
  return (
    <main className="wrap calc-page">
      <p className="eyebrow">Herramientas</p>
      <h1 className="display" style={{ fontSize: 'clamp(30px,5vw,46px)' }}>Calculadoras</h1>
      <div className="seg-grid" style={{ marginTop: 16 }}>
        <Link href="/calculadoras/alquiler" className="card calc-card"><strong>📈 Aumento de alquiler</strong><span className="small">IPC, ICL, CER o Casa Propia, con los índices oficiales del BCRA y el INDEC.</span></Link>
        <Link href="/calculadoras/escritura" className="card calc-card"><strong>🖋️ Gastos de escritura</strong><span className="small">Cuánto paga el comprador y cuánto el vendedor.</span></Link>
        <Link href="/buscar?op=venta" className="card calc-card"><strong>🏦 Crédito hipotecario</strong><span className="small">El simulador está en cada ficha de venta.</span></Link>
        <Link href="/tasacion" className="card calc-card"><strong>🏷️ ¿Cuánto vale tu casa?</strong><span className="small">Tasación online con los precios reales de tu zona.</span></Link>
      </div>
    </main>
  );
}
