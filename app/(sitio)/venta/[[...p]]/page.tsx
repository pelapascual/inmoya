import { LandingPage, landingMetadata, type LandingParams } from '@/components/seo/LandingPage';

// /venta, /venta/casas, /venta/casas/godoy-cruz, /venta/casas/godoy-cruz/palmares, /venta/casas/3-dormitorios...
export const revalidate = 300;
export const dynamicParams = true;
export const generateStaticParams = () => [];
export const generateMetadata = (p: LandingParams) => landingMetadata('venta', p);

export default function Page({ params }: LandingParams) {
  return <LandingPage op="venta" params={params} />;
}
