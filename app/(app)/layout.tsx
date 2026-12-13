import type { Metadata } from 'next';
import './app.css';

export const metadata: Metadata = {
  manifest: '/negocios.webmanifest',
  icons: { icon: [{ url: '/favicon.ico', sizes: '48x48' }, { url: '/favicon.svg', type: 'image/svg+xml' }, { url: '/icons/favicon-96.png', sizes: '96x96', type: 'image/png' }], shortcut: '/favicon.ico', apple: '/icons/apple-neg.png' },
  appleWebApp: { capable: true, title: 'inmoya Neg.', statusBarStyle: 'default' },
};

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <div className="ap">{children}</div>;
}
