import type { Metadata } from 'next';
import { LegalPage } from '@/components/LegalPage';

export const metadata: Metadata = { title: 'Términos y condiciones · inmoya', alternates: { canonical: '/terminos' } };

export default function Page() {
  return <LegalPage slug="terminos" />;
}
