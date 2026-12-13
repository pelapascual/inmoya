import { LandingPage, landingMetadata, type LandingParams } from '@/components/seo/LandingPage';

// /temporario, /temporario/casas, /temporario/casas/godoy-cruz, /temporario/casas/godoy-cruz/palmares, /temporario/casas/3-dormitorios...
export const revalidate = 300;
export const dynamicParams = true;
export const generateStaticParams = () => [];
export const generateMetadata = (p: LandingParams) => landingMetadata('temporario', p);

export default function Page({ params }: LandingParams) {
  return <LandingPage op="temporario" params={params} />;
}
