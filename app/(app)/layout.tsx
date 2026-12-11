import type { Metadata } from 'next';
import './app.css';

export const metadata: Metadata = {
  manifest: '/negocios.webmanifest',
  icons: { apple: '/icons/apple-neg.png' },
  appleWebApp: { capable: true, title: 'inmoya Neg.', statusBarStyle: 'default' },
};

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <div className="ap">{children}</div>;
}
