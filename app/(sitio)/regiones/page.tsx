import type { Metadata } from 'next';
import { RegionsGrid } from '@/components/home/RegionsGrid';

export const metadata: Metadata = {
  title: 'Regiones',
  description: 'Dónde está inmoya: arrancamos por Gran Mendoza y vamos por más regiones de Argentina, Chile y Uruguay.',
  alternates: { canonical: '/regiones' },
};

export default function Page() {
  return (
    <main className="wrap" style={{ paddingTop: 12, paddingBottom: 24 }}>
      <RegionsGrid page />
    </main>
  );
}
