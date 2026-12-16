'use client';
import Link from 'next/link';
import { useActionState } from 'react';
import { choosePassword, forgotPassword } from '@/lib/server/actions/negocio-admin';

export function ChoosePassForm({ token, email, first }: { token: string; email: string; first: boolean }) {
  const [s, a, p] = useActionState(choosePassword, undefined);
  return (
    <form action={a}>
      <h1>{first ? 'Activá tu cuenta' : 'Elegí tu contraseña nueva'}</h1>
      <p className="muted" style={{ margin: 0 }}>{first ? 'Elegí la contraseña con la que vas a entrar a inmoya.' : 'Va a reemplazar a la anterior.'} Tu usuario es <b>{email}</b>.</p>
      <input type="hidden" name="t" value={token} />
      <input type="email" name="email" value={email} autoComplete="username" readOnly hidden />
      <label className="fld"><span>Contraseña</span><input className="inp" name="password" type="password" autoComplete="new-password" minLength={8} required autoFocus /><small>Al menos 8 caracteres.</small></label>
      <label className="fld"><span>Repetila</span><input className="inp" name="password2" type="password" autoComplete="new-password" minLength={8} required /></label>
      {s?.error && <div className="err" role="alert">{s.error}</div>}
      <button className="btn btn-primary" disabled={p}>{p ? 'Guardando…' : first ? 'Activar y entrar' : 'Guardar y entrar'}</button>
    </form>
  );
}

export function ForgotPassForm() {
  const [s, a, p] = useActionState(forgotPassword, undefined);
  return (
    <form action={a}>
      <h1>¿Te olvidaste la contraseña?</h1>
      <p className="muted" style={{ margin: 0 }}>Poné el mail con el que entrás y te mandamos un link para elegir una nueva.</p>
      <label className="fld"><span>Email</span><input className="inp" name="email" type="email" autoComplete="email" required /></label>
      {s?.error && <div className="err" role="alert">{s.error}</div>}
      {s?.ok && <div className="okmsg" role="status">{s.ok}</div>}
      <button className="btn btn-primary" disabled={p}>{p ? 'Mandando…' : 'Mandarme el link'}</button>
      <p className="small muted" style={{ margin: 0 }}><Link href="/entrar">Volver a Ingresar</Link></p>
    </form>
  );
}
