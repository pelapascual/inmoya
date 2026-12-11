import Link from 'next/link';

export function Footer() {
  return (
    <footer className="ftr">
      <div className="wrap ftr-in">
        <Link href="/" className="logo" style={{ fontSize: 22 }}>
          inmo<b>ya</b>
        </Link>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20 }}>
          <a href="#">Quiénes somos</a>
          <a href="#">Ayuda</a>
          <a href="#">Términos</a>
          <a href="#">Privacidad</a>
          <a href="#">Denunciar un aviso</a>
        </div>
        <span>Datos de ejemplo · versión de prueba</span>
      </div>
    </footer>
  );
}
