'use client';
import { useActionState } from 'react';
import { saveBusiness } from '@/lib/server/actions/panel';
import { changePassword } from '@/lib/server/actions/auth';
import { ZONES } from '@/lib/data';

type B = { name: string; whatsapp: string | null; email: string | null; instagram: string | null; website: string | null; about: string | null; zones: string[]; cuit: string | null; matricula: string | null; verified: boolean; slug: string; kind: string; iva_cond?: number };

export function BizForm({ b }: { b: B }) {
  const [state, action, pending] = useActionState(saveBusiness, undefined);
  return (
    <form action={action} className="card">
      <h2>Datos del negocio</h2>
      <div className="f2">
        <label className="fld"><span>Nombre</span><input className="inp" name="name" defaultValue={b.name} maxLength={80} required /></label>
        <label className="fld"><span>WhatsApp</span><input className="inp" name="whatsapp" defaultValue={b.whatsapp ?? ''} inputMode="tel" placeholder="+54 9 261 ..." /></label>
        <label className="fld"><span>Email de contacto</span><input className="inp" name="email" type="email" defaultValue={b.email ?? ''} /></label>
        <label className="fld"><span>Instagram</span><input className="inp" name="instagram" defaultValue={b.instagram ? '@' + b.instagram : ''} placeholder="@tucuenta" /></label>
        <label className="fld"><span>Sitio web</span><input className="inp" name="website" defaultValue={b.website ?? ''} placeholder="https://" /></label>
      </div>
      <label className="fld"><span>Sobre ustedes</span><textarea className="inp" name="about" defaultValue={b.about ?? ''} maxLength={1500} rows={3} /></label>
      <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="lbl" style={{ marginBottom: 8 }}>Zonas donde trabajan</legend>
        <div className="chips">{ZONES.map((z) => <label key={z.id}><input type="checkbox" name="zones" value={z.id} defaultChecked={b.zones.includes(z.id)} /><span>{z.name}</span></label>)}</div>
      </fieldset>
      <h2 style={{ marginTop: 8 }}>Verificación {b.verified ? <span className="pill">Verificado</span> : <span className="pill n">Sin verificar</span>}</h2>
      <p className="small muted" style={{ margin: 0 }}>Con CUIT {b.kind === 'inmobiliaria' ? 'y matrícula de corredor ' : ''}el equipo de inmoya te da el sello de verificado y saca el límite de 5 publicadas.</p>
      <div className="f2">
        <label className="fld"><span>CUIT</span><input className="inp" name="cuit" defaultValue={b.cuit ?? ''} inputMode="numeric" placeholder="20-12345678-9" /></label>
        <label className="fld"><span>Condición frente al IVA (para tu factura)</span><select className="inp" name="iva_cond" defaultValue={String(b.iva_cond ?? 5)}>
          <option value="5">Consumidor final</option><option value="6">Monotributo</option><option value="1">Responsable inscripto</option><option value="4">Exento</option>
        </select></label>
        {b.kind === 'inmobiliaria' && <label className="fld"><span>Matrícula de corredor</span><input className="inp" name="matricula" defaultValue={b.matricula ?? ''} /></label>}
      </div>
      {state?.error && <div className="err">{state.error}</div>}
      {state?.ok && <div className="okmsg">{state.ok}</div>}
      <div className="row"><button className="btn btn-primary" disabled={pending}>{pending ? 'Guardando…' : 'Guardar'}</button><a href={`/inmobiliaria/${b.slug}`} target="_blank" className="small">Ver mi página pública ↗</a></div>
    </form>
  );
}

export function PasswordForm() {
  const [state, action, pending] = useActionState(changePassword, undefined);
  return (
    <form action={action} className="card">
      <h2>Contraseña</h2>
      <div className="f2">
        <label className="fld"><span>Actual</span><input className="inp" type="password" name="current" autoComplete="current-password" /></label>
        <label className="fld"><span>Nueva</span><input className="inp" type="password" name="next" autoComplete="new-password" minLength={8} required /></label>
      </div>
      {state?.error && <div className="err">{state.error}</div>}
      {state?.ok && <div className="okmsg">{state.ok}</div>}
      <div><button className="btn btn-line" disabled={pending}>Cambiar contraseña</button></div>
    </form>
  );
}
