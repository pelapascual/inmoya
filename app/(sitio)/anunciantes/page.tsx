import type { Metadata } from 'next';
import { LegalPage } from '@/components/LegalPage';

export const metadata: Metadata = { title: 'Términos para anunciantes · inmoya', alternates: { canonical: '/anunciantes' } };

export default function Page() {
  return <LegalPage slug="anunciantes" />;
}
