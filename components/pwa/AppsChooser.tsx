'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { isStandalone, openInstall } from './InstallApp';

// Las dos apps de inmoya en un solo lugar: la de buscar (para todos) y la de Negocios (para inmobiliarias).
// La de buscar se instala acá mismo. La de Negocios se instala desde el panel, que tiene su propio ícono y nombre.
const NEG_INSTALL = '/entrar?next=' + encodeURIComponent('/panel?instalar=1');

export function AppsChooser() {
  const [inApp, setInApp] = useState(false);
  useEffect(() => setInApp(isStandalone()), []);
  return (
    <div className="apps-grid">
      <article className="apps-card apps-buscar">
        <img src="/icons/app-192.png" alt="" width={72} height={72} />
        <span className="apps-kick">Para buscar</span>
        <h2>inmoya</h2>
        <p>Casas, departamentos, alquileres y temporarios de tu zona. Te avisa cuando aparece algo que te sirve.</p>
        <ul>
          <li>Se abre al toque desde tu pantalla</li>
          <li>Avisos de propiedades nuevas</li>
          <li>Tus favoritas y alertas siempre a mano</li>
        </ul>
        {inApp ? (
          <span className="apps-ok">Ya la estás usando ✓</span>
        ) : (
          <button type="button" className="btn btn-mint" onClick={openInstall} data-track="apps_instalar" data-label="cliente">
            Instalar inmoya
          </button>
        )}
      </article>
      <article className="apps-card apps-neg">
        <img src="/icons/neg-192.png" alt="" width={72} height={72} />
        <span className="apps-kick">Para inmobiliarias y negocios</span>
        <h2>inmoya Negocios</h2>
        <p>Tu panel en el celu: cargá propiedades con fotos desde la cámara y enterate de cada consulta al instante.</p>
        <ul>
          <li>Cargá y editá tus avisos</li>
          <li>Consultas y estadísticas</li>
          <li>Necesitás una cuenta de negocio</li>
        </ul>
        <Link href={NEG_INSTALL} className="btn btn-line" data-track="apps_instalar" data-label="negocio">
          Instalar inmoya Negocios
        </Link>
        <Link href="/sumate" className="apps-sub">¿Todavía no tenés cuenta? Sumá tu negocio</Link>
      </article>
    </div>
  );
}
