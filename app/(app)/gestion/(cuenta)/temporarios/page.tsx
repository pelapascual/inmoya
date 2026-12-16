import Link from 'next/link';
import { db } from '@/lib/server/db';
import { requireGestion, type GUnit } from '@/lib/server/gestion';
import { deleteBooking, saveBooking } from '@/lib/server/actions/gestion';
import { WaButton } from '@/components/gestion/Wa';
import { CHANNELS, CURRENCIES, addDays, addMonths, channelLabel, daysBetween, fmtDate, fmtPeriod, money, today } from '@/lib/gestion';

export const metadata = { title: 'Temporarios' };

type Booking = { id: number; unit_id: number; guest: string; guest_wa: string | null; guests: number; start: string; end: string; amount: number; currency: string; paid: number; channel: string; status: string; notes: string | null };

const OK: Record<string, [string, string]> = {
  reserva: ['okmsg', 'Reserva guardada.'],
  borrada: ['okmsg', 'Reserva borrada.'],
  ocupado: ['err', 'Esas fechas se cruzan con otra reserva de la misma propiedad.'],
  'faltan-datos': ['err', 'Completá el huésped y las fechas (la salida tiene que ser después de la entrada).'],
  'falta-propiedad': ['err', 'Elegí la propiedad.'],
};

