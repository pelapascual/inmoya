import { notFound } from 'next/navigation';
import { db } from '@/lib/server/db';
import { requireGestion } from '@/lib/server/gestion';
import { assignReceipt, cityOf, fmtLong } from '@/lib/server/gestion-docs';
import { enLetras } from '@/lib/gestion-templates';
import { fmtPeriod, money } from '@/lib/gestion';
import { PrintBar } from '@/components/gestion/PrintBar';

export const metadata = { title: 'Recibo de alquiler' };

type Row = { id: number; contract_id: number; period: string; amount: number; paid: number; paid_at: number | null; method: string | null; status: string; receipt_no: number | null; currency: string; unit: string; address: string | null; tenant: string | null; tenant_doc: string | null; owner: string | null };

export default async function Recibo({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { biz } = await requireGestion();
  const q = () => db().prepare(
    `SELECT r.id, r.contract_id, r.period, r.amount, r.paid, r.paid_at, r.method, r.status, r.receipt_no, c.currency, u.name unit, u.address, t.name tenant, t.doc tenant_doc, o.name owner
     FROM g_rents r JOIN g_contracts c ON c.id = r.contract_id JOIN g_units u ON u.id = c.unit_id
     LEFT JOIN g_people t ON t.id = c.tenant_id LEFT JOIN g_people o ON o.id = u.owner_id WHERE r.id = ? AND r.business_id = ?`,
  ).get(Number(id), biz.id) as Row | undefined;
  let r = q();
  if (!r || !['pagado', 'parcial'].includes(r.status)) notFound();
  if (r.receipt_no == null) { assignReceipt(biz.id, r.id); r = q()!; }
  const amt = r.paid || r.amount;
  const cur = r.currency === 'USD' ? 'dólares estadounidenses' : 'pesos';
  const date = fmtLong(new Date(r.paid_at ?? Date.now()).toISOString().slice(0, 10));
  const no = String(r.receipt_no).padStart(6, '0');
  const sheet = (copy: string) => (
    <>
      <div className="gs-head">
        <div>
          <h1>Recibo de alquiler</h1>
          <div className="gs-muted">N.º {no} · {cityOf(biz) ? `${cityOf(biz)}, ` : ''}{date}</div>
        </div>
        <div style={{ textAlign: 'right' }}>
          {biz.logo ? <img src={biz.logo} alt={biz.name} /> : <b>{biz.name}</b>}
          {biz.logo && <div className="gs-muted">{biz.name}</div>}
          {biz.cuit && <div className="gs-muted">CUIT {biz.cuit}</div>}
        </div>
      </div>
      <p>Recibimos de <b>{r.tenant ?? '________'}</b>{r.tenant_doc ? `, DNI ${r.tenant_doc},` : ''} la suma de <b>{cur} {enLetras(amt)}</b> ({money(amt, r.currency)}) en concepto de alquiler de <b>{fmtPeriod(r.period).toLowerCase()}</b>{r.status === 'parcial' ? ' (pago a cuenta)' : ''} del inmueble <b>{r.address || r.unit}</b>{r.owner ? `, propiedad de ${r.owner}` : ''}.</p>
      <p className="gs-big">{money(amt, r.currency)}</p>
      <p className="gs-muted">Forma de pago: {r.method ?? 'transferencia'}.{r.status === 'parcial' ? ` Saldo pendiente del mes: ${money(r.amount - r.paid, r.currency)}.` : ''}</p>
      <div className="gs-sign"><div>Firma y aclaración<br />{biz.name}</div></div>
      <div className="gs-dup">{copy}</div>
    </>
  );
  return (
    <>
      <PrintBar back={`/gestion/contratos/${r.contract_id}`} hint={`Recibo N.º ${no}`} />
      <article className="gsheet">
        {sheet('Original para el inquilino')}
        <div style={{ height: 40 }} />
        {sheet('Duplicado para la administración')}
      </article>
    </>
  );
}
