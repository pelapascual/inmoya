import type { Metadata } from 'next';
import { TAB_ICONS } from '@/lib/seo';
import { Header } from '@/components/Header';
import { Footer } from '@/components/Footer';
import { YaLauncher } from '@/components/ya/YaLauncher';
import { InstallApp } from '@/components/pwa/InstallApp';
import { AnnounceBar } from '@/components/ads/Banner';
import { WatchHost } from '@/components/search/WatchSheet';
import { FloatingShare } from '@/components/FloatingShare';
import { SeasonDress } from '@/components/SeasonDress';

export const metadata: Metadata = {
  manifest: '/app.webmanifest',
  icons: { icon: TAB_ICONS, apple: '/icons/apple-app.png' },
};

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SeasonDress />
      <AnnounceBar />
      <Header />
      {children}
      <Footer />
      <FloatingShare />
      <YaLauncher />
      <InstallApp kind="cliente" />
      <WatchHost />
    </>
  );
}
