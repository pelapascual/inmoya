import { saveBill, savePerson, saveUnit } from '@/lib/server/actions/gestion';
import { BILLS, EXPENSE_CATS, MODALIDADES, PAYERS, ROLES, UNIT_TIPOS, unitTipoLabel } from '@/lib/gestion';
import type { GPerson, GUnit } from '@/lib/server/gestion';

export function UnitForm({ u, owners, listings }: { u?: GUnit; owners: GPerson[]; listings: { id: number; title: string | null; tipo: string; barrio: string | null }[] }) {
  return (
    <form action={saveUnit} style={{ display: 'grid', gap: 14 }}>
      {u && <input type="hidden" name="id" value={u.id} />}
      <div className="f2">
        <label className="fld"><span>Nombre para reconocerla</span><input className="inp" name="name" defaultValue={u?.name} placeholder="Depto Sarmiento 3° B" required maxLength={120} /></label>
        <label className="fld"><span>Tipo</span><select className="inp" name="tipo" defaultValue={u?.tipo ?? 'Depto'}>{UNIT_TIPOS.map((t) => <option key={t} value={t}>{unitTipoLabel(t)}</option>)}</select></label>
        <label className="fld"><span>Modalidad</span><select className="inp" name="modalidad" defaultValue={u?.modalidad ?? 'mensual'}>{MODALIDADES.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</select></label>
        <label className="fld"><span>Dirección</span><input className="inp" name="address" defaultValue={u?.address ?? ''} placeholder="Sarmiento 450, 3° B" maxLength={200} /></label>
        <label className="fld"><span>Zona o barrio</span><input className="inp" name="zona" defaultValue={u?.zona ?? ''} placeholder="Ciudad, Godoy Cruz…" maxLength={80} /></label>
        <label className="fld"><span>Propietario</span>
          <select className="inp" name="owner_id" defaultValue={u?.owner_id ?? ''}><option value="">Sin cargar</option>{owners.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select>
          <small>¿No está? Cargalo en Inquilinos y dueños.</small>
        </label>
        {listings.length > 0 && (
          <label className="fld"><span>Aviso publicado en inmoya (opcional)</span>
            <select className="inp" name="listing_id" defaultValue={u?.listing_id ?? ''}><option value="">Ninguno</option>{listings.map((l) => <option key={l.id} value={l.id}>{l.title || `${l.tipo}${l.barrio ? ' en ' + l.barrio : ''}`}</option>)}</select>
          </label>
        )}
      </div>
      <label className="fld"><span>Notas</span><textarea className="inp" name="notes" defaultValue={u?.notes ?? ''} placeholder="Llaves, medidores, inventario, lo que te sirva recordar" maxLength={2000} /></label>
      <div className="row"><button className="btn btn-primary">{u ? 'Guardar cambios' : 'Guardar propiedad'}</button></div>
    </form>
  );
}

export function PersonForm({ p, role, back }: { p?: GPerson; role?: string; back?: string }) {
  return (
    <form action={savePerson} style={{ display: 'grid', gap: 14 }}>
      {p && <input type="hidden" name="id" value={p.id} />}
      {back && <input type="hidden" name="back" value={back} />}
      <div className="f2">
        <label className="fld"><span>Nombre y apellido</span><input className="inp" name="name" defaultValue={p?.name} required maxLength={120} /></label>
        <label className="fld"><span>Es</span><select className="inp" name="role" defaultValue={p?.role ?? role ?? 'inquilino'}>{ROLES.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}</select></label>
        <label className="fld"><span>WhatsApp</span><input className="inp" name="whatsapp" defaultValue={p?.whatsapp ?? ''} inputMode="tel" placeholder="261 555 1234" maxLength={30} /></label>
        <label className="fld"><span>Mail</span><input className="inp" name="email" type="email" defaultValue={p?.email ?? ''} maxLength={120} /></label>
        <label className="fld"><span>DNI</span><input className="inp" name="doc" defaultValue={p?.doc ?? ''} inputMode="numeric" maxLength={20} /></label>
        <label className="fld"><span>CUIT o CUIL</span><input className="inp" name="cuit" defaultValue={p?.cuit ?? ''} maxLength={20} /></label>
      </div>
      <label className="fld"><span>Domicilio</span><input className="inp" name="address" defaultValue={p?.address ?? ''} maxLength={200} /></label>
      <label className="fld"><span>Notas</span><textarea className="inp" name="notes" defaultValue={p?.notes ?? ''} placeholder="Trabajo, recibo de sueldo, mascotas, CBU del propietario…" maxLength={2000} /></label>
      <div className="row"><button className="btn btn-primary">{p ? 'Guardar cambios' : 'Guardar'}</button></div>
    </form>
  );
}

export function BillForm({ units, unit, back }: { units?: { id: number; name: string }[]; unit?: number; back: string }) {
  return (
    <form action={saveBill} style={{ display: 'grid', gap: 14 }}>
      <input type="hidden" name="back" value={back} />
      {unit ? <input type="hidden" name="unit_id" value={unit} /> : null}
      <div className="f2">
        {!unit && units && (
          <label className="fld"><span>Propiedad</span><select className="inp" name="unit_id" required>{units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></label>
        )}
        <label className="fld"><span>Qué es</span><KindSelect /></label>
        <label className="fld"><span>Monto</span><input className="inp" name="amount" inputMode="numeric" placeholder="18500" /></label>
        <label className="fld"><span>Vence</span><input className="inp" name="due" type="date" /></label>
        <label className="fld"><span>Lo paga</span><select className="inp" name="payer">{PAYERS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select></label>
        <label className="fld"><span>¿Cuánto le toca? (%)</span><input className="inp" name="share" type="number" min={1} max={100} defaultValue={100} /><small>100 = todo. Si ponés 70, el otro 30% le toca al propietario (o al inquilino, si lo paga el propietario).</small></label>
      </div>
      <div className="f2">
        <label className="fld"><span>Boleta o comprobante (opcional)</span><input className="inp" name="receipt" type="file" accept="image/*,application/pdf" /></label>
        <label className="fld"><span>Nota (opcional)</span><input className="inp" name="note" placeholder="Cuota 3/6, n° de cuenta…" maxLength={300} /></label>
      </div>
      <label className="row small"><input type="checkbox" name="paid" /> Ya está pagado</label>
      <div className="row"><button className="btn btn-primary">Guardar</button></div>
    </form>
  );
}

/** Tipo de gasto, agrupado por categoría (impuestos, servicios, gastos, reparaciones, otros). */
export function KindSelect({ name = 'kind', defaultValue }: { name?: string; defaultValue?: string }) {
  return (
    <select className="inp" name={name} defaultValue={defaultValue}>
      {EXPENSE_CATS.map((c) => (
        <optgroup key={c.id} label={c.label}>
          {BILLS.filter((b) => b.cat === c.id).map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}
        </optgroup>
      ))}
    </select>
  );
}
