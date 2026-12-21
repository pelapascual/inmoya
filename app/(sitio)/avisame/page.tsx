import type { Metadata } from 'next';
import { AlertBuilder } from '@/components/search/AlertBuilder';
import { MyAlerts } from '@/components/search/MyAlerts';
import { MyWatches } from '@/components/search/MyWatches';

export const metadata: Metadata = { title: 'Avisame · alertas de propiedades', description: 'Elegí zonas, tipo, dormitorios y precio: te avisamos cuando publiquen algo así, cuando baje un precio o vuelva a estar disponible.' };

export default function Page() {
  return (
    <main className="wrap" style={{ padding: '32px 16px 60px', maxWidth: 1100 }}>
      <h1 className="display" style={{ fontSize: 34, margin: '0 0 6px' }}>🔔 Avisame</h1>
      <p style={{ color: 'var(--muted)', margin: '0 0 20px' }}>Armá tu alerta eligiendo de a uno. Te avisamos por WhatsApp, mail o en la app cuando publiquen algo así. Sin cuenta ni contraseña.</p>
      <AlertBuilder />
      <h2 className="display" style={{ fontSize: 24, margin: '32px 0 12px' }}>Mis favoritos vigilados</h2>
      <MyWatches />
      <h2 className="display" style={{ fontSize: 24, margin: '0 0 12px' }}>Mis alertas</h2>
      <MyAlerts />
    </main>
  );
}
