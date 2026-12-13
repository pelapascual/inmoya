import type { Metadata } from 'next';
import { Header } from '@/components/Header';
import { Footer } from '@/components/Footer';
import { YaLauncher } from '@/components/ya/YaLauncher';
import { InstallApp } from '@/components/pwa/InstallApp';
import { AnnounceBar } from '@/components/ads/Banner';
import { WatchHost } from '@/components/search/WatchSheet';
import { SeasonDress } from '@/components/SeasonDress';

export const metadata: Metadata = {
  manifest: '/app.webmanifest',
  icons: { icon: [{ url: '/favicon.ico', sizes: '48x48' }, { url: '/favicon.svg', type: 'image/svg+xml' }, { url: '/icons/favicon-96.png', sizes: '96x96', type: 'image/png' }], shortcut: '/favicon.ico', apple: '/icons/apple-app.png' },
};

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SeasonDress />
      <AnnounceBar />
      <Header />
      {children}
      <Footer />
      <YaLauncher />
      <InstallApp kind="cliente" />
      <WatchHost />
    </>
  );
}
