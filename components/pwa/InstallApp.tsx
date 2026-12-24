'use client';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { track } from '@/lib/track';

// Instalar la app en dos toques.
// - Android, Chrome y Edge: usamos el aviso nativo del navegador.
// - iPhone y iPad: Apple no tiene aviso, así que mostramos una guía con dibujos (Compartir → Agregar a inicio).
// - Otros navegadores sin aviso: guía corta del menú.

type BIP = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };
let deferred: BIP | null = null;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e as BIP;
    emit();
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    track('pwa_instalada');
    try { localStorage.setItem('iy_inst', '1'); } catch {}
    emit();
  });
}

const subscribe = (f: () => void) => (subs.add(f), () => subs.delete(f));
const usePrompt = () => useSyncExternalStore(subscribe, () => deferred, () => null);

export function isStandalone() {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
}

function platform(): 'ios' | 'android' | 'desktop' {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'ios';
  if (/Android/.test(ua)) return 'android';
  return 'desktop';
}

/** Cualquier botón del sitio puede abrir el instalador con esto. */
export function openInstall() {
  window.dispatchEvent(new CustomEvent('iy:install'));
}

const DAY = 86400000;
const TEXT = {
  cliente: {
    title: 'Tené inmoya en tu celu',
    body: 'Te avisa al toque cuando publican algo parecido a lo que buscás, cuando baja un precio o vuelve a estar disponible. No ocupa casi nada.',
  },
  gestion: {
    title: 'Instalá la app de inmoya',
    body: 'Tus alquileres en el celu: quién pagó, qué vence y los mensajes a cada inquilino. Y cuando quieras, pasás a Buscar o Publicar.',
  },
  negocio: {
    title: 'Instalá la app de inmoya',
    body: 'Tu panel en el celu: cargá propiedades con fotos desde la cámara y enterate de cada consulta. Y cuando quieras, pasás a Buscar.',
  },
};

export type AppKind = 'cliente' | 'negocio' | 'gestion';
// La app es una sola (con modos Buscar, Publicar y Gestión); el tipo solo cambia el texto del aviso y cómo se mide.
const ICON: Record<AppKind, string> = { cliente: '/icons/app-192.png', negocio: '/icons/app-192.png', gestion: '/icons/app-192.png' };
const NAME: Record<AppKind, string> = { cliente: 'inmoya', negocio: 'inmoya', gestion: 'inmoya' };

export function InstallApp({ kind }: { kind: AppKind }) {
  const prompt = usePrompt();
  const [banner, setBanner] = useState(false);
  const [guide, setGuide] = useState(false);
  const [plat, setPlat] = useState<'ios' | 'android' | 'desktop'>('desktop');
  const t = TEXT[kind];
  const key = 'iy_pwa_' + kind;

  // Registrar el service worker (una vez, sin trabar la carga).
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const go = () => navigator.serviceWorker.register('/sw.js').catch(() => {});
    if (document.readyState === 'complete') go();
    else window.addEventListener('load', go, { once: true });
  }, []);

  useEffect(() => {
    setPlat(platform());
    if (isStandalone()) {
      try {
        if (!sessionStorage.getItem('iy_appopen')) {
          sessionStorage.setItem('iy_appopen', '1');
          track('app_abierta', { app: kind });
        }
        // Una sola vez por dispositivo: en iPhone es la única forma de saber que la instalaron.
        if (!localStorage.getItem('iy_app1')) {
          localStorage.setItem('iy_app1', '1');
          track('app_primera', { name: platform() });
        }
      } catch {}
      return;
    }
    let last = 0;
    let views = 0;
    try {
      last = Number(localStorage.getItem(key + '_no') || 0);
      views = Number(sessionStorage.getItem('iy_views') || 0) + 1;
      sessionStorage.setItem('iy_views', String(views));
      if (localStorage.getItem('iy_inst')) return;
    } catch {}
    const snoozed = Date.now() - last < (kind !== 'cliente' ? 3 : 4) * DAY;
    if (snoozed) return;
    // Clientes: después de mirar un poco (2 páginas o 9 segundos). Negocios: enseguida.
    const delay = kind !== 'cliente' ? 1500 : views >= 2 ? 2000 : 9000;
    // En la portada no tapamos el buscador: el aviso espera a que la persona baje un poco.
    const show = () => {
      setBanner(true);
      track('pwa_aviso', { app: kind });
    };
    const scrolled = () => location.pathname !== '/' || window.scrollY > window.innerHeight * 0.6;
    const onScroll = () => {
      if (!scrolled()) return;
      window.removeEventListener('scroll', onScroll);
      show();
    };
    const id = setTimeout(() => {
      if (scrolled()) show();
      else window.addEventListener('scroll', onScroll, { passive: true });
    }, delay);
    return () => {
      clearTimeout(id);
      window.removeEventListener('scroll', onScroll);
    };
  }, [kind, key]);

  useEffect(() => {
    const f = () => start('boton');
    window.addEventListener('iy:install', f);
    // Los mails y WhatsApp de inmoya traen ?instalar=1: abre el instalador directo.
    if (!isStandalone() && new URLSearchParams(location.search).get('instalar') === '1') setTimeout(() => start('link'), 900);
    return () => window.removeEventListener('iy:install', f);
  });

  async function start(from: string) {
    track('pwa_instalar', { app: kind, from, plat });
    if (prompt) {
      await prompt.prompt();
      const r = await prompt.userChoice.catch(() => null);
      deferred = null;
      emit();
      setBanner(false);
      if (r?.outcome === 'dismissed') snooze();
      return;
    }
    setGuide(true);
  }

  function snooze() {
    try { localStorage.setItem(key + '_no', String(Date.now())); } catch {}
    setBanner(false);
  }

  return (
    <>
      {banner && !guide && (
        <div className={`pwa-bar pwa-${kind}`} role="dialog" aria-label={t.title}>
          <img src={ICON[kind]} alt="" width={48} height={48} />
          <div className="pwa-txt">
            <b>{t.title}</b>
            <span>{t.body}</span>
          </div>
          <div className="pwa-act">
            <button className="pwa-yes" onClick={() => start('aviso')}>Instalar</button>
            <button className="pwa-no" onClick={() => { snooze(); track('pwa_ahora_no', { app: kind }); }}>Ahora no</button>
          </div>
        </div>
      )}
      {guide && <Guide plat={plat} kind={kind} onClose={() => { setGuide(false); setBanner(false); }} />}
    </>
  );
}

