import Link from 'next/link';
import { InstallButton } from '@/components/pwa/InstallApp';
import { PushButton } from '@/components/pwa/PushButton';
import { PopularLinks } from '@/components/seo/PopularLinks';

export function Footer() {
  return (
    <footer className="ftr">
      <PopularLinks />
      <div className="wrap ftr-in">
        <div className="ftr-brand">
          <Link href="/" className="logo" style={{ fontSize: 22 }}>
            inmo<b>ya</b>
          </Link>
          <span className="ftr-slogan">Tu lugar, ya.</span>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20 }}>
          <Link href="/quienes-somos">Quiénes somos</Link>
          <Link href="/mudarse-a-mendoza">Mudarse a Mendoza</Link>
          <Link href="/ayuda">Ayuda</Link>
          <a href="#">Términos</a>
          <a href="#">Privacidad</a>
          <a href={"mailto:hola@inmoya.com.ar?subject=" + encodeURIComponent("Denunciar un aviso")}>Denunciar un aviso</a>
          <InstallButton className="ftr-app">Instalá la app</InstallButton>
          <PushButton className="ftr-app" label="Notificaciones" compact />
        </div>
      </div>
      <div className="ftr-by">Sitio by <b>PelaPascual</b></div>
    </footer>
  );
}
