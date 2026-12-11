'use client';
import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { installTracking, pageview } from '@/lib/track';

export function Analytics() {
  const path = usePathname();
  useEffect(() => {
    installTracking();
  }, []);
  useEffect(() => {
    // Los paneles no se miden: solo el sitio público.
    if (!/^\/(panel|admin|entrar|sumate)(\/|$)/.test(path)) pageview(path);
    // Aparición suave de secciones al entrar en pantalla.
    const io = new IntersectionObserver(
      (es) => es.forEach((e) => e.isIntersecting && (e.target.classList.add('in'), io.unobserve(e.target))),
      { rootMargin: '0px 0px -10% 0px' },
    );
    const t = setTimeout(() => document.querySelectorAll('.reveal:not(.in)').forEach((el) => io.observe(el)), 50);
    return () => {
      clearTimeout(t);
      io.disconnect();
    };
  }, [path]);
  return null;
}
