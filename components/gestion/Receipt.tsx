import { enLetras } from '@/lib/gestion-templates';
import { fmtPeriod, money } from '@/lib/gestion';

export type ReceiptRow = { id: number; contract_id: number; period: string; amount: number; paid: number; paid_at: number | null; method: string | null; status: string; receipt_no: number | null; currency: string; unit: string; address: string | null; tenant: string | null; tenant_doc: string | null; owner: string | null };
export const RECEIPT_SQL = `SELECT r.id, r.contract_id, r.period, r.amount, r.paid, r.paid_at, r.method, r.status, r.receipt_no, c.currency, u.name unit, u.address, t.name tenant, t.doc tenant_doc, o.name owner
  FROM g_rents r JOIN g_contracts c ON c.id = r.contract_id JOIN g_units u ON u.id = c.unit_id
  LEFT JOIN g_people t ON t.id = c.tenant_id LEFT JOIN g_people o ON o.id = u.owner_id WHERE r.id = ? AND r.business_id = ?`;

/** Recibo de alquiler (original y duplicado). Lo usan la inmobiliaria y el link del inquilino. */
export function Receipt({ r, biz, city, date, copies = ['Original para el inquilino', 'Duplicado para la administración'] }: {
  r: ReceiptRow; biz: { name: string; logo: string | null; cuit: string | null }; city: string; date: string; copies?: string[];
}) {
  const amt = r.paid || r.amount;
  const cur = r.currency === 'USD' ? 'dólares estadounidenses' : 'pesos';
  const no = String(r.receipt_no ?? 0).padStart(6, '0');
  return (
    <>
      {copies.map((copy, i) => (
        <div key={copy}>
          {i > 0 && <div style={{ height: 40 }} />}
          <div className="gs-head">
            <div>
              <h1>Recibo de alquiler</h1>
              <div className="gs-muted">N.º {no} · {city ? `${city}, ` : ''}{date}</div>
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
        </div>
      ))}
    </>
  );
}
