'use client';
import { useActionState, useState } from 'react';
import { adminCreateBusiness } from '@/lib/server/actions/negocio-admin';

type Opt = { value: string; label: string };

export function AdminBizForm({ kinds, plans, regions, zones }: { kinds: Opt[]; plans: Opt[]; regions: Opt[]; zones: Opt[] }) {
  const [s, a, p] = useActionState(adminCreateBusiness, undefined);
  const [kind, setKind] = useState(kinds[0]?.value ?? 'inmobiliaria');
  const [region, setRegion] = useState(regions.find((r) => r.value.endsWith('|gran-mendoza'))?.value ?? regions[0]?.value ?? '');
  const defPlan = (k: string) => (k === 'inmobiliaria' ? 'inicial' : k === 'particular' ? 'particular' : 'servicios');
  const [plan, setPlan] = useState(defPlan(kind));
  return (
    <form action={a} className="card" style={{ gap: 14 }}>
      <h2>Datos del negocio</h2>
      <div className="f2">
        <label className="fld"><span>Tipo de negocio</span>
          <select className="inp" name="kind" value={kind} onChange={(e) => { setKind(e.target.value); if (plans.some((x) => x.value === defPlan(e.target.value))) setPlan(defPlan(e.target.value)); }}>
            {kinds.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
          </select>
        </label>
        <label className="fld"><span>Nombre</span><input className="inp" name="name" maxLength={80} required placeholder="Ej.: Los Plátanos Propiedades" /></label>
        <label className="fld"><span>Email (con este entra)</span><input className="inp" name="email" type="email" required placeholder="contacto@inmobiliaria.com" autoComplete="off" />
          <small>Todavía no le llega nada. La invitación la mandás vos cuando quieras.</small>
        </label>
        <label className="fld"><span>WhatsApp <span className="muted" style={{ fontWeight: 400 }}>(opcional)</span></span><input className="inp" name="whatsapp" inputMode="tel" maxLength={20} placeholder="+54 9 261 ..." /></label>
        <label className="fld"><span>Dónde trabaja</span>
          <select className="inp" name="region" value={region} onChange={(e) => setRegion(e.target.value)}>
            {regions.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
          </select>
        </label>
        <label className="fld"><span>Plan</span>
          <select className="inp" name="plan" value={plan} onChange={(e) => setPlan(e.target.value)}>
            {plans.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}
          </select>
        </label>
      </div>
      {region.endsWith('|gran-mendoza') && (
        <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="lbl" style={{ marginBottom: 8 }}>Zonas <span className="muted" style={{ fontWeight: 400 }}>(opcional)</span></legend>
          <div className="chips">{zones.map((z) => <label key={z.value}><input type="checkbox" name="zones" value={z.value} /><span>{z.label}</span></label>)}</div>
        </fieldset>
      )}
      <label className="row small" style={{ gap: 8 }}><input type="checkbox" name="verified" value="1" defaultChecked /> Verificado (lo que le cargues sale publicado al toque, sin revisión)</label>
      <label className="fld"><span>inmoya Gestión</span>
        <select className="inp" name="gestion" defaultValue={kind === 'gestion' ? 'prueba' : ''} key={kind}>
          {kind !== 'gestion' && <option value="">No darle Gestión</option>}
          <option value="prueba">Prueba gratis</option>
          <option value="regalo">De regalo, sin vencimiento (el plazo o un % lo cambiás en Bonificaciones)</option>
        </select>
      </label>
      <fieldset style={{ border: 0, padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
        <legend className="lbl" style={{ marginBottom: 6 }}>Después de crearlo</legend>
        <label className="row small" style={{ gap: 8 }}><input type="radio" name="then" value="cargar" defaultChecked /> Entrar como el negocio y cargarle la primera propiedad</label>
        <label className="row small" style={{ gap: 8 }}><input type="radio" name="then" value="nada" /> Solo crearlo (lo cargo o lo invito después)</label>
        <label className="row small" style={{ gap: 8 }}><input type="radio" name="then" value="invitar" /> Mandarle ya la invitación para que elija su contraseña</label>
      </fieldset>
      {s?.error && <div className="err" role="alert">{s.error}</div>}
      <div><button className="btn btn-primary" disabled={p}>{p ? 'Creando…' : 'Crear negocio'}</button></div>
    </form>
  );
}
