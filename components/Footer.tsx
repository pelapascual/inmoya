import Link from 'next/link';
import { InstallButton } from '@/components/pwa/InstallApp';
import { PushButton } from '@/components/pwa/PushButton';

export function Footer() {
  return (
    <footer className="ftr">
      <div className="wrap ftr-in">
        <Link href="/" className="logo" style={{ fontSize: 22 }}>
          inmo<b>ya</b>
        </Link>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20 }}>
          <a href="#">Quiénes somos</a>
          <a href="#">Ayuda</a>
          <a href="#">Términos</a>
          <a href="#">Privacidad</a>
          <a href="#">Denunciar un aviso</a>
          <InstallButton className="ftr-app">Instalá la app</InstallButton>
          <PushButton className="ftr-app" label="Notificaciones" compact />
        </div>
      </div>
      <div className="ftr-by">Sitio by <b>PelaPascual</b></div>
    </footer>
  );
}
