import Link from 'next/link';
import { YaGame } from '@/components/game/YaGame';

/** Contenido de la página 404 (con el jueguito de Moya). */
export function NotFoundBody() {
  return (
      <main className="wrap" style={{ maxWidth: 1100, padding: '20px 24px 48px' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16 }}>
        <div>
          <div className="display" style={{ fontWeight: 700, fontSize: 56, lineHeight: 0.9, letterSpacing: -2 }}>4<span style={{ color: '#0B7A5E' }}>0</span>4</div>
          <h1 className="display" style={{ fontSize: 26, margin: '8px 0 4px' }}>Esta página se mudó, o nunca existió.</h1>
          <p className="muted" style={{ fontSize: 17, margin: 0, maxWidth: 620 }}>Mientras la buscamos, ayudá a Moya a llegar a casa. Tocá la pantalla o apretá la barra espaciadora para saltar casas y edificios.</p>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <Link href="/buscar" className="btn btn-primary">Volver a buscar</Link>
          <Link href="/" className="btn btn-line">Ir al inicio</Link>
        </div>
      </div>
      <YaGame />
      <section style={{ marginTop: 32, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 14 }}>
        {[
          ['/busca-tu-casa', 'Buscá tu casa', 'Contanos tu semana y te decimos dónde te conviene vivir.'],
          ['/buscar', 'Comprar o alquilar', 'Todas las propiedades, con filtros y el mapa.'],
          ['/sumate', 'Publicá tu propiedad', 'Vendé o alquilá desde $ 3.000 por aviso.'],
        ].map(([h, t, d]) => (
          <Link key={h} href={h} className="panel" style={{ display: 'block', padding: 18, textDecoration: 'none', color: 'inherit' }}>
            <strong style={{ fontSize: 16 }}>{t}</strong>
            <div className="small" style={{ marginTop: 4 }}>{d}</div>
          </Link>
        ))}
      </section>
    </main>
  );
}
