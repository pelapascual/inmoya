import type { Metadata } from 'next';
import './gestion.css';

// inmoya Gestión: app aparte para administrar alquileres. Se contrata sola, sin necesidad de un plan de inmoya Negocios.
export const metadata: Metadata = {
  title: { default: 'inmoya Gestión', template: '%s · inmoya Gestión' },
  robots: { index: false },
  manifest: '/gestion.webmanifest',
  icons: { icon: '/brand/isotipo-gestion.svg', apple: '/icons/apple-ges.png' },
  appleWebApp: { capable: true, title: 'inmoya Gestión', statusBarStyle: 'default' },
};

export default function GestionRoot({ children }: { children: React.ReactNode }) {
  return children;
}
