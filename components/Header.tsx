'use client';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { regionBySlug } from '@/lib/geo';
import { Suspense, useEffect, useState } from 'react';
import { IconClose, IconMenu } from './Icons';
import { HeaderBell } from './pwa/HeaderBell';

// Menú aprobado por Pela: lo principal es buscar dónde vivir; después temporarios.
const LINKS = [
  { href: '/busca-tu-casa', label: 'Buscá tu casa' },
  { href: '/buscar', label: 'Comprar' },
  { href: '/buscar?op=alquiler', label: 'Alquilar' },
  { href: '/buscar?op=temporario', label: 'Temporarios' },
  { href: '/mis-alertas', label: 'Mis alertas' },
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
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  return (
    <>
      <header className={'hdr' + (scrolled ? ' scrolled' : '')}>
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
            <HeaderBell />
            <Link href="/entrar" className="ghost" data-track="ingresar">Ingresar</Link>
            <Link href="/publica-tu-casa" className="btn btn-mint" style={{ minHeight: 40, fontSize: 14 }} data-track="publica_casa">
              Publicá tu casa
            </Link>
            <button className="burger" aria-label={open ? 'Cerrar menú' : 'Abrir menú'} aria-expanded={open} onClick={() => setOpen(!open)}>
              {open ? <IconClose size={22} /> : <IconMenu size={22} />}
            </button>
          </div>
        </div>
      </header>
      {open && (
        <nav className="mnav" aria-label="Menú">
          <Suspense>
            <NavLinks onClick={() => setOpen(false)} />
          </Suspense>
          <Link href="/publica-tu-casa" className="btn btn-mint" style={{ marginTop: 20 }} onClick={() => setOpen(false)}>Publicá tu casa</Link>
          <Link href="/sumate" className="btn btn-line" style={{ marginTop: 10 }} onClick={() => setOpen(false)}>Soy inmobiliaria o negocio</Link>
          <Link href="/entrar" className="btn btn-line" style={{ marginTop: 10 }} onClick={() => setOpen(false)}>Ingresar</Link>
        </nav>
      )}
    </>
  );
}
