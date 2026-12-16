'use client';
import Link from 'next/link';
import { useActionState } from 'react';
import { login } from '@/lib/server/actions/auth';
import { GoogleButton } from './GoogleButton';

export function LoginForm({ google, next, googleError }: { google: boolean; next: string; googleError?: boolean }) {
  const [state, action, pending] = useActionState(login, undefined);
  return (
    <form action={action}>
      <h1>Hola de nuevo</h1>
      <p className="muted" style={{ margin: 0 }}>Entrá a tu panel de inmoya.</p>
      {google && <GoogleButton next={next} />}
      {google && <div className="or">o con tu email</div>}
      {googleError && <div className="err">No pudimos entrar con Google. Probá de nuevo o usá tu email.</div>}
      <label className="fld"><span>Email</span><input className="inp" name="email" type="email" autoComplete="email" required /></label>
      <label className="fld"><span>Contraseña</span><input className="inp" name="password" type="password" autoComplete="current-password" required /></label>
      <input type="hidden" name="next" value={next} />
      {state?.error && <div className="err" role="alert">{state.error}</div>}
      <button className="btn btn-primary" disabled={pending}>{pending ? 'Entrando…' : 'Entrar'}</button>
      <p className="small muted" style={{ margin: 0 }}>
        ¿No tenés cuenta? {next.startsWith('/gestion') ? <Link href="/gestion/alta">Probá inmoya Gestión</Link> : <Link href="/sumate">Sumá tu negocio</Link>}. <Link href="/olvide-clave">¿Te olvidaste la contraseña?</Link>
      </p>
    </form>
  );
}
