import Link from 'next/link';
import { db } from '@/lib/server/db';
import { requireGestion } from '@/lib/server/gestion';
import { sendWhatsApp } from '@/lib/server/actions/gestion';
import { templateLabel } from '@/lib/gestion';

export const metadata = { title: 'Mensajes' };

type Row = { id: number; kind: string; text: string; ts: number; person_id: number | null; name: string | null; contract_id: number | null; unit: string | null };

export default async function Mensajes({ searchParams }: { searchParams: Promise<{ ok?: string }> }) {
  const sp = await searchParams;
  const { biz } = await requireGestion();
  const rows = db().prepare(
    `SELECT m.id, m.kind, m.text, m.ts, m.person_id, p.name, m.contract_id, u.name unit FROM g_msgs m LEFT JOIN g_people p ON p.id = m.person_id
     LEFT JOIN g_contracts c ON c.id = m.contract_id LEFT JOIN g_units u ON u.id = c.unit_id WHERE m.business_id = ? ORDER BY m.ts DESC LIMIT 200`,
  ).all(biz.id) as unknown as Row[];
  const people = db().prepare("SELECT id, name, role FROM g_people WHERE business_id = ? AND whatsapp IS NOT NULL AND whatsapp != '' ORDER BY name COLLATE NOCASE").all(biz.id) as { id: number; name: string; role: string }[];
  return (
    <>
      <div className="ap-head"><div><h1>Mensajes</h1><p>Todo lo que les mandaste a inquilinos y dueños desde inmoya Gestión. Se mandan por tu WhatsApp, así te contestan ahí.</p></div></div>
      {sp.ok === 'sin-whatsapp' && <div className="err" role="alert">Elegí a quién y escribí el mensaje.</div>}
      <section className="card">
        <h2>Mensaje nuevo</h2>
        {people.length ? (
          <form action={sendWhatsApp} style={{ display: 'grid', gap: 10 }}>
            <input type="hidden" name="kind" value="libre" /><input type="hidden" name="back" value="/gestion/mensajes" />
            <label className="fld"><span>Para</span><select className="inp" name="person_id" required>{people.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.role})</option>)}</select></label>
            <label className="fld"><span>Mensaje</span><textarea className="inp" name="text" required maxLength={2000} placeholder="¡Hola! Te escribo por…" /></label>
            <div><button className="btn gwa">Mandar por WhatsApp</button></div>
          </form>
        ) : <p className="small muted" style={{ margin: 0 }}>Cargá el WhatsApp de tus inquilinos y dueños en <Link href="/gestion/personas">Inquilinos y dueños</Link>.</p>}
      </section>
      <section className="card">
        <h2>Historial</h2>
        {!rows.length && <p className="small muted" style={{ margin: 0 }}>Todavía no mandaste mensajes. Los recordatorios del tablero y de cada contrato quedan anotados acá.</p>}
        <div className="gtodo">
          {rows.map((m) => (
            <div key={m.id} style={{ alignItems: 'flex-start' }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="small"><b>{m.person_id ? <Link href={`/gestion/personas/${m.person_id}`}>{m.name}</Link> : 'Persona borrada'}</b>{m.unit && <> · <Link href={`/gestion/contratos/${m.contract_id}`}>{m.unit}</Link></>} · <span className="muted">{templateLabel(m.kind)} · {new Date(m.ts).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Argentina/Buenos_Aires' })}</span></div>
                <div className="gmsg" style={{ marginTop: 6 }}>{m.text}</div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
