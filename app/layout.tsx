import type { Metadata, Viewport } from 'next';
import { Inter, Space_Grotesk } from 'next/font/google';
import './globals.css';
import { Analytics } from '@/components/Analytics';
import { A11yPrefs } from '@/components/A11yPrefs';
import { LangRuntime } from '@/components/LangRuntime';
import { COLS_SCRIPT, PREF_SCRIPT } from '@/lib/prefs';
import { OG_LOGO, TAB_ICONS } from '@/lib/seo';

// Momento del día para el tono del header (amanecer, día, atardecer, noche).
const MOMENTO_SCRIPT = "try{var h=new Date().getHours();document.documentElement.dataset.momento=h>=6&&h<10?'amanecer':h>=10&&h<18?'dia':h>=18&&h<21?'atardecer':'noche'}catch(e){}";

// Las fuentes se descargan al compilar y se sirven desde nuestro dominio: sin pedidos a Google y sin saltos de texto.
const body = Inter({ subsets: ['latin'], variable: '--font-body', display: 'swap' });
const display = Space_Grotesk({ subsets: ['latin'], weight: ['500', '600', '700'], variable: '--font-display', display: 'swap' });

export const metadata: Metadata = {
  title: { default: 'inmoya · Todas las propiedades de Gran Mendoza', template: '%s · inmoya' },
  description: 'Todas las inmobiliarias de Gran Mendoza en un solo lugar. Cada propiedad una sola vez, con el precio del barrio al lado y sin avisos pagos colados.',
  metadataBase: new URL('https://inmoya.com.ar'),
  openGraph: { siteName: 'inmoya', locale: 'es_AR', type: 'website', images: [OG_LOGO] },
  // Tarjeta chica con el logo cuadrado; las propiedades usan la grande con su foto.
  twitter: { card: 'summary', images: [OG_LOGO.url] },
  icons: { icon: TAB_ICONS, apple: '/icons/apple-app.png' },
  applicationName: 'inmoya',
  appleWebApp: { capable: true, title: 'inmoya', statusBarStyle: 'default' },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = { themeColor: '#17153b', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-AR" className={`${body.variable} ${display.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: "document.documentElement.classList.add('js');" + MOMENTO_SCRIPT + PREF_SCRIPT + COLS_SCRIPT }} />
      </head>
      <body>
        {children}
        <A11yPrefs />
        <LangRuntime />
        <Analytics />
        {/* Google Analytics 4: solo se prende si hay ID de medición cargado en Super admin → Google. */}
        <script src="/api/gtag" async />
      </body>
    </html>
  );
}
