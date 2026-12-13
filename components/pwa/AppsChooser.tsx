'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { isStandalone, openInstall } from './InstallApp';

// Las apps de inmoya en un solo lugar: la de buscar (para todos), la de Negocios (para inmobiliarias) y la de Gestión
// (para administrar alquileres). La de buscar se instala acá mismo; las otras dos desde su panel, que tiene su propio ícono y nombre.
const NEG_INSTALL = '/entrar?next=' + encodeURIComponent('/panel?instalar=1');
const GES_INSTALL = '/entrar?next=' + encodeURIComponent('/gestion?instalar=1');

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
      <article className="apps-card apps-ges">
        <img src="/icons/ges-192.png" alt="" width={72} height={72} />
        <span className="apps-kick">Para administrar alquileres</span>
        <h2>inmoya Gestión</h2>
        <p>Inquilinos, contratos, cobros, aumentos e impuestos de todas las propiedades que administrás, en un solo lugar.</p>
        <ul>
          <li>Quién pagó y quién debe, mes a mes</li>
          <li>Aumentos por IPC, ICL o porcentaje fijo</li>
          <li>Mensajes al inquilino por WhatsApp en un toque</li>
        </ul>
        <Link href={GES_INSTALL} className="btn btn-line" data-track="apps_instalar" data-label="gestion">
          Instalar inmoya Gestión
        </Link>
        <Link href="/gestion/alta" className="apps-sub">Probalo gratis 30 días. No hace falta tener plan ni avisos</Link>
      </article>
    </div>
  );
}
