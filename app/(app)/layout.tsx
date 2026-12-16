import type { Metadata } from 'next';
import { TAB_ICONS } from '@/lib/seo';
import './app.css';

// La app es una sola (Buscar, Publicar y Gestión son modos de la misma): los paneles ofrecen instalar esa.
export const metadata: Metadata = {
  manifest: '/app.webmanifest',
  icons: { icon: TAB_ICONS, apple: '/icons/apple-app.png' },
  appleWebApp: { capable: true, title: 'inmoya', statusBarStyle: 'default' },
};

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <div className="ap">{children}</div>;
}
