import Link from 'next/link';
import { LangPicker } from './LangRuntime';
import { PushButton } from '@/components/pwa/PushButton';
import { PopularLinks } from '@/components/seo/PopularLinks';
import { IconInstagram } from '@/components/Icons';
import { getHomeContent } from '@/lib/server/home-content';

export function Footer() {
  const ig = getHomeContent().social.instagram;
  return (
    <footer className="ftr">
      <PopularLinks />
      <div className="wrap ftr-in">
        <div className="ftr-brand">
          <Link href="/" className="logo" style={{ fontSize: 22 }}>
            inmo<b>ya</b>
          </Link>
          <span className="ftr-slogan">Tu lugar, ya.</span>
          {ig && <a className="ftr-ig" href={`https://www.instagram.com/${ig}/`} target="_blank" rel="noopener noreferrer" data-track="ftr_instagram"><IconInstagram size={18} /> @{ig}</a>}
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20 }}>
          <a href="#">Quiénes somos</a>
          <a href="#">Ayuda</a>
          <a href="#">Términos</a>
          <a href="#">Privacidad</a>
          <a href="#">Denunciar un aviso</a>
          <Link href="/barrios">Guías de barrios</Link>
          <Link href="/calculadora-alquiler">Calculadora de alquiler</Link>
          <Link href="/franquicias">Franquicias</Link>
          <Link href="/app" data-track="ftr_app">Bajá la app</Link>
          <LangPicker />
          <PushButton className="ftr-app" label="Notificaciones" compact />
        </div>
      </div>
      <div className="ftr-by">Sitio by <b>PelaPascual</b></div>
    </footer>
  );
}
