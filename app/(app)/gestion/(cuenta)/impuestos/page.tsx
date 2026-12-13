import Link from 'next/link';
import { db } from '@/lib/server/db';
import { requireGestion, unitsOf } from '@/lib/server/gestion';
import { BillForm } from '@/components/gestion/Forms';
import { BillsTable, type BillRow } from '@/components/gestion/BillsTable';
import { BILLS, money, today } from '@/lib/gestion';

export const metadata = { title: 'Impuestos y servicios' };

const OK: Record<string, [string, string]> = {
  boleta: ['okmsg', 'Listo, lo cargamos.'], pagada: ['okmsg', 'Marcado como pagado.'], repetida: ['okmsg', 'Copiado para el mes que viene.'],
  'falta-propiedad': ['err', 'Elegí la propiedad.'], 'archivo-mal': ['err', 'No pudimos leer el archivo. Subí un PDF o una foto.'],
};

export default async function Impuestos({ searchParams }: { searchParams: Promise<{ f?: string; k?: string; ok?: string }> }) {
  const sp = await searchParams;
  const { biz } = await requireGestion();
  const f = ['pendientes', 'vencidos', 'pagados', 'todos'].includes(sp.f ?? '') ? sp.f! : 'pendientes';
  const k = BILLS.some((b) => b.id === sp.k) ? sp.k! : '';
  const d = today();
  const where = f === 'pendientes' ? "b.status = 'pendiente'" : f === 'vencidos' ? "b.status = 'pendiente' AND b.due < ?" : f === 'pagados' ? "b.status = 'pagado'" : '1=1';
  const args: (string | number)[] = [biz.id, ...(f === 'vencidos' ? [d] : []), k, k];
  const rows = db().prepare(
    `SELECT b.*, u.name unit FROM g_bills b JOIN g_units u ON u.id = b.unit_id WHERE b.business_id = ? AND ${where} AND (? = '' OR b.kind = ?)
     ORDER BY ${f === 'pagados' ? 'b.paid_at DESC' : "b.due IS NULL, b.due"} LIMIT 300`,
  ).all(...args) as unknown as BillRow[];
  const s = db().prepare("SELECT SUM(status = 'pendiente') pend, SUM(status = 'pendiente' AND due < ?) late, COALESCE(SUM(CASE WHEN status = 'pendiente' THEN amount END), 0) owed FROM g_bills WHERE business_id = ?").get(d, biz.id) as { pend: number | null; late: number | null; owed: number };
  const units = unitsOf(biz.id);
  const back = `/gestion/impuestos?f=${f}${k ? `&k=${k}` : ''}`;
  return (
    <>
      <div className="ap-head"><div><h1>Impuestos y servicios</h1><p>Municipal, rentas, agua, luz, gas y expensas de cada propiedad: cuánto, cuándo vence, quién lo paga y el comprobante.</p></div></div>
      {sp.ok && OK[sp.ok] && <div className={OK[sp.ok][0]} role="status">{OK[sp.ok][1]}</div>}
      <div className="kpis">
        <div className="kpi"><span className="k">Pendientes</span><span className="n">{s.pend ?? 0}</span><span className="small muted">{money(s.owed)} en total</span></div>
        <div className="kpi"><span className="k">Vencidos</span><span className="n" style={s.late ? { color: 'var(--sun-d)' } : undefined}>{s.late ?? 0}</span><span className="small muted">{s.late ? 'Reclamalos o pagalos' : 'Nada vencido'}</span></div>
      </div>
      {units.length ? (
        <details className="card gmore" open={sp.ok === 'falta-propiedad'}>
          <summary>Cargar impuesto o servicio</summary>
          <BillForm units={units} back={back} />
        </details>
      ) : (
        <section className="card"><p style={{ margin: 0 }}>Primero cargá una propiedad.</p><div><Link href="/gestion/propiedades?nueva=1" className="btn btn-primary">Cargar propiedad</Link></div></section>
      )}
      <div className="row sb">
        <nav className="gtabs" aria-label="Estado">
          {[['pendientes', 'Pendientes'], ['vencidos', 'Vencidos'], ['pagados', 'Pagados'], ['todos', 'Todos']].map(([id, l]) => <Link key={id} href={`/gestion/impuestos?f=${id}${k ? `&k=${k}` : ''}`} aria-current={f === id ? 'page' : undefined}>{l}</Link>)}
        </nav>
        <form className="ginline"><input type="hidden" name="f" value={f} /><select className="inp" name="k" defaultValue={k} aria-label="Tipo"><option value="">Todos los tipos</option>{BILLS.map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}</select><button className="btn btn-line sm">Filtrar</button></form>
      </div>
      <section className="card"><BillsTable rows={rows} back={back} showUnit /></section>
    </>
  );
}
