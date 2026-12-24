import type { Metadata } from 'next';
import Link from 'next/link';
import { requireAdmin } from '@/lib/server/auth';
import { adminInbox, mailHost, mailLog, mailReady, mailUser } from '@/lib/server/mail';
import { testMail } from '@/lib/server/actions/mails';

export const metadata: Metadata = { title: 'Mails' };
export const dynamic = 'force-dynamic';

const KIND: Record<string, string> = {
  bienvenida: 'Bienvenida', aviso_registro: 'Aviso de registro', aviso_cuenta: 'Aviso de cuenta nueva', aviso_alerta: 'Aviso de Avisame', aviso_favorito: 'Aviso de Avisame',
  aviso_tasacion: 'Aviso de tasación', aviso_cobrado: 'Aviso de pago recibido', resena: 'Opinión para revisar', opinion: 'Opinión de inmoya para revisar', franquicia: 'Interesado en franquicia', pago_recibido: 'Comprobante recibido', aviso_pago: 'Pago para revisar',
  pago_aprobado: 'Pago aprobado', pago_rechazado: 'Pago rechazado', vencimiento: 'Vencimiento de pago', aviso_vence: 'Aviso por vencer',
  alerta: 'Alerta de búsqueda', favorito: 'Novedad de favorito', prueba: 'Prueba',
  campana: 'Mail a usuarios', campana_prueba: 'Prueba de mail a usuarios', semanal: 'Resumen semanal', semanal_biz: 'Resumen semanal de negocio',
};

export default async function Mails({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string }> }) {
  const sp = await searchParams;
  const u = await requireAdmin();
  const log = mailLog(80);
  const ready = mailReady();
  const fecha = (ms: number) => new Date(ms).toLocaleString('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'America/Argentina/Buenos_Aires' });
  return (
    <>
      <div className="ap-head">
        <div><h1>Mails automáticos</h1><p>Lo que el sitio manda por mail: bienvenida, pagos, vencimientos, alertas y bajas de precio. Todos llevan el logo y la invitación a instalar la app.</p></div>
        <Link className="btn btn-primary" href="/admin/envios?nuevo=1">Escribir un mail a usuarios</Link>
      </div>
      {sp.ok && <div className="okmsg" role="status">¡Mail de prueba enviado! Revisá la bandeja (y por las dudas, spam).</div>}
      {sp.err && <div className="err" role="status">{sp.err}</div>}
      <div className="card">
        <h2>{ready ? '✓ Mails activados' : 'Falta un paso para activar los mails'}</h2>
        <p style={{ margin: 0 }}>Sale desde <b>inmoya &lt;{mailUser()}&gt;</b> por {mailHost()}. Los avisos para vos (registros, pagos, tasaciones, Avisame, opiniones) llegan a <b>{adminInbox().join(', ')}</b>.</p>
        {!ready && (
          <ol style={{ margin: 0, paddingLeft: 20, lineHeight: 1.7 }}>
            <li>En cPanel abrí <b>Setup Node.js App</b> (o Node.js) y tocá el lápiz de la app de inmoya.</li>
            <li>En <b>Environment variables</b> tocá <b>Add variable</b>: nombre <code>SMTP_PASS</code>, valor la contraseña de {mailUser()}.</li>
            <li>Tocá <b>Save</b> y después <b>Restart</b>. Volvé acá y mandá un mail de prueba.</li>
          </ol>
        )}
        <form action={testMail} className="upd-zip-row">
          <input className="inp" type="email" name="to" defaultValue={u.email} aria-label="Mandar la prueba a" style={{ maxWidth: 320 }} />
          <button className="btn btn-dark" disabled={!ready}>Mandar mail de prueba</button>
        </form>
      </div>

      <h2 className="ap-h2">Últimos mails</h2>
      <div className="card upd-list">
        {!log.length && <p className="muted">Todavía no salió ningún mail.</p>}
        {log.map((m) => (
          <div key={m.id} className="upd-row">
            <div>
              <b>{m.subject}</b>
              <div className="muted">{KIND[m.kind] || m.kind} · para {m.to_addr} · {fecha(m.ts)}</div>
              {m.error && <div className="muted" style={{ color: '#c2410c' }}>{m.error}</div>}
            </div>
            <span className={'badge ' + (m.status === 'enviado' ? 'ok' : 'warn')}>{m.status === 'enviado' ? 'Enviado' : m.status === 'sin configurar' ? 'Sin configurar' : 'Error'}</span>
          </div>
        ))}
      </div>
    </>
  );
}
