import type { Metadata } from 'next';
import './gestion.css';

// inmoya Gestión: el modo de la app para administrar alquileres. Se contrata solo, sin necesidad de un plan de inmoya Negocios.
export const metadata: Metadata = {
  title: { default: 'inmoya Gestión', template: '%s · inmoya Gestión' },
  robots: { index: false },
  manifest: '/app.webmanifest',
  icons: { icon: '/brand/isotipo-gestion.svg', apple: '/icons/apple-app.png' },
  appleWebApp: { capable: true, title: 'inmoya', statusBarStyle: 'default' },
};

export default function GestionRoot({ children }: { children: React.ReactNode }) {
  return children;
}
