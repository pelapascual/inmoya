import { notFound } from 'next/navigation';
import { db } from '@/lib/server/db';
import { requireGestion } from '@/lib/server/gestion';
import { assignReceipt, cityOf, fmtLong } from '@/lib/server/gestion-docs';
import { PrintBar } from '@/components/gestion/PrintBar';
import { RECEIPT_SQL, Receipt, type ReceiptRow } from '@/components/gestion/Receipt';

export const metadata = { title: 'Recibo de alquiler' };

export default async function Recibo({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { biz } = await requireGestion();
  const q = () => db().prepare(RECEIPT_SQL).get(Number(id), biz.id) as ReceiptRow | undefined;
  let r = q();
  if (!r || !['pagado', 'parcial'].includes(r.status)) notFound();
  if (r.receipt_no == null) { assignReceipt(biz.id, r.id); r = q()!; }
  return (
    <>
      <PrintBar back={`/gestion/contratos/${r.contract_id}`} hint={`Recibo N.º ${String(r.receipt_no).padStart(6, '0')}`} />
      <article className="gsheet">
        <Receipt r={r} biz={biz} city={cityOf(biz)} date={fmtLong(new Date(r.paid_at ?? Date.now()).toISOString().slice(0, 10))} />
      </article>
    </>
  );
}