export default async function Temporarios({ searchParams }: { searchParams: Promise<{ mes?: string; ok?: string; con?: string; editar?: string; unit?: string; dia?: string; g?: string; s?: string; e?: string; wa?: string; n?: string; tot?: string; pg?: string; ch?: string }> }) {
  const sp = await searchParams;
  const { biz } = await requireGestion();
  const d = today();
  const mes = /^\d{4}-\d{2}$/.test(sp.mes ?? '') ? sp.mes! : d.slice(0, 7);
  const first = mes + '-01';
  const next = addMonths(first, 1);
  const days = daysBetween(first, next);
  const units = db().prepare("SELECT * FROM g_units WHERE business_id = ? AND modalidad = 'temporario' ORDER BY name COLLATE NOCASE").all(biz.id) as unknown as GUnit[];
  const bookings = db().prepare("SELECT * FROM g_bookings WHERE business_id = ? AND status != 'cancelada' AND start < ? AND end > ? ORDER BY start").all(biz.id, next, first) as unknown as Booking[];
  const upcoming = db().prepare("SELECT * FROM g_bookings WHERE business_id = ? AND status != 'cancelada' AND end >= ? ORDER BY start LIMIT 30").all(biz.id, d) as unknown as Booking[];
  const edit = sp.editar ? (db().prepare('SELECT * FROM g_bookings WHERE id = ? AND business_id = ?').get(Number(sp.editar), biz.id) as Booking | undefined) : undefined;
  const unitName = (id: number) => units.find((u) => u.id === id)?.name ?? '—';
  const shift = (n: number) => addMonths(first, n).slice(0, 7);
  const nights = bookings.reduce((a, b) => a + daysBetween(b.start < first ? first : b.start, b.end > next ? next : b.end), 0);
  const occ = units.length ? Math.round((nights / (units.length * days)) * 100) : 0;
  const dayList = Array.from({ length: days }, (_, i) => addDays(first, i));
  const ok = sp.ok && OK[sp.ok];

  return (
    <>
      <div className="ap-head">
        <div><h1>Temporarios</h1><p>Calendario de reservas de tus alquileres temporarios: quién entra, quién sale y cuánto falta cobrar.</p></div>
        <a href="#reserva" className="btn btn-primary">+ Reserva</a>
      </div>
      {ok && <div className={ok[0]} role="status">{ok[1]}{sp.ok === 'ocupado' && sp.con ? ` (${sp.con})` : ''}</div>}
      {!units.length ? (
        <section className="card"><p style={{ margin: 0 }}>No tenés propiedades marcadas como <b>alquiler temporario</b>. Cargá una (o cambiale la modalidad) en <Link href="/gestion/propiedades">Propiedades</Link>.</p></section>
      ) : (
        <>
          <nav className="row" aria-label="Mes" style={{ alignItems: 'center' }}>
            <Link href={`/gestion/temporarios?mes=${shift(-1)}`} className="btn btn-line sm">←</Link>
            <b style={{ fontSize: 18, minWidth: 170, textAlign: 'center' }}>{fmtPeriod(mes)}</b>
            <Link href={`/gestion/temporarios?mes=${shift(1)}`} className="btn btn-line sm">→</Link>
            <span className="small muted">Ocupación del mes: <b>{occ}%</b> · {nights} noches</span>
          </nav>
          <section className="card gcal-wrap">
            <div className="gcal" style={{ gridTemplateColumns: `minmax(130px, 180px) repeat(${days}, minmax(26px, 1fr))` }}>
              <div className="gcal-h" style={{ gridRow: 1, gridColumn: 1 }} />
              {dayList.map((x, i) => {
                const wd = new Date(x + 'T12:00:00Z').getUTCDay();
                return <div key={x} style={{ gridRow: 1, gridColumn: i + 2 }} className={`gcal-h${x === d ? ' hoy' : ''}${wd === 0 || wd === 6 ? ' fin' : ''}`}>{Number(x.slice(8))}<small>{'DLMMJVS'[wd]}</small></div>;
              })}
              {units.map((u, ui) => (
                <div className="gcal-row" key={u.id} style={{ display: 'contents' }}>
                  <div className="gcal-u" style={{ gridRow: ui + 2, gridColumn: 1 }}>{u.name}</div>
                  {dayList.map((x, i) => (
                    <a key={x} className={`gcal-c${x === d ? ' hoy' : ''}`} href={`/gestion/temporarios?mes=${mes}&unit=${u.id}&dia=${x}#reserva`} aria-label={`Reservar ${u.name} el ${fmtDate(x)}`} style={{ gridRow: ui + 2, gridColumn: i + 2 }} />
                  ))}
                  {bookings.filter((b) => b.unit_id === u.id).map((b) => {
                    const s = b.start < first ? 0 : daysBetween(first, b.start);
                    const e = b.end > next ? days : daysBetween(first, b.end);
                    return (
                      <Link key={b.id} href={`/gestion/temporarios?mes=${mes}&editar=${b.id}#reserva`} className={`gcal-b ch-${b.channel}${b.amount > 0 && b.paid >= b.amount ? ' paid' : ''}`}
                        style={{ gridColumn: `${s + 2} / ${e + 2}`, gridRow: ui + 2 }} title={`${b.guest} · ${fmtDate(b.start)} al ${fmtDate(b.end)}`}>
                        {b.guest}
                      </Link>
                    );
                  })}
                </div>
              ))}
            </div>
            <p className="small muted" style={{ margin: 0 }}>Tocá un día libre para cargar una reserva, o una reserva para editarla. Verde: pagada completa.</p>
          </section>
        </>
      )}

      {upcoming.length > 0 && (
        <section className="card">
          <h2>Próximas</h2>
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr><th>Huésped</th><th>Propiedad</th><th>Entrada</th><th>Salida</th><th className="num">Total</th><th className="num">Falta cobrar</th><th></th></tr></thead>
              <tbody>
                {upcoming.map((b) => (
                  <tr key={b.id}>
                    <td><b>{b.guest}</b><div className="small muted">{b.guests} {b.guests === 1 ? 'persona' : 'personas'} · {channelLabel(b.channel)}</div></td>
                    <td>{unitName(b.unit_id)}</td>
                    <td>{fmtDate(b.start)}{b.start === d && <div className="small" style={{ color: 'var(--sun-d)' }}>Entra hoy</div>}</td>
                    <td>{fmtDate(b.end)}{b.end === d && <div className="small" style={{ color: 'var(--sun-d)' }}>Sale hoy</div>}</td>
                    <td className="num">{b.amount ? money(b.amount, b.currency) : '—'}</td>
                    <td className="num">{b.amount > b.paid ? money(b.amount - b.paid, b.currency) : b.amount ? <span className="pill">Pagada</span> : '—'}</td>
                    <td><div className="ginline">
                      {b.guest_wa && <a className="btn gwa sm" target="_blank" rel="noopener" href={`https://wa.me/${b.guest_wa.replace(/\D/g, '')}?text=${encodeURIComponent(`¡Hola ${b.guest.split(' ')[0]}! Te escribo de ${biz.name} por tu reserva en ${unitName(b.unit_id)} del ${fmtDate(b.start)} al ${fmtDate(b.end)}.`)}`}>WhatsApp</a>}
                      <Link className="btn btn-line sm" href={`/gestion/temporarios?mes=${b.start.slice(0, 7)}&editar=${b.id}#reserva`}>Editar</Link>
                    </div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {units.length > 0 && (
        <section className="card" id="reserva">
          <h2>{edit ? `Editar reserva de ${edit.guest}` : 'Nueva reserva'}</h2>
          <form action={saveBooking} style={{ display: 'grid', gap: 12 }} key={edit?.id ?? `${sp.unit}-${sp.dia}-${sp.s}`}>
            {edit && <input type="hidden" name="id" value={edit.id} />}
            <input type="hidden" name="mes" value={mes} />
            <div className="f2">
              <label className="fld"><span>Propiedad</span><select className="inp" name="unit_id" defaultValue={edit?.unit_id ?? (Number(sp.unit) || units[0].id)}>{units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></label>
              <label className="fld"><span>Huésped</span><input className="inp" name="guest" defaultValue={edit?.guest ?? sp.g ?? ''} required maxLength={120} /></label>
              <label className="fld"><span>Entrada</span><input className="inp" type="date" name="start" defaultValue={edit?.start ?? sp.s ?? sp.dia ?? ''} required /></label>
              <label className="fld"><span>Salida</span><input className="inp" type="date" name="end" defaultValue={edit?.end ?? sp.e ?? (sp.dia ? addDays(sp.dia, 3) : '')} required /></label>
              <label className="fld"><span>WhatsApp del huésped</span><input className="inp" name="guest_wa" defaultValue={edit?.guest_wa ?? sp.wa ?? ''} inputMode="tel" maxLength={30} /></label>
              <label className="fld"><span>Personas</span><input className="inp" name="guests" type="number" min={1} max={50} defaultValue={edit?.guests ?? (Number(sp.n) || 2)} /></label>
              <label className="fld"><span>Total de la estadía</span><input className="inp" name="amount" inputMode="numeric" defaultValue={edit?.amount || (Number(sp.tot) || '')} /></label>
              <label className="fld"><span>Cobrado (seña o total)</span><input className="inp" name="paid" inputMode="numeric" defaultValue={edit?.paid || (Number(sp.pg) || '')} /></label>
              <label className="fld"><span>Moneda</span><select className="inp" name="currency" defaultValue={edit?.currency ?? 'ARS'}>{CURRENCIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select></label>
              <label className="fld"><span>Por dónde llegó</span><select className="inp" name="channel" defaultValue={edit?.channel ?? sp.ch ?? 'directo'}>{CHANNELS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select></label>
            </div>
            <label className="fld"><span>Notas</span><input className="inp" name="notes" defaultValue={edit?.notes ?? ''} maxLength={500} placeholder="Hora de llegada, mascotas, pedido especial…" /></label>
            <div className="row">
              <button className="btn btn-primary">{edit ? 'Guardar cambios' : 'Guardar reserva'}</button>
              {edit && <Link href={`/gestion/temporarios?mes=${mes}`} className="btn btn-line">Cancelar</Link>}
            </div>
          </form>
          {edit && <form action={deleteBooking}><input type="hidden" name="id" value={edit.id} /><input type="hidden" name="mes" value={mes} /><button className="btn btn-line sm">Borrar la reserva</button></form>}
        </section>
      )}
    </>
  );
}
