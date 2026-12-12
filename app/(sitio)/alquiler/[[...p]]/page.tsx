import { LandingPage, landingMetadata, type LandingParams } from '@/components/seo/LandingPage';

// /alquiler, /alquiler/casas, /alquiler/casas/godoy-cruz, /alquiler/casas/godoy-cruz/palmares, /alquiler/casas/3-dormitorios...
export const revalidate = 300;
export const dynamicParams = true;
export const generateStaticParams = () => [];
export const generateMetadata = (p: LandingParams) => landingMetadata('alquiler', p);

export default function Page({ params }: LandingParams) {
  return <LandingPage op="alquiler" params={params} />;
}
