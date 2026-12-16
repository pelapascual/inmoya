import { notFound } from 'next/navigation';
import { db } from '@/lib/server/db';
import { loadPortal } from '@/lib/server/portal';
import { assignReceipt, cityOf, fmtLong } from '@/lib/server/gestion-docs';
import { PrintBar } from '@/components/gestion/PrintBar';
import { RECEIPT_SQL, Receipt, type ReceiptRow } from '@/components/gestion/Receipt';

export const metadata = { title: 'Recibo de alquiler', robots: { index: false } };

export default async function ReciboInquilino({ params }: { params: Promise<{ token: string; rent: string }> }) {
  const { token, rent } = await params;
  const P = loadPortal(token);
  if (!P) notFound();
  const q = () => db().prepare(RECEIPT_SQL).get(Number(rent), P.biz.id) as ReceiptRow | undefined;
  let r = q();
  if (!r || r.contract_id !== P.c.id || !['pagado', 'parcial'].includes(r.status)) notFound();
  if (r.receipt_no == null) { assignReceipt(P.biz.id, r.id); r = q()!; }
  return (
    <div className="gprint">
      <PrintBar back={`/gestion/inquilino/${token}#cuotas`} />
      <article className="gsheet">
        <Receipt r={r} biz={P.biz} city={cityOf(P.biz)} date={fmtLong(new Date(r.paid_at ?? Date.now()).toISOString().slice(0, 10))} copies={['Recibo para el inquilino']} />
      </article>
    </div>
  );
}
