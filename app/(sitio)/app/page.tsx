import type { Metadata } from 'next';
import { AppsChooser } from '@/components/pwa/AppsChooser';

export const metadata: Metadata = {
  title: 'Bajá la app de inmoya',
  description: 'Las apps de inmoya: una para buscar casa, alquiler o temporario, otra para inmobiliarias y negocios y otra para administrar alquileres. Gratis, sin pasar por ninguna tienda.',
  alternates: { canonical: '/app' },
};

export default function AppsPage() {
  return (
    <main className="wrap apps-page">
      <h1>Bajá la app de inmoya</h1>
      <p className="apps-lead">Son gratis, pesan casi nada y se instalan directo desde acá, sin pasar por ninguna tienda. Elegí la tuya.</p>
      <AppsChooser />
      <p className="apps-foot">En iPhone y iPad te mostramos cómo agregarla a tu pantalla desde Safari.</p>
    </main>
  );
}
