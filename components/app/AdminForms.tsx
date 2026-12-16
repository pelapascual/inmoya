'use client';
import { useActionState } from 'react';
import { addRegion, savePlans } from '@/lib/server/actions/admin';
import { planRefresh, type Plan } from '@/lib/plans';

export function AddRegionForm({ parents }: { parents: { id: number; label: string }[] }) {
  const [s, a, p] = useActionState(addRegion, undefined);
  return (
    <form action={a} className="card">
      <h2>Agregar país, provincia o zona</h2>
      <div className="f2">
        <label className="fld"><span>Dentro de</span>
          <select className="inp" name="parent" defaultValue=""><option value="">— Es un país nuevo —</option>{parents.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select>
        </label>
        <label className="fld"><span>Nombre</span><input className="inp" name="name" placeholder="Ej.: Neuquén, Gran Rosario, Paraguay" /></label>
        <label className="fld"><span>Código o moneda (si es país)</span><input className="inp" name="code" placeholder="py · PYG" /></label>
      </div>
      {s?.error && <div className="err">{s.error}</div>}
      {s?.ok && <div className="okmsg">{s.ok}</div>}
      <div><button className="btn btn-primary" disabled={p}>Agregar</button></div>
    </form>
  );
}

export function PlansForm({ plans, promo, cap }: { plans: Plan[]; promo: string; cap: number }) {
  const [s, a, p] = useActionState(savePlans, undefined);
  return (
    <form action={a} className="card">
      <div className="tbl-wrap"><table className="tbl">
        <thead><tr><th>Plan</th><th>Precio / mes (ARS)</th><th>Propiedades (vacío = ilimitadas)</th><th>Destacados / mes</th><th>Refresh / mes</th></tr></thead>
        <tbody>
          {plans.map((x) => (
            <tr key={x.id}>
              <td><b>{x.name}</b><div className="tiny muted">{x.blurb}</div></td>
              <td><input className="inp" name={`${x.id}_price`} defaultValue={x.price} inputMode="numeric" style={{ maxWidth: 140 }} /></td>
              <td><input className="inp" name={`${x.id}_limit`} defaultValue={x.limit ?? ''} inputMode="numeric" style={{ maxWidth: 120 }} /></td>
              <td><input className="inp" name={`${x.id}_featured`} defaultValue={x.featured} inputMode="numeric" style={{ maxWidth: 100 }} /></td>
              <td><input className="inp" name={`${x.id}_refresh`} defaultValue={planRefresh(x)} inputMode="numeric" style={{ maxWidth: 100 }} /></td>
            </tr>
          ))}
        </tbody>
      </table></div>
      <div className="f2">
        <label className="fld"><span>Máximo de publicadas sin verificar</span><input className="inp" name="unverified_cap" defaultValue={cap} inputMode="numeric" /></label>
        <label className="fld" style={{ gridColumn: 'span 2' }}><span>Promoción que ven los negocios en su panel</span><input className="inp" name="promo" defaultValue={promo} maxLength={300} /></label>
      </div>
      {s?.ok && <div className="okmsg">{s.ok}</div>}
      <div><button className="btn btn-primary" disabled={p}>Guardar cambios</button></div>
    </form>
  );
}
