import type { Metadata } from 'next';
import Link from 'next/link';
import { RentCalc } from '@/components/gestion/RentCalc';
import { parseCalc } from '@/lib/server/calc';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Calculadora de alquiler: actualizá por IPC, ICL, CER o Casa Propia',
  description: 'Poné cuánto pagabas y desde qué mes, elegí el índice del contrato y mirá a cuánto queda hoy tu alquiler. Con los datos oficiales del INDEC y el BCRA, actualizados todos los días.',
  alternates: { canonical: '/calculadoras/alquiler' },
};

const FAQ = [
  ['¿Qué índice usa mi contrato?', 'Está en la cláusula de ajuste o actualización. Desde el DNU 70/2023 el índice y cada cuánto se ajusta los acuerdan las partes: los más usados son el IPC (inflación del INDEC), el ICL del BCRA (el de la vieja ley de alquileres), el CER y el índice Casa Propia.'],
  ['¿Cómo se calcula?', 'Se divide el valor del índice en el mes del último ajuste por el valor del mes en que arrancó el contrato (o del ajuste anterior) y se multiplica por el alquiler. Con IPC y Casa Propia se toman los datos mensuales; con ICL y CER, los diarios.'],
  ['¿Por qué el resultado puede cambiar?', 'El INDEC publica el IPC a mediados de cada mes. Si todavía no salió el dato del último mes, el cálculo usa lo publicado hasta hoy y te lo avisamos.'],
];

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  return (
    <main className="wrap rcalc-page" style={{ paddingTop: 16, paddingBottom: 32, maxWidth: 920 }}>
      <Link href="/calculadoras" className="small">← Calculadoras</Link>
      <h1>Calculadora de alquiler</h1>
      <p className="lead">Poné cuánto pagabas, desde qué mes y con qué índice se actualiza. Te decimos a cuánto queda hoy, con los datos oficiales del INDEC y el BCRA.</p>
      <RentCalc action="/calculadoras/alquiler" input={parseCalc(sp)} raw={sp} />
      <section className="ges-promo" style={{ marginTop: 24 }}>
        <div className="ges-promo-txt">
          <p className="ges-promo-kick"><img src="/icons/ges-192.png" alt="" width={32} height={32} /> inmoya Gestión</p>
          <h2>¿Administrás alquileres?</h2>
          <p>inmoya Gestión hace esta cuenta sola en cada contrato, te avisa cuándo toca el aumento y le manda el mensaje al inquilino.</p>
        </div>
        <div className="ges-promo-box"><Link href="/gestion/alta" className="btn btn-primary">Probar gratis</Link><small>Sin tarjeta.</small></div>
      </section>
      <section style={{ marginTop: 24 }}>
        <h2>Preguntas frecuentes</h2>
        {FAQ.map(([q, a]) => <details key={q} className="rcalc-faq"><summary>{q}</summary><p>{a}</p></details>)}
      </section>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: FAQ.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) }) }} />
    </main>
  );
}
