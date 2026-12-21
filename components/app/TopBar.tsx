import Link from 'next/link';
import { logout } from '@/lib/server/actions/auth';
import { ModeSwitch } from '@/components/ModeSwitch';
import type { Modo } from '@/lib/modos';

export function TopBar({ email, name, admin, modos, modo, children }: { email: string; name?: string | null; admin?: boolean; modos?: Modo[]; modo?: Modo; children?: React.ReactNode }) {
  const who = name?.trim() || email;
  return (
    <header className="ap-top">
      <div className="ap-top-in">
        <Link href="/" className="logo brand-logo" aria-label="inmoya, ver el sitio">inmo<b>ya</b></Link>
        {children}
        <span className="sp" />
        {modos && modo && <ModeSwitch modos={modos} current={modo} />}
        <span className="who-chip" title={`Entraste como ${email}`} aria-label={`Entraste como ${who}`}>👤<span className="who-name"> {who.length > 22 ? who.slice(0, 20) + '…' : who}</span></span>
        {admin && <Link href="/admin">Super admin</Link>}
        {!modos && <Link href="/" target="_blank">Ver el sitio ↗</Link>}
        <form action={logout}><button className="link">Salir</button></form>
      </div>
    </header>
  );
}
