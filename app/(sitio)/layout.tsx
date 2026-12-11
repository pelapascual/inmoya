import { Header } from '@/components/Header';
import { Footer } from '@/components/Footer';
import { YaLauncher } from '@/components/ya/YaLauncher';

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Header />
      {children}
      <Footer />
      <YaLauncher />
    </>
  );
}
