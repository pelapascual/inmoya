'use client';
import Link from 'next/link';
import { useActionState } from 'react';
import { signupGestion } from '@/lib/server/actions/auth';
import { GPrice } from './Price';

export function AltaForm({ loggedEmail, trialDays, price, iva }: { loggedEmail: string | null; trialDays: number; price: { list: number; off: number; final: number }; iva: string }) {
  const [state, action, pending] = useActionState(signupGestion, undefined);
  return (
    <form action={action}>
      <img src="/icons/ges-192.png" alt="" width={56} height={56} style={{ borderRadius: 14 }} />
      <h1>Probá inmoya Gestión</h1>
      <p className="muted" style={{ margin: 0 }}>{trialDays} días gratis, sin tarjeta. Después, <GPrice p={price} iva={iva} />. No hace falta tener plan ni avisos en inmoya.</p>
      {loggedEmail ? (
        <p className="small" style={{ margin: 0 }}>Vas a usar tu cuenta <b>{loggedEmail}</b>.</p>
      ) : (
        <>
          <label className="fld"><span>Email</span><input className="inp" name="email" type="email" autoComplete="email" required /></label>
          <label className="fld"><span>Contraseña</span><input className="inp" name="password" type="password" autoComplete="new-password" minLength={8} required /><small>Al menos 8 caracteres.</small></label>
        </>
      )}
      <label className="fld"><span>Tu nombre o el de tu administración</span><input className="inp" name="name" required maxLength={80} placeholder="Administración Pérez" /></label>
      <label className="fld"><span>WhatsApp (opcional)</span><input className="inp" name="whatsapp" inputMode="tel" maxLength={20} placeholder="261 555 1234" /></label>
      {state?.error && <div className="err" role="alert">{state.error}</div>}
      <button className="btn btn-primary" disabled={pending}>{pending ? 'Creando…' : 'Empezar la prueba gratis'}</button>
      {!loggedEmail && <p className="small muted" style={{ margin: 0 }}>¿Ya tenés cuenta en inmoya? <Link href="/entrar?next=%2Fgestion%2Falta">Entrá</Link> y activalo desde ahí.</p>}
    </form>
  );
}
