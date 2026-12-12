import type { Metadata } from 'next';
import { MyAlerts } from '@/components/search/MyAlerts';
import { MyWatches } from '@/components/search/MyWatches';

export const metadata: Metadata = { title: 'Mis alertas', robots: { index: false } };

export default function Page() {
  return (
    <main className="wrap" style={{ padding: '32px 16px 60px', maxWidth: 1100 }}>
      <h1 className="display" style={{ fontSize: 34, margin: '0 0 6px' }}>Mis alertas</h1>
      <p style={{ color: 'var(--muted)', margin: '0 0 20px' }}>Tus favoritos y tus búsquedas guardadas. Te avisamos cuando algo cambia o entra algo nuevo. Sin cuenta ni contraseña.</p>
      <MyWatches />
      <h2 className="display" style={{ fontSize: 24, margin: '0 0 12px' }}>Búsquedas guardadas</h2>
      <MyAlerts />
    </main>
  );
}
