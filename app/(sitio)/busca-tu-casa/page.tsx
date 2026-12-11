import type { Metadata } from 'next';
import { BuscaTuCasa } from '@/components/btc/BuscaTuCasa';

export const metadata: Metadata = {
  title: 'Buscá tu casa según tu semana',
  description: 'Contanos dónde laburás, qué deporte hacés y por dónde te movés. Te mostramos qué zonas y propiedades de Gran Mendoza te simplifican el día.',
};

export default function Page() {
  return (
    <>
      <section className="wrap" style={{ paddingTop: 36 }}>
        <p className="eyebrow">Gran Mendoza · todas las inmobiliarias en un lugar</p>
        <h1 className="display" style={{ margin: '8px 0 0', fontSize: 'clamp(32px, 4.4vw, 54px)', lineHeight: 1.02, letterSpacing: '-0.04em', maxWidth: 900 }}>
          Contanos cómo es tu semana. Te mostramos dónde te conviene vivir.
        </h1>
        <p className="muted" style={{ margin: '14px 0 0', fontSize: 17, maxWidth: 760 }}>
          Elegís quiénes viven, dónde laburás, qué deporte hacés y por dónde te movés. Ordenamos cada propiedad por cuánto te simplifica el día, no por quién pagó más.
        </p>
      </section>
      <BuscaTuCasa />
    </>
  );
}
