import type { Metadata, Viewport } from 'next';
import { Inter, Space_Grotesk } from 'next/font/google';
import './globals.css';
import { Analytics } from '@/components/Analytics';
import { A11yPrefs } from '@/components/A11yPrefs';
import { PREF_SCRIPT } from '@/lib/prefs';

// Momento del día para el tono del header (amanecer, día, atardecer, noche).
const MOMENTO_SCRIPT = "try{var h=new Date().getHours();document.documentElement.dataset.momento=h>=6&&h<10?'amanecer':h>=10&&h<18?'dia':h>=18&&h<21?'atardecer':'noche'}catch(e){}";

// Las fuentes se descargan al compilar y se sirven desde nuestro dominio: sin pedidos a Google y sin saltos de texto.
const body = Inter({ subsets: ['latin'], variable: '--font-body', display: 'swap' });
const display = Space_Grotesk({ subsets: ['latin'], weight: ['500', '600', '700'], variable: '--font-display', display: 'swap' });

export const metadata: Metadata = {
  title: { default: 'inmoya · Todas las propiedades de Gran Mendoza', template: '%s · inmoya' },
  description: 'Todas las inmobiliarias de Gran Mendoza en un solo lugar. Cada propiedad una sola vez, con el precio del barrio al lado y sin avisos pagos colados.',
  metadataBase: new URL('https://inmoya.com.ar'),
  openGraph: { siteName: 'inmoya', locale: 'es_AR', type: 'website', images: [{ url: '/og/sitio', width: 1200, height: 630 }] },
  twitter: { card: 'summary_large_image' },
  icons: { icon: [{ url: '/favicon.ico', sizes: '48x48' }, { url: '/favicon.svg', type: 'image/svg+xml' }, { url: '/icons/favicon-96.png', sizes: '96x96', type: 'image/png' }], shortcut: '/favicon.ico', apple: '/icons/apple-app.png' },
  applicationName: 'inmoya',
  appleWebApp: { capable: true, title: 'inmoya', statusBarStyle: 'default' },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = { themeColor: '#17153b', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-AR" className={`${body.variable} ${display.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: "document.documentElement.classList.add('js');" + MOMENTO_SCRIPT + PREF_SCRIPT }} />
      </head>
      <body>
        {children}
        <A11yPrefs />
        <Analytics />
      </body>
    </html>
  );
}
