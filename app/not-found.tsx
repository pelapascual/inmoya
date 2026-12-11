import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="wrap" style={{ padding: '80px 24px', textAlign: 'center' }}>
      <h1 className="display" style={{ fontSize: 48, margin: 0 }}>No encontramos esa página</h1>
      <p className="muted">Puede que la propiedad ya no esté publicada.</p>
      <Link href="/buscar" className="btn btn-primary">Ver propiedades</Link>
    </main>
  );
}
