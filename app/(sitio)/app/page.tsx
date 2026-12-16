import type { Metadata } from 'next';
import { AppsChooser } from '@/components/pwa/AppsChooser';

export const metadata: Metadata = {
  title: 'Bajá la app de inmoya',
  description: 'La app de inmoya: buscá casa, alquiler o temporario y, si tenés negocio, publicá tus avisos y administrá tus alquileres desde la misma app. Gratis, sin pasar por ninguna tienda.',
  alternates: { canonical: '/app' },
};

export default function AppsPage() {
  return (
    <main className="wrap apps-page">
      <h1>Bajá la app de inmoya</h1>
      <p className="apps-lead">Es gratis, pesa casi nada y se instala directo desde acá, sin pasar por ninguna tienda.</p>
      <AppsChooser />
      <p className="apps-foot">En iPhone y iPad te mostramos cómo agregarla a tu pantalla desde Safari. Si sos inquilino de una inmobiliaria que usa inmoya Gestión, entrá con el link que te mandaron: ahí tenés tu propia app.</p>
    </main>
  );
}
