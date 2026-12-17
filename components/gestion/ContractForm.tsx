import { saveContract } from '@/lib/server/actions/gestion';
import { CURRENCIES, EVERY, INDICES, everyLabel } from '@/lib/gestion';
import type { GContract, GPerson, GUnit } from '@/lib/server/gestion';

export type FromListing = { id: number; name: string; unit: number | null; rent: number; currency: string; leads: { id: number; name: string; contact: string }[] };

export function ContractForm({ c, units, people, unit, from, before }: { c?: GContract; units: GUnit[]; people: GPerson[]; unit?: number; from?: FromListing; before?: boolean }) {
  const tenants = people.filter((p) => p.role === 'inquilino');
  const guarantors = people.filter((p) => p.role === 'garante');
  const gsel: number[] = c ? JSON.parse(c.guarantors || '[]') : [];
  return (
    <form action={saveContract} style={{ display: 'grid', gap: 16 }}>
      {c && <input type="hidden" name="id" value={c.id} />}
      <input type="hidden" name="back" value={c ? `/gestion/contratos/${c.id}` : from ? `/gestion/contratos/nuevo?listing=${from.id}` : `/gestion/contratos/nuevo?${unit ? `unit=${unit}&` : ''}${before ? 'antes=1' : ''}`} />
      <section className="card">
        <h2>Propiedad e inquilino</h2>
        <div className="f2">
          <label className="fld"><span>Propiedad</span>
            <select className="inp" name="unit_id" defaultValue={c?.unit_id ?? (from ? (from.unit ?? `listing:${from.id}`) : unit) ?? ''} required>
              <option value="" disabled>Elegí una</option>
              {from && !from.unit && <option value={`listing:${from.id}`}>{from.name} (del aviso)</option>}
              {units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          </label>
          <label className="fld"><span>Inquilino</span>
            <select className="inp" name="tenant_id" defaultValue={c?.tenant_id ?? (from?.leads[0] ? `lead:${from.leads[0].id}` : '')}>
              <option value="">{tenants.length ? 'Nuevo (cargalo abajo)' : 'Cargalo abajo'}</option>
              {from?.leads.map((l) => <option key={'l' + l.id} value={`lead:${l.id}`}>{l.name} · consultó por el aviso ({l.contact})</option>)}
              {tenants.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </label>
        </div>
        {!c && (
          <div className="f2">
            <label className="fld"><span>Nombre del inquilino nuevo</span><input className="inp" name="tenant_name" maxLength={120} placeholder="Si ya está en la lista, dejalo vacío" /></label>
            <label className="fld"><span>WhatsApp</span><input className="inp" name="tenant_wa" inputMode="tel" maxLength={30} /></label>
            <label className="fld"><span>DNI</span><input className="inp" name="tenant_doc" inputMode="numeric" maxLength={20} /></label>
            <label className="fld"><span>Mail</span><input className="inp" name="tenant_email" type="email" maxLength={120} /></label>
          </div>
        )}
        {guarantors.length > 0 && (
          <div className="fld"><span>Garantes</span>
            <div className="chips">{guarantors.map((g) => <label key={g.id}><input type="checkbox" name="guarantors" value={g.id} defaultChecked={gsel.includes(g.id)} /><span>{g.name}</span></label>)}</div>
          </div>
        )}
      </section>
      <section className="card">
        <h2>Plazo y alquiler</h2>
        <div className="f2">
          <label className="fld"><span>Empieza</span><input className="inp" type="date" name="start" defaultValue={c?.start} required /></label>
          {c ? (
            <label className="fld"><span>Termina</span><input className="inp" type="date" name="end" defaultValue={c.end} required /></label>
          ) : (
            <label className="fld"><span>Duración</span>
              <select className="inp" name="months" defaultValue="24">{[1, 2, 3, 6, 12, 18, 24, 36, 48, 60].map((m) => <option key={m} value={m}>{m === 1 ? '1 mes' : `${m} meses`}{m === 24 ? ' (lo más común)' : ''}</option>)}</select>
              <small>O poné la fecha exacta abajo.</small>
            </label>
          )}
          {!c && <label className="fld"><span>Termina (opcional)</span><input className="inp" type="date" name="end" /></label>}
          <label className="fld"><span>{before || c?.since ? 'Alquiler mensual (el de hoy)' : 'Alquiler mensual'}</span><input className="inp" name="rent" inputMode="numeric" defaultValue={c?.rent ?? (from?.rent || undefined)} placeholder="450000" required /></label>
          <label className="fld"><span>Moneda</span><select className="inp" name="currency" defaultValue={c?.currency ?? (from?.currency === 'USD' ? 'USD' : 'ARS')}>{CURRENCIES.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</select></label>
          <label className="fld"><span>Se paga hasta el día</span><input className="inp" type="number" min={1} max={28} name="pay_day" defaultValue={c?.pay_day ?? 10} /></label>
          <label className="fld"><span>Depósito</span><input className="inp" name="deposit" inputMode="numeric" defaultValue={c?.deposit || ''} placeholder="Un mes de alquiler" /></label>
          <label className="fld"><span>Comisión de administración (%)</span><input className="inp" name="commission" inputMode="decimal" defaultValue={c?.commission || ''} placeholder="Ej: 5" /></label>
        </div>
      </section>
      <details className="card gantes" open={before || !!c?.since || !!c?.last_adjust}>
        <summary><h2 style={{ display: 'inline' }}>¿Ya la venías administrando?</h2></summary>
        <p className="small muted" style={{ margin: 0 }}>Para pasar a inmoya una administración de antes: poné desde cuándo la llevás y las cuotas se arman desde ese mes, con su historial.</p>
        <div className="f2">
          <label className="fld"><span>La administramos desde</span><input className="inp" type="date" name="since" defaultValue={c?.since ?? ''} /><small>Vacío = desde hoy.</small></label>
          <label className="fld"><span>Último aumento (fecha)</span><input className="inp" type="date" name="last_adjust" defaultValue={c?.last_adjust ?? ''} /><small>Para saber cuándo toca el próximo.</small></label>
          {!c && <label className="fld"><span>Alquiler antes del último aumento</span><input className="inp" name="rent_start" inputMode="numeric" placeholder="Ej: 380000" /><small>Opcional: los meses de antes del aumento van con este monto.</small></label>}
        </div>
        {!c && <label className="row small" style={{ gap: 8 }}><input type="checkbox" name="past_paid" defaultChecked /> Los meses anteriores a este ya están cobrados (quedan como cobrados; si alguno se debe, lo desmarcás)</label>}
        {!c && <p className="small muted" style={{ margin: 0 }}>Si hubo más aumentos en el medio, cargalos después en el contrato, en «Aumento», con su fecha.</p>}
      </details>
      <section className="card">
        <h2>Ajustes</h2>
        <p className="small muted" style={{ margin: 0 }}>Desde fines de 2023 el índice y cada cuánto se ajusta lo pactan las partes. Te avisamos cuando toca y te ayudamos con la cuenta.</p>
        <div className="f2">
          <label className="fld"><span>Índice</span><select className="inp" name="index_kind" defaultValue={c?.index_kind ?? 'ipc'}>{INDICES.map((i) => <option key={i.id} value={i.id}>{i.label}</option>)}</select></label>
          <label className="fld"><span>Cada cuánto</span><select className="inp" name="index_every" defaultValue={c?.index_every ?? 3}>{EVERY.map((n) => <option key={n} value={n}>{everyLabel(n)}</option>)}</select></label>
          <label className="fld"><span>Porcentaje (solo si es fijo)</span><input className="inp" name="index_pct" inputMode="decimal" defaultValue={c?.index_pct || ''} placeholder="Ej: 10" /></label>
        </div>
      </section>
      <section className="card">
        <h2>Contrato firmado y notas</h2>
        <label className="fld"><span>PDF o fotos del contrato{c?.file ? ' (reemplaza el que ya está)' : ''}</span><input className="inp" type="file" name="file" accept="application/pdf,image/*" /></label>
        <label className="fld"><span>Notas</span><textarea className="inp" name="notes" defaultValue={c?.notes ?? ''} placeholder="Cláusulas especiales, quién paga qué, inventario…" maxLength={4000} /></label>
        <div className="row"><button className="btn btn-primary">{c ? 'Guardar cambios' : 'Guardar contrato'}</button></div>
      </section>
    </form>
  );
}
