import type { Metadata } from 'next';
import { LegalPage } from '@/components/LegalPage';

export const metadata: Metadata = { title: 'Política de cookies · inmoya', alternates: { canonical: '/cookies' } };

export default function Page() {
  return <LegalPage slug="cookies" />;
}
