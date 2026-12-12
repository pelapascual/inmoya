import { Header } from '@/components/Header';
import { Footer } from '@/components/Footer';
import { NotFoundBody } from '@/components/game/NotFoundBody';

// 404 fuera del sitio público (sin su layout): suma encabezado y pie.
export default function NotFound() {
  return (
    <>
      <Header />
      <NotFoundBody />
      <Footer />
    </>
  );
}
