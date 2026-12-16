'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { isStandalone, openInstall } from './InstallApp';

// Una sola app con tres modos. Todos la instalan igual; lo que cambia es qué modos ve cada cuenta:
// sin negocio, solo Buscar; inmobiliarias y negocios, también Publicar; quien administra alquileres, también Gestión.
export function AppsChooser() {
  const [inApp, setInApp] = useState(false);
  useEffect(() => setInApp(isStandalone()), []);
  return (
    <>
      <article className="apps-card apps-one">
        <img src="/icons/app-192.png" alt="" width={72} height={72} />
        <div className="apps-one-txt">
          <h2>inmoya</h2>
          <p>Una sola app para todo. Si buscás casa, es para eso. Si tenés inmobiliaria o negocio, desde la misma app pasás a publicar tus avisos o a administrar tus alquileres, cuando quieras.</p>
        </div>
        {inApp ? (
          <span className="apps-ok">Ya la estás usando ✓</span>
        ) : (
          <button type="button" className="btn btn-mint" onClick={openInstall} data-track="apps_instalar" data-label="unica">
            Instalar inmoya
          </button>
        )}
      </article>
      <h2 className="apps-h">Tres modos en la misma app</h2>
      <div className="apps-grid">
        <article className="apps-card apps-buscar">
          <span className="apps-kick">Modo Buscar · para todos</span>
          <h3>Buscar</h3>
          <p>Casas, departamentos, alquileres, temporarios y servicios de tu zona.</p>
          <ul>
            <li>Avisos de propiedades nuevas</li>
            <li>Tus favoritas y alertas siempre a mano</li>
            <li>No hace falta cuenta</li>
          </ul>
        </article>
        <article className="apps-card apps-neg">
          <span className="apps-kick">Modo Publicar · inmobiliarias y negocios</span>
          <h3>Publicar</h3>
          <p>Tu panel en el celu: cargá propiedades con fotos desde la cámara y enterate de cada consulta al instante.</p>
          <ul>
            <li>Cargá y editá tus avisos</li>
            <li>Consultas y estadísticas</li>
            <li>Aparece cuando entrás con tu cuenta de negocio</li>
          </ul>
          <Link href="/sumate" className="apps-sub">¿Todavía no tenés cuenta? Sumá tu negocio</Link>
        </article>
        <article className="apps-card apps-ges">
          <span className="apps-kick">Modo Gestión · administrar alquileres</span>
          <h3>Gestión</h3>
          <p>Inquilinos, contratos, cobros, aumentos e impuestos de todas las propiedades que administrás.</p>
          <ul>
            <li>Quién pagó y quién debe, mes a mes</li>
            <li>Aumentos por IPC, ICL o porcentaje fijo</li>
            <li>Mensajes al inquilino por WhatsApp en un toque</li>
          </ul>
          <Link href="/gestion/alta" className="apps-sub">Probalo gratis 30 días. No hace falta tener plan ni avisos</Link>
        </article>
      </div>
    </>
  );
}
