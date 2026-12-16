'use client';
import { useEffect, useState } from 'react';

type BIP = Event & { prompt: () => Promise<void> };

/** "Tené tu alquiler a mano": instala el link del inquilino como app, con el nombre y el logo de la inmobiliaria. */
export function PortalInstall({ name }: { name: string }) {
  const [ev, setEv] = useState<BIP | null>(null);
  const [ios, setIos] = useState(false);
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (window.matchMedia('(display-mode: standalone)').matches) { setDone(true); return; }
    setIos(/iphone|ipad|ipod/i.test(navigator.userAgent));
    const f = (e: Event) => { e.preventDefault(); setEv(e as BIP); };
    window.addEventListener('beforeinstallprompt', f);
    return () => window.removeEventListener('beforeinstallprompt', f);
  }, []);
  if (done) return null;
  return (
    <section className="card gport-inst">
      <h2>Tené tu alquiler a mano</h2>
      <p className="small" style={{ margin: 0 }}>Agregalo a la pantalla de tu celu: se abre como una app de {name}, con tus cuotas, recibos y pagos.</p>
      {ev ? (
        <div><button type="button" className="btn btn-primary sm" onClick={async () => { await ev.prompt(); setEv(null); }}>Instalar</button></div>
      ) : (
        <p className="small muted" style={{ margin: 0 }}>{ios ? 'En iPhone: tocá Compartir y después "Agregar a inicio".' : 'Desde el menú del navegador, elegí "Instalar app" o "Agregar a la pantalla principal".'}</p>
      )}
    </section>
  );
}
