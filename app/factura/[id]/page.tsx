import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import QRCode from 'qrcode';
import { db } from '@/lib/server/db';
import { arcaConf } from '@/lib/server/payconf';
import { COND_IVA, TIPO_CBTE, arcaQrUrl, invoiceNumber, type Invoice } from '@/lib/server/arca';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Factura', robots: { index: false, follow: false } };

const LETRA: Record<number, string> = { 1: 'A', 6: 'B', 11: 'C' };
const fmt = (s: string | null) => (s && s.length === 8 ? `${s.slice(6, 8)}/${s.slice(4, 6)}/${s.slice(0, 4)}` : '');
const $ = (n: number) => n.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Factura para ver, imprimir o guardar en PDF. Se abre solo con el link secreto que recibe el negocio.
export default async function Factura({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ t?: string }> }) {
  const [{ id }, { t }] = await Promise.all([params, searchParams]);
  const i = db().prepare("SELECT * FROM invoices WHERE id = ? AND status = 'ok'").get(Number(id)) as Invoice | undefined;
  if (!i || !t || t !== i.token) notFound();
  const b = db().prepare('SELECT name, cuit FROM businesses WHERE id = ?').get(i.business_id) as { name: string; cuit: string | null };
  const c = arcaConf();
  const qr = await QRCode.toString(arcaQrUrl(i, c.cuit), { type: 'svg', margin: 0, width: 120 });
  return (
    <main className="factura">
      <style>{`
        .factura{max-width:820px;margin:24px auto;padding:28px;background:#fff;color:#111;font:14px/1.45 Inter,system-ui,sans-serif;border:1px solid #ddd;border-radius:12px}
        .factura h1{font:700 22px 'Space Grotesk',Inter,sans-serif;margin:0}
        .f-top{display:grid;grid-template-columns:1fr 80px 1fr;gap:16px;border-bottom:2px solid #13212C;padding-bottom:16px}
        .f-letra{display:grid;place-items:center;border:2px solid #13212C;border-radius:8px;height:72px;font:700 40px 'Space Grotesk',sans-serif}
        .f-letra small{font-size:10px;font-weight:400;margin-top:-10px}
        .f-sec{padding:14px 0;border-bottom:1px solid #ddd}
        .f-tbl{width:100%;border-collapse:collapse;margin-top:8px}.f-tbl th,.f-tbl td{padding:8px;border-bottom:1px solid #eee;text-align:left}.f-tbl td:last-child,.f-tbl th:last-child{text-align:right}
        .f-total{display:flex;justify-content:flex-end;gap:24px;font:700 20px 'Space Grotesk',sans-serif;padding-top:12px}
        .f-cae{display:flex;gap:16px;align-items:center;justify-content:space-between;padding-top:16px}
        .f-print{display:flex;justify-content:flex-end;margin:0 auto;max-width:820px}
        .f-print button{background:#13212C;color:#5EE0B5;border:0;border-radius:999px;padding:10px 18px;font-weight:600;cursor:pointer}
        @media print{.f-print,.a11y{display:none!important}.factura{border:0;margin:0}}
        @media (max-width:640px){.f-top{grid-template-columns:1fr}.f-letra{width:80px}}
      `}</style>
      <div className="f-print"><button type="button" data-print>Imprimir o guardar PDF</button></div>
      <script dangerouslySetInnerHTML={{ __html: "document.querySelector('[data-print]').onclick=()=>print()" }} />
      <div className="f-top">
        <div>
          <h1>{c.razon || 'inmoya'}</h1>
          <div>{c.domicilio}</div>
          <div>{c.cond === 'monotributo' ? 'Responsable Monotributo' : 'IVA Responsable Inscripto'}</div>
        </div>
        <div className="f-letra">{LETRA[i.tipo]}<small>COD. {String(i.tipo).padStart(3, '0')}</small></div>
        <div>
          <b>{TIPO_CBTE[i.tipo]}</b><br />
          N° {invoiceNumber(i)}<br />
          Fecha: {fmt(i.fecha)}<br />
          CUIT: {c.cuit}{c.iibb ? <><br />IIBB: {c.iibb}</> : null}{c.inicio ? <><br />Inicio de actividades: {c.inicio.split('-').reverse().join('/')}</> : null}
        </div>
      </div>
      <div className="f-sec">
        <b>Cliente:</b> {b.name}<br />
        {i.doc_tipo === 80 ? `CUIT: ${i.doc_nro} · ${COND_IVA[i.cond] ?? ''}` : 'Consumidor final'}<br />
        Condición de venta: Contado / Mercado Pago / Transferencia
      </div>
      <table className="f-tbl">
        <thead><tr><th>Concepto</th><th>Importe</th></tr></thead>
        <tbody><tr><td>{i.concept}</td><td>$ {$(i.total)}</td></tr></tbody>
      </table>
      <div className="f-total"><span>Total</span><span>$ {$(i.total)}</span></div>
      <div className="f-cae">
        <div dangerouslySetInnerHTML={{ __html: qr }} />
        <div style={{ textAlign: 'right' }}>
          <b>CAE:</b> {i.cae}<br />
          <b>Vencimiento del CAE:</b> {fmt(i.cae_vto)}<br />
          <span style={{ fontSize: 12, color: '#555' }}>Comprobante autorizado por ARCA{i.prod ? '' : ' · AMBIENTE DE PRUEBAS, SIN VALIDEZ FISCAL'}</span>
        </div>
      </div>
    </main>
  );
}
