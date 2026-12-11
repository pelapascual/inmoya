import Link from 'next/link';
import { logout } from '@/lib/server/actions/auth';

export function TopBar({ email, admin, children }: { email: string; admin?: boolean; children?: React.ReactNode }) {
  return (
    <header className="ap-top">
      <div className="ap-top-in">
        <Link href="/" className="logo brand-logo" aria-label="inmoya, ver el sitio">inmo<b>ya</b></Link>
        {children}
        <span className="sp" />
        {admin && <Link href="/admin">Super admin</Link>}
        <Link href="/" target="_blank">Ver el sitio ↗</Link>
        <span className="small" style={{ color: 'var(--soft)' }} title={email}>{email.length > 26 ? email.slice(0, 24) + '…' : email}</span>
        <form action={logout}><button className="link">Salir</button></form>
      </div>
    </header>
  );
}
