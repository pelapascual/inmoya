'use client';
import Link from 'next/link';
import { useActionState, useState } from 'react';
import { signup } from '@/lib/server/actions/auth';
import { KINDS } from '@/lib/plans';
import { ZONES } from '@/lib/data';
import { GoogleButton } from './GoogleButton';

export type RegionOpt = { value: string; label: string; live: boolean };

export function SignupForm({ regions, loggedEmail, google, initialKind, op, importar }: { regions: RegionOpt[]; loggedEmail: string | null; google: boolean; initialKind?: string; op?: 'venta' | 'alquiler' | 'temporario' | null; importar?: boolean }) {
  const [state, action, pending] = useActionState(signup, undefined);
  // Si ya sabemos qué es (p. ej. dueño directo desde la portada), arrancamos en "Contanos dónde".
  const [step, setStep] = useState(initialKind ? 1 : 0);
  const [kind, setKind] = useState(initialKind ?? 'inmobiliaria');
  const [name, setName] = useState('');
  const [region, setRegion] = useState(regions.find((r) => r.live)?.value ?? regions[0]?.value ?? '');
  const steps = loggedEmail ? 2 : 3;
  const isGM = region.endsWith('|gran-mendoza');
  const initials = name.trim().split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || 'TU';

  return (
    <form action={action} onKeyDown={(e) => e.key === 'Enter' && step < steps - 1 && (e.target as HTMLElement).tagName === 'INPUT' && (e.preventDefault(), name.trim().length > 1 && setStep(step + 1))}>
      {op && <input type="hidden" name="op" value={op} />}
      {importar && <input type="hidden" name="ir" value="importar" />}
      <div className="steps" aria-label={`Paso ${step + 1} de ${steps}`}>
        {Array.from({ length: steps }, (_, i) => <span key={i} className={i <= step ? 'on' : ''} />)}
      </div>

      <div hidden={step !== 0} style={{ display: step === 0 ? 'flex' : 'none', flexDirection: 'column', gap: 14 }}>
        <h1>¿Qué hacés?</h1>
        <div className="types" role="radiogroup" aria-label="Tipo de negocio">
          {KINDS.map((k) => (
            <label key={k.id}>
              <input type="radio" name="kind" value={k.id} checked={kind === k.id} onChange={() => setKind(k.id)} />
              <b>{k.label}</b>
              <span className="small muted">{k.hint}</span>
            </label>
          ))}
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setStep(1)}>Seguir</button>
        {!loggedEmail && <p className="small muted" style={{ margin: 0 }}>¿Ya tenés cuenta? <Link href="/entrar">Entrá</Link></p>}
        <p className="small muted" style={{ margin: 0 }}>¿Solo administrás alquileres? <Link href="/gestion/alta">Probá inmoya Gestión</Link></p>
      </div>

      <div style={{ display: step === 1 ? 'flex' : 'none', flexDirection: 'column', gap: 14 }}>
        <h1>Contanos dónde</h1>
        <label className="fld"><span>{kind === 'particular' ? 'Tu nombre' : 'Nombre del negocio'}</span>
          <input className="inp" name="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder={kind === 'particular' ? 'Ej.: Laura Gómez' : 'Ej.: Los Plátanos Propiedades'} autoFocus={step === 1} />
        </label>
        <label className="fld"><span>{kind === 'particular' ? '¿Dónde está tu propiedad?' : '¿Dónde trabajás?'}</span>
          <select className="inp" name="region" value={region} onChange={(e) => setRegion(e.target.value)}>
            {regions.map((r) => <option key={r.value} value={r.value}>{r.label}{r.live ? '' : ' · muy pronto'}</option>)}
          </select>
        </label>
        {isGM && (
          <fieldset style={{ border: 0, padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <legend className="lbl" style={{ marginBottom: 8 }}>{kind === 'particular' ? 'Zona de tu propiedad' : 'Zonas donde trabajás'} <span className="muted" style={{ fontWeight: 400 }}>(opcional)</span></legend>
            <div className="chips">
              {ZONES.map((z) => (
                <label key={z.id}><input type="checkbox" name="zones" value={z.id} /><span>{z.name}</span></label>
              ))}
            </div>
          </fieldset>
        )}
        <label className="fld"><span>{kind === 'particular' ? 'Tu WhatsApp' : 'WhatsApp del negocio'} <span className="muted" style={{ fontWeight: 400 }}>(opcional)</span></span>
          <input className="inp" name="whatsapp" inputMode="tel" placeholder="+54 9 261 ..." maxLength={20} />
          <small>Ahí te llegan las consultas de los interesados.</small>
        </label>
        <div className="card" style={{ background: 'var(--bg)', flexDirection: 'row', alignItems: 'center', padding: 14 }}>
          <div className="av" style={{ width: 52, height: 52, fontSize: 18 }}>{initials}</div>
          <div><b>{name || (kind === 'particular' ? 'Tu nombre' : 'Tu negocio')}</b><br /><span className="small muted">{KINDS.find((k) => k.id === kind)?.label} · {regions.find((r) => r.value === region)?.label.split(' (')[0]}</span></div>
        </div>
        <div className="row sb">
          <button type="button" className="btn btn-line" onClick={() => setStep(0)}>Atrás</button>
          {loggedEmail ? (
            <button className="btn btn-primary" disabled={pending || name.trim().length < 2}>{pending ? 'Creando…' : 'Crear mi negocio'}</button>
          ) : (
            <button type="button" className="btn btn-primary" disabled={name.trim().length < 2} onClick={() => setStep(2)}>Seguir</button>
          )}
        </div>
      </div>

      {!loggedEmail && (
        <div style={{ display: step === 2 ? 'flex' : 'none', flexDirection: 'column', gap: 14 }}>
          <h1>Tu cuenta</h1>
          {google && (
            <>
              <p className="small muted" style={{ margin: 0 }}>Con Google entrás sin contraseña. Después de elegir tu cuenta volvés acá.</p>
              <GoogleButton next={op ? `/sumate?tipo=${kind}&op=${op}` : '/sumate'} />
              <div className="or">o con tu email</div>
            </>
          )}
          <label className="fld"><span>Email</span><input className="inp" name="email" type="email" autoComplete="email" /></label>
          <label className="fld"><span>Contraseña</span><input className="inp" name="password" type="password" autoComplete="new-password" minLength={8} /><small>Mínimo 8 caracteres.</small></label>
          <div className="row sb">
            <button type="button" className="btn btn-line" onClick={() => setStep(1)}>Atrás</button>
            <button className="btn btn-primary" disabled={pending}>{pending ? 'Creando…' : 'Crear mi cuenta'}</button>
          </div>
          <p className="tiny muted" style={{ margin: 0 }}>Al crear la cuenta aceptás los términos y la política de privacidad de inmoya.</p>
        </div>
      )}
      {state?.error && <div className="err" role="alert">{state.error}</div>}
    </form>
  );
}
