'use client';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { IconClose, IconMenu } from './Icons';
import { HeaderBell } from './pwa/HeaderBell';

const LINKS = [
  { href: '/buscar', label: 'Comprar' },
  { href: '/buscar?op=alquiler', label: 'Alquilar' },
  { href: '/busca-tu-casa', label: 'Buscá tu casa' },
  { href: '/mis-alertas', label: 'Mis alertas' },
  { href: '/servicios', label: 'Servicios' },
  { href: '/para-inmobiliarias', label: 'Para inmobiliarias' },
];

function NavLinks({ onClick }: { onClick?: () => void }) {
  const path = usePathname();
  const sp = useSearchParams();
  const isAlq = sp.get('op') === 'alquiler';
  const current = (href: string) => {
    if (href === '/') return path === '/';
    if (href === '/buscar') return path === '/buscar' && !isAlq;
    if (href === '/buscar?op=alquiler') return path === '/buscar' && isAlq;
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
            <span className="dotlive" aria-hidden="true" /> Gran Mendoza
          </Link>
          <nav className="nav" aria-label="Principal">
            <Suspense>
              <NavLinks />
            </Suspense>
          </nav>
          <div className="hdr-cta">
            <HeaderBell />
            <Link href="/entrar" className="ghost" data-track="ingresar">Ingresar</Link>
            <Link href="/sumate" className="btn btn-mint" style={{ minHeight: 40, fontSize: 14 }} data-track="publica_gratis">
              Publicá tu propiedad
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
          <Link href="/sumate" className="btn btn-mint" style={{ marginTop: 20 }} onClick={() => setOpen(false)}>Publicá tu propiedad</Link>
          <Link href="/entrar" className="btn btn-line" style={{ marginTop: 10 }} onClick={() => setOpen(false)}>Ingresar</Link>
        </nav>
      )}
    </>
  );
}
