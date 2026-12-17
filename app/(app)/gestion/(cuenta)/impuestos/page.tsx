import Link from 'next/link';
import { db } from '@/lib/server/db';
import { requireGestion, unitsOf } from '@/lib/server/gestion';
import { BillForm } from '@/components/gestion/Forms';
import { BillsTable, type BillRow } from '@/components/gestion/BillsTable';
import { EXPENSE_CATS, money, today } from '@/lib/gestion';

export const metadata = { title: 'Gastos e impuestos' };

const OK: Record<string, [string, string]> = {
  boleta: ['okmsg', 'Listo, lo cargamos.'], pagada: ['okmsg', 'Marcado como pagado.'], repetida: ['okmsg', 'Copiado para el mes que viene.'], reparto: ['okmsg', 'Listo, cambiamos quién lo paga y cuánto le toca a cada uno.'],
  aprobado: ['okmsg', 'Aprobado. Le avisamos al inquilino en su app.'], rechazado: ['okmsg', 'Rechazado. El inquilino lo ve en su app con el motivo.'],
  'falta-propiedad': ['err', 'Elegí la propiedad.'], 'archivo-mal': ['err', 'No pudimos leer el archivo. Subí una foto o un PDF de hasta 8 MB.'],
};
const TABS = [['pendientes', 'Pendientes'], ['vencidos', 'Vencidos'], ['aprobar', 'Para aprobar'], ['pagados', 'Pagados'], ['todos', 'Todos']] as const;

export default async function Impuestos({ searchParams }: { searchParams: Promise<{ f?: string; c?: string; ok?: string }> }) {
  const sp = await searchParams;
  const { biz } = await requireGestion();
  const d = today();
  const review = (db().prepare("SELECT COUNT(*) n FROM g_bills WHERE business_id = ? AND approval = 'pendiente'").get(biz.id) as { n: number }).n;
  const f = TABS.some(([id]) => id === sp.f) ? sp.f! : review ? 'aprobar' : 'pendientes';
  const c = EXPENSE_CATS.some((x) => x.id === sp.c) ? sp.c! : '';
  const where = {
    pendientes: "b.status = 'pendiente' AND b.approval = 'aprobado'",
    vencidos: "b.status = 'pendiente' AND b.approval = 'aprobado' AND b.due < ?",
    aprobar: "b.approval = 'pendiente'",
    pagados: "b.status = 'pagado' AND b.approval = 'aprobado'",
    todos: '1=1',
  }[f]!;
  const args: (string | number)[] = [biz.id, ...(f === 'vencidos' ? [d] : []), c, c];
  const rows = db().prepare(
    `SELECT b.*, u.name unit FROM g_bills b JOIN g_units u ON u.id = b.unit_id WHERE b.business_id = ? AND ${where} AND (? = '' OR b.category = ?)
     ORDER BY ${f === 'pagados' ? 'b.paid_at DESC' : f === 'aprobar' || f === 'todos' ? 'b.created_at DESC' : 'b.due IS NULL, b.due'} LIMIT 300`,
  ).all(...args) as unknown as BillRow[];
  const s = db().prepare("SELECT SUM(status = 'pendiente') pend, SUM(status = 'pendiente' AND due < ?) late, COALESCE(SUM(CASE WHEN status = 'pendiente' THEN amount END), 0) owed FROM g_bills WHERE business_id = ? AND approval = 'aprobado'").get(d, biz.id) as { pend: number | null; late: number | null; owed: number };
  const units = unitsOf(biz.id);
  const link = (ff: string, cc: string) => `/gestion/impuestos?f=${ff}${cc ? `&c=${cc}` : ''}`;
  const back = link(f, c);
  return (
    <>
      <div className="ap-head"><div><h1>Gastos e impuestos</h1><p>Impuestos, servicios, gastos y reparaciones de cada propiedad: cuánto, cuándo vence, quién lo paga y el comprobante. Lo que carga el inquilino desde su app te queda para aprobar.</p></div></div>
      {sp.ok && OK[sp.ok] && <div className={OK[sp.ok][0]} role="status">{OK[sp.ok][1]}</div>}
      <div className="kpis">
        <div className="kpi"><span className="k">Pendientes</span><span className="n">{s.pend ?? 0}</span><span className="small muted">{money(s.owed)} en total</span></div>
        <div className="kpi"><span className="k">Vencidos</span><span className="n" style={s.late ? { color: 'var(--sun-d)' } : undefined}>{s.late ?? 0}</span><span className="small muted">{s.late ? 'Reclamalos o pagalos' : 'Nada vencido'}</span></div>
        <div className="kpi"><span className="k">Para aprobar</span><span className="n" style={review ? { color: 'var(--sun-d)' } : undefined}>{review}</span><span className="small muted">{review ? 'Cargados por inquilinos' : 'Nada para revisar'}</span></div>
      </div>
      {units.length ? (
        <details className="card gmore" open={sp.ok === 'falta-propiedad'}>
          <summary>Cargar un gasto o impuesto</summary>
          <BillForm units={units} back={back} />
        </details>
      ) : (
        <section className="card"><p style={{ margin: 0 }}>Primero cargá una propiedad.</p><div><Link href="/gestion/propiedades?nueva=1" className="btn btn-primary">Cargar propiedad</Link></div></section>
      )}
      <nav className="gtabs" aria-label="Estado">
        {TABS.map(([id, l]) => <Link key={id} href={link(id, c)} aria-current={f === id ? 'page' : undefined}>{l}{id === 'aprobar' && review ? ` (${review})` : ''}</Link>)}
      </nav>
      <nav className="gtabs gtabs-sm" aria-label="Categoría">
        <Link href={link(f, '')} aria-current={!c ? 'page' : undefined}>Todas</Link>
        {EXPENSE_CATS.map((x) => <Link key={x.id} href={link(f, x.id)} aria-current={c === x.id ? 'page' : undefined}>{x.label}</Link>)}
      </nav>
      <section className="card"><BillsTable rows={rows} back={back} showUnit /></section>
    </>
  );
}
