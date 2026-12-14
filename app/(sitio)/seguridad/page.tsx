import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Cómo evitar estafas al alquilar o comprar',
  description: 'Las estafas inmobiliarias más comunes en Argentina y cómo evitarlas: señas sin ver la propiedad, alquileres temporarios falsos, falsos dueños en el exterior y más.',
  alternates: { canonical: '/seguridad' },
};

const SENALES = [
  { t: 'Te piden seña o reserva antes de ver la propiedad', d: 'Nunca transfieras nada sin haber visitado el lugar y sin un recibo o boleto firmado. Ni siquiera "para guardártela".' },
  { t: 'El precio es demasiado bueno', d: 'Si está muy por debajo de lo que vale algo parecido en la misma zona, desconfiá. Compará en inmoya con propiedades similares.' },
  { t: '"Estoy en el exterior, te mando las llaves"', d: 'Es la excusa más común de los falsos dueños. Nadie serio alquila o vende sin mostrar la propiedad en persona.' },
  { t: 'Te apuran', d: '"Hay otros interesados, transferí hoy". La presión para decidir rápido es una señal clásica de estafa.' },
  { t: 'Te piden un código que te llegó por WhatsApp o SMS', d: 'Es para robarte la cuenta. Nunca compartas códigos de verificación con nadie.' },
  { t: 'La cuenta para pagar es de otra persona', d: 'El pago tiene que ir a nombre del dueño, de la inmobiliaria o del escribano. Si el titular de la cuenta no coincide, frená.' },
  { t: 'Temporarios: te sacan de la plataforma', d: 'Si reservás por Airbnb o Booking, pagá siempre por ahí. Si te piden transferir "para ahorrar la comisión", perdés toda protección.' },
];

const CUIDADOS = [
  { t: 'Visitá siempre antes de pagar', d: 'En persona o con alguien de confianza. Mirá que la dirección y lo que ves coincidan con el aviso.' },
  { t: 'Verificá al corredor', d: 'En Mendoza, los corredores inmobiliarios tienen matrícula del Colegio de Corredores Públicos Inmobiliarios. Pedí el número y chequealo. En inmoya, los negocios verificados llevan el sello ✓.' },
  { t: 'Pedí ver la escritura o el informe de dominio', d: 'Confirmá que quien vende o alquila es el dueño (o está autorizado). Un escribano lo puede chequear en el Registro de la Propiedad.' },
  { t: 'Firmá todo por escrito', d: 'Recibo con nombre, DNI, monto y concepto. En compras, boleto y escritura con escribano. En alquileres, contrato firmado por las dos partes.' },
  { t: 'Pagá de forma que quede registro', d: 'Transferencia a nombre del dueño, de la inmobiliaria o del escribano. Evitá el efectivo sin recibo.' },
];

export default function Seguridad() {
  return (
    <main className="wrap seg-page">
      <p className="eyebrow">Seguridad</p>
      <h1 className="display" style={{ fontSize: 'clamp(30px,5vw,46px)' }}>Cómo evitar estafas al alquilar o comprar</h1>
      <p className="lead">La gran mayoría de los avisos son reales, pero las estafas existen. Con estos cuidados te protegés.</p>
      <div className="notice" role="note" style={{ margin: '16px 0' }}>
        <b>inmoya nunca te va a pedir que pagues una seña, una reserva ni un alquiler.</b> El sitio conecta a quien busca con quien publica: los pagos de la operación se arreglan con el dueño o la inmobiliaria, con recibo.
      </div>
      <h2>Señales de alerta</h2>
      <div className="seg-grid">{SENALES.map((s) => <div key={s.t} className="card"><strong>⚠️ {s.t}</strong><p className="small" style={{ margin: '6px 0 0' }}>{s.d}</p></div>)}</div>
      <h2>Qué hacer siempre</h2>
      <div className="seg-grid">{CUIDADOS.map((s) => <div key={s.t} className="card"><strong>✅ {s.t}</strong><p className="small" style={{ margin: '6px 0 0' }}>{s.d}</p></div>)}</div>
      <h2>¿Viste un aviso raro?</h2>
      <p>Avisanos a <a href="mailto:hola@inmoya.com.ar?subject=Aviso%20sospechoso">hola@inmoya.com.ar</a> con el link o el código del aviso (INY-…). Lo revisamos y, si corresponde, lo bajamos. Si ya pagaste, hacé la denuncia en la policía o en la fiscalía de tu provincia y avisale a tu banco.</p>
      <p><Link href="/buscar" className="btn btn-primary">Volver a buscar</Link></p>
    </main>
  );
}
