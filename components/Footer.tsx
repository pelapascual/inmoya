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
          <Link href="/quienes-somos">Quiénes somos</Link>
          <Link href="/mudarse-a-mendoza">Mudarse a Mendoza</Link>
          <Link href="/ayuda">Ayuda</Link>
          <Link href="/terminos">Términos</Link>
          <Link href="/anunciantes">Términos para anunciantes</Link>
          <Link href="/privacidad">Privacidad</Link>
          <Link href="/cookies">Cookies</Link>
          <a href="https://www.argentina.gob.ar/produccion/defensadelconsumidor" target="_blank" rel="noopener noreferrer">Defensa del consumidor</a>
          <a href="mailto:hola@inmoya.com.ar?subject=Bot%C3%B3n%20de%20arrepentimiento">Botón de arrepentimiento</a>
          <a href="mailto:hola@inmoya.com.ar?subject=Bot%C3%B3n%20de%20baja">Botón de baja</a>
          <Link href="/opiniones">Opiniones de inmoya</Link>
          <Link href="/seguridad">Evitá estafas</Link>
          <a href="mailto:hola@inmoya.com.ar?subject=Denunciar%20un%20aviso">Denunciar un aviso</a>
          <Link href="/barrios">Guías de barrios</Link>
          <Link href="/negocios">Guía de negocios</Link>
          <Link href="/calculadoras/alquiler">Calculadora de alquiler</Link>
          <Link href="/franquicias">Franquicias</Link>
          <Link href="/app" data-track="ftr_app">Bajá la app</Link>
          <LangPicker />
          <PushButton className="ftr-app" label="Notificaciones" compact />
        </div>
      </div>
      <p className="ftr-legal">inmoya es un medio de publicidad y visualización. Cada aviso lo publica y gestiona su anunciante.</p>
      <div className="ftr-by">Sitio by <b>PelaPascual</b></div>
    </footer>
  );
}
