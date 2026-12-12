import type { Metadata } from 'next';
import { TAB_ICONS } from '@/lib/seo';
import './app.css';

export const metadata: Metadata = {
  manifest: '/negocios.webmanifest',
  icons: { icon: TAB_ICONS, apple: '/icons/apple-neg.png' },
  appleWebApp: { capable: true, title: 'inmoya Neg.', statusBarStyle: 'default' },
};

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <div className="ap">{children}</div>;
}
