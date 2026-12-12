import type { Metadata } from 'next';
import { MyAlerts } from '@/components/search/MyAlerts';

export const metadata: Metadata = { title: 'Mis alertas', robots: { index: false } };

export default function Page() {
  return (
    <main className="wrap" style={{ padding: '32px 16px 60px', maxWidth: 760 }}>
      <h1 className="display" style={{ fontSize: 34, margin: '0 0 6px' }}>Mis alertas</h1>
      <p style={{ color: 'var(--muted)', margin: '0 0 20px' }}>Te avisamos cuando entra algo que coincide con lo que buscás. Sin cuenta ni contraseña.</p>
      <MyAlerts />
    </main>
  );
}
