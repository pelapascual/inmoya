import { requireGestion } from '@/lib/server/gestion';
import { RentCalc } from '@/components/gestion/RentCalc';
import { parseCalc } from '@/lib/server/calc';

export const metadata = { title: 'Calculadora de alquiler' };

export default async function Calculadora({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  await requireGestion();
  return (
    <>
      <div className="ap-head"><div><h1>Calculadora de alquiler</h1><p>Para un alquiler que no cargaste o para responderle rápido a un cliente: monto, mes de inicio e índice.</p></div></div>
      <RentCalc action="/gestion/calculadora" input={parseCalc(sp)} raw={sp} />
    </>
  );
}
