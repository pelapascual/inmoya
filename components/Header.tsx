'use client';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { regionBySlug } from '@/lib/geo';
import { Suspense, useEffect, useState } from 'react';
import { IconClose, IconMenu, IconPhone } from './Icons';
import { HeaderBell } from './pwa/HeaderBell';
import { isStandalone } from './pwa/InstallApp';
import { ModeSwitch } from './ModeSwitch';
import type { Modo } from '@/lib/modos';

// Menú aprobado por Pela: lo principal es buscar dónde vivir; después temporarios.
const LINKS = [
  { href: '/busca-tu-casa', label: 'Buscá tu casa' },
  { href: '/buscar', label: 'Comprar' },
  { href: '/buscar?op=alquiler', label: 'Alquilar' },
  { href: '/buscar?op=temporario', label: 'Temporarios' },
  { href: '/avisame', label: 'Avisame' },
  { href: '/servicios', label: 'Servicios' },
  { href: '/para-inmobiliarias', label: 'Para inmobiliarias' },
];

function NavLinks({ onClick }: { onClick?: () => void }) {
  const path = usePathname();
  const sp = useSearchParams();
  const op = sp.get('op') ?? 'venta';
  const current = (href: string) => {
    if (href === '/') return path === '/';
    if (href.startsWith('/buscar')) return path === '/buscar' && (href.split('op=')[1] ?? 'venta') === op;
    return path === href;
  };
  return (
    <>
      {LINKS.map((l) => (
        <Link key={l.href} href={l.href} aria-current={current(l.href) ? 'page' : undefined} onClick={onClick} data-track="nav" data-label={l.label}>
          {l.label}
        </Link>
      ))}
    </>
  );
}

export function Header() {
  const [scrolled, setScrolled] = useState(false);
  // En /ar/cordoba/gran-cordoba (y otras regiones) el botón dice esa región.
  const hpath = usePathname();
  const seg = hpath.split('/');
  const regName = seg.length >= 4 ? regionBySlug(seg[3])?.region.name : undefined;
  const [open, setOpen] = useState(false);
  // El menú del celu arranca justo debajo del encabezado (con la franja de anuncios es más alto que 64px).
  const [navTop, setNavTop] = useState<number>();
  useEffect(() => {
    if (!open) return;
    const fit = () => setNavTop(Math.round(document.querySelector('.hdr')?.getBoundingClientRect().bottom ?? 64));
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [open]);
  // Dentro de la app instalada no tiene sentido ofrecer bajarla.
  const [inApp, setInApp] = useState(false);
  useEffect(() => setInApp(isStandalone()), []);
  // Si la cuenta tiene negocio, en lugar de "Ingresar" va el selector de modo (Buscar / Publicar / Gestión).
  const [modos, setModos] = useState<Modo[]>([]);
  const [quien, setQuien] = useState<string | null>(null);
  useEffect(() => {
    fetch('/api/yo').then((r) => (r.ok ? r.json() : null)).then((d) => { setModos(Array.isArray(d?.modos) ? d.modos : []); setQuien(typeof d?.quien === 'string' ? d.quien : null); }).catch(() => {});
  }, []);
  const conModos = modos.length > 1;
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  return (
    <>
      <header className={'hdr' + (scrolled ? ' scrolled' : '') + (conModos ? ' con-modos' : '')}>
        <div className="wrap hdr-in">
          <Link href="/" className="logo" aria-label="inmoya, inicio">
            inmo<b>ya</b>
          </Link>
          <Link href="/regiones" className="hdr-region" data-track="hdr_region">
            <span className="dotlive" aria-hidden="true" /> {regName ?? 'Gran Mendoza'}
          </Link>
          <nav className="nav" aria-label="Principal">
            <Suspense>
              <NavLinks />
            </Suspense>
          </nav>
          <div className="hdr-cta">
            {!inApp && (
              <Link href="/app" className="hdr-app-pill" aria-label="Bajá la app" title="Bajá la app: te avisa de casas nuevas y bajas de precio" data-track="hdr_app">
                <IconPhone size={16} /><span>Bajá la app</span>
              </Link>
            )}
            <HeaderBell />
            {conModos ? <ModeSwitch modos={modos} current="buscar" /> : !quien && <Link href="/entrar" className="ghost" data-track="ingresar">Ingresar</Link>}
            {quien && <span className="who-chip" title={`Entraste como ${quien}`} aria-label={`Entraste como ${quien}`}>👤<span className="who-name"> {quien.length > 18 ? quien.slice(0, 16) + '…' : quien}</span></span>}
            {!conModos && (
              <Link href="/publica-tu-casa" className="btn btn-mint" style={{ minHeight: 40, fontSize: 14 }} data-track="publica_casa">
                Publicá tu casa
              </Link>
            )}
            <button className="burger" aria-label={open ? 'Cerrar menú' : 'Abrir menú'} aria-expanded={open} onClick={() => setOpen(!open)}>
              {open ? <IconClose size={22} /> : <IconMenu size={22} />}
            </button>
          </div>
        </div>
      </header>
      {open && (
        <nav className="mnav" aria-label="Menú" style={navTop ? { top: navTop } : undefined}>
          {!inApp && (
            <Link href="/app" className="mnav-app" onClick={() => setOpen(false)} data-track="mnav_app">
              <img src="/icons/app-192.png" alt="" width={40} height={40} />
              <span>Bajá la app<small>Para buscar casa o para tu negocio</small></span>
            </Link>
          )}
          <Suspense>
            <NavLinks onClick={() => setOpen(false)} />
          </Suspense>
          <Link href="/publica-tu-casa" className="btn btn-mint" style={{ marginTop: 20 }} onClick={() => setOpen(false)}>Publicá tu casa</Link>
          {!conModos && <Link href="/sumate" className="btn btn-line" style={{ marginTop: 10 }} onClick={() => setOpen(false)}>Soy inmobiliaria o negocio</Link>}
          {!conModos && <Link href="/entrar" className="btn btn-line" style={{ marginTop: 10 }} onClick={() => setOpen(false)}>Ingresar</Link>}
        </nav>
      )}
    </>
  );
}