function Guide({ plat, kind, onClose }: { plat: string; kind: AppKind; onClose: () => void }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  const name = NAME[kind];
  const steps =
    plat === 'ios'
      ? [
          { i: <ShareIcon />, t: <>Tocá <b>Compartir</b> abajo en la pantalla (o arriba en el iPad).</> },
          { i: <PlusIcon />, t: <>Bajá un poco y elegí <b>Agregar a inicio</b>.</> },
          { i: <OkIcon />, t: <>Tocá <b>Agregar</b>. Listo, {name} queda en tu pantalla.</> },
        ]
      : plat === 'android'
        ? [
            { i: <DotsIcon />, t: <>Tocá el menú <b>⋮</b> del navegador.</> },
            { i: <PlusIcon />, t: <>Elegí <b>Instalar app</b> o <b>Agregar a pantalla principal</b>.</> },
            { i: <OkIcon />, t: <>Confirmá. {name} queda con su ícono.</> },
          ]
        : [
            { i: <PlusIcon />, t: <>En la barra de direcciones tocá el ícono <b>Instalar</b> (una pantallita con flecha).</> },
            { i: <DotsIcon />, t: <>Si no aparece, abrí el menú <b>⋮</b> y buscá <b>Instalar {name}</b>.</> },
            { i: <OkIcon />, t: <>Se abre en su propia ventana, como un programa.</> },
          ];
  return (
    <div className="pwa-scrim" onClick={onClose}>
      <div className="pwa-guide" role="dialog" aria-modal="true" aria-label="Cómo instalar la app" onClick={(e) => e.stopPropagation()}>
        <button className="pwa-x" onClick={onClose} aria-label="Cerrar">×</button>
        <img src={ICON[kind]} alt="" width={64} height={64} />
        <h2>Instalá {name}</h2>
        <ol>
          {steps.map((s, n) => (
            <li key={n}><span className="pwa-ic">{s.i}</span><span>{s.t}</span></li>
          ))}
        </ol>
        {plat === 'ios' && <p className="pwa-note">Si no ves Compartir, abrí esta página en Safari.</p>}
        <button className="pwa-yes" onClick={onClose}>Entendido</button>
      </div>
      {plat === 'ios' && <div className="pwa-arrow" aria-hidden="true">↓</div>}
    </div>
  );
}

const sv = { width: 26, height: 26, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
const ShareIcon = () => <svg {...sv}><path d="M12 3v12M7 8l5-5 5 5" /><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" /></svg>;
const PlusIcon = () => <svg {...sv}><rect x="3" y="3" width="18" height="18" rx="4" /><path d="M12 8v8M8 12h8" /></svg>;
const OkIcon = () => <svg {...sv}><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>;
const DotsIcon = () => <svg {...sv}><circle cx="12" cy="5" r="1.3" /><circle cx="12" cy="12" r="1.3" /><circle cx="12" cy="19" r="1.3" /></svg>;

/** Botón fijo para poner en menús, pie o panel. Se esconde si ya está instalada. */
export function InstallButton({ className = 'btn btn-line', children }: { className?: string; children?: React.ReactNode }) {
  const [show, setShow] = useState(false);
  useEffect(() => setShow(!isStandalone()), []);
  if (!show) return null;
  return (
    <button type="button" className={className} onClick={openInstall} data-track="instalar_app">
      {children ?? 'Instalá la app'}
    </button>
  );
}

/** Tarjeta para el panel del negocio. */
export function AppCard() {
  const [show, setShow] = useState(false);
  useEffect(() => setShow(!isStandalone()), []);
  if (!show) return null;
  return (
    <section className="app-card" aria-label="App para el celu">
      <img src="/icons/neg-192.png" alt="" width={56} height={56} />
      <div>
        <b>Tu panel como app en el celu</b>
        <span className="small">Cargá fotos desde la cámara y recibí cada consulta al instante.</span>
      </div>
      <button type="button" className="btn sm" onClick={openInstall} data-track="instalar_app_panel">Instalar</button>
    </section>
  );
}
