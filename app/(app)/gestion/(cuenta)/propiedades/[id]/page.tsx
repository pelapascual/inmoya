import Link from 'next/link';
import { notFound } from 'next/navigation';
import { db } from '@/lib/server/db';
import { linksOf, peopleOf, requireGestion, type GUnit } from '@/lib/server/gestion';
import { LinksCard } from '@/components/gestion/Links';
import { deleteUnit } from '@/lib/server/actions/gestion';
import { BillForm, UnitForm } from '@/components/gestion/Forms';
import { BillsTable, type BillRow } from '@/components/gestion/BillsTable';
import { fmtDate, indexShort, modalidadLabel, money, unitTipoLabel } from '@/lib/gestion';

export const metadata = { title: 'Propiedad' };

export default async function Propiedad({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const { biz } = await requireGestion();
  const u = db().prepare('SELECT * FROM g_units WHERE id = ? AND business_id = ?').get(Number(id), biz.id) as GUnit | undefined;
  if (!u) notFound();
  const links = linksOf(biz.id, { unit: u.id });
  const contracts = db().prepare('SELECT c.id, c.start, c.end, c.rent, c.currency, c.status, c.index_kind, p.name tenant FROM g_contracts c LEFT JOIN g_people p ON p.id = c.tenant_id WHERE c.unit_id = ? ORDER BY c.start DESC').all(u.id) as { id: number; start: string; end: string; rent: number; currency: string; status: string; index_kind: string; tenant: string | null }[];
  const bills = db().prepare("SELECT * FROM g_bills WHERE unit_id = ? ORDER BY status = 'pagado', due DESC LIMIT 100").all(u.id) as unknown as BillRow[];
  const listings = db().prepare("SELECT id, title, tipo, barrio FROM listings WHERE business_id = ? AND op = 'alquiler' ORDER BY updated_at DESC LIMIT 200").all(biz.id) as { id: number; title: string | null; tipo: string; barrio: string | null }[];
  const back = `/gestion/propiedades/${u.id}`;
  return (
    <>
      <div className="ap-head">
        <div><h1>{u.name}</h1><p>{unitTipoLabel(u.tipo)} · {modalidadLabel(u.modalidad)}{u.address ? ` · ${u.address}` : ''}{u.zona ? `, ${u.zona}` : ''}</p></div>
        <div className="row">
          {!contracts.some((c) => c.status === 'vigente') && <Link href={`/gestion/contratos/nuevo?unit=${u.id}`} className="btn btn-primary">Nuevo contrato</Link>}
          {u.listing_id && <Link href={`/panel/propiedades/${u.listing_id}`} className="btn btn-line">Ver el aviso</Link>}
        </div>
      </div>
      {sp.ok === 'guardado' && <div className="okmsg" role="status">Guardado.</div>}
      {sp.ok === 'vinculado' && <div className="okmsg" role="status">Listo, quedó vinculado.</div>}
      {sp.ok === 'desvinculado' && <div className="okmsg" role="status">Listo, lo desvinculamos.</div>}
      {sp.ok === 'elegi-persona' && <div className="err" role="alert">Elegí una persona o escribí el nombre de una nueva.</div>}
      {sp.ok === 'boleta' && <div className="okmsg" role="status">Listo, lo cargamos.</div>}
      <div className="two">
        <section className="card">
          <h2>Contratos</h2>
          {!contracts.length && <p className="small muted" style={{ margin: 0 }}>Está libre. Cuando la alquiles, cargá el contrato y te armamos las cuotas.</p>}
          <div className="gtodo">
            {contracts.map((c) => (
              <div key={c.id}>
                <div className="what"><div><b>{c.tenant ?? 'Sin inquilino'}</b><span>{fmtDate(c.start)} al {fmtDate(c.end)} · {money(c.rent, c.currency)} · {indexShort(c.index_kind)}</span></div></div>
                <div className="ginline"><span className={c.status === 'vigente' ? 'pill' : 'pill n'}>{c.status === 'vigente' ? 'Vigente' : c.status === 'finalizado' ? 'Terminado' : 'Rescindido'}</span><Link className="btn btn-line sm" href={`/gestion/contratos/${c.id}`}>Ver</Link></div>
              </div>
            ))}
          </div>
        </section>
        <LinksCard links={links} mode="unit" back={back} unit={u.id} people={peopleOf(biz.id)} />
      </div>
      {u.notes && <section className="card"><h2>Notas</h2><p className="small" style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{u.notes}</p></section>}
      <section className="card">
        <h2>Gastos e impuestos</h2>
        <BillsTable rows={bills} back={back} />
        <details className="gmore"><summary>Cargar un gasto o impuesto</summary><BillForm unit={u.id} back={back} /></details>
      </section>
      <details className="card gmore">
        <summary>Datos de la propiedad</summary>
        <UnitForm u={u} owners={peopleOf(biz.id, 'propietario')} listings={listings} />
        <form action={deleteUnit}><input type="hidden" name="id" value={u.id} /><button className="btn btn-line sm">Borrar la propiedad (con sus contratos e impuestos)</button></form>
      </details>
    </>
  );
}
