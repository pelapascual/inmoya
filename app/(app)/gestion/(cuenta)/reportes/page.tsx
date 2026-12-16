import Link from 'next/link';
import { db } from '@/lib/server/db';
import { requireGestion, type GPerson } from '@/lib/server/gestion';
import { gconf } from '@/lib/server/portal';
import { reportPeople, reportToken, reportUrl, type ReportKind } from '@/lib/server/reports';
import { saveReportAuto, sendReportMail } from '@/lib/server/actions/gestion';
import { WaButton } from '@/components/gestion/Wa';
import { CopyLink } from '@/components/gestion/CopyLink';
import { addMonths, fmtPeriod, today } from '@/lib/gestion';

export const metadata = { title: 'Reportes del mes' };

const OK: Record<string, [string, string]> = {
  mail: ['okmsg', 'Listo, se lo mandamos por mail.'],
  'mail-mal': ['err', 'No se pudo mandar: revisá que tenga mail cargado (y que el envío de mails esté configurado).'],
  auto: ['okmsg', 'Guardamos el envío automático.'],
};

export default async function Reportes({ searchParams }: { searchParams: Promise<{ mes?: string; ok?: string }> }) {
  const sp = await searchParams;
  const { biz } = await requireGestion();
  const cur = today().slice(0, 7);
  const prev = addMonths(cur + '-01', -1).slice(0, 7);
  const period = /^\d{4}-\d{2}$/.test(sp.mes ?? '') ? sp.mes! : prev;
  const shift = (n: number) => addMonths(period + '-01', n).slice(0, 7);
  const { owners, tenants } = reportPeople(biz.id, period);
  const conf = gconf(biz);
  const mes = fmtPeriod(period).toLowerCase();
  const sent = (kind: ReportKind, id: number) => db().prepare('SELECT sent_at, seen_at FROM g_reports WHERE business_id = ? AND kind = ? AND person_id = ? AND period = ?').get(biz.id, kind, id, period) as { sent_at: number | null; seen_at: number | null } | undefined;
  const back = `/gestion/reportes?mes=${period}`;
  const table = (kind: ReportKind, people: GPerson[]) => (
    <div className="tbl-wrap">
      <table className="tbl">
        <thead><tr><th>{kind === 'propietario' ? 'Propietario' : 'Inquilino'}</th><th>Link del reporte</th><th>Mandar</th></tr></thead>
        <tbody>
          {people.map((p) => {
            const token = reportToken(biz.id, kind, p.id, period);
            const url = reportUrl(token);
            const st = sent(kind, p.id);
            return (
              <tr key={p.id}>
                <td><Link href={`/gestion/personas/${p.id}`}><b>{p.name}</b></Link>{st?.sent_at ? <div className="small muted">Mandado el {new Date(st.sent_at).toLocaleDateString('es-AR')}</div> : null}{st?.seen_at ? <div className="small muted">Lo abrió el {new Date(st.seen_at).toLocaleDateString('es-AR')}</div> : null}</td>
                <td><div className="glink"><a href={`/gestion/reporte/${token}`} target="_blank" className="btn btn-line sm">Ver y PDF</a><CopyLink url={url} /></div></td>
                <td>
                  <div className="ginline">
                    <WaButton person={p.id} phone={p.whatsapp} kind="reporte" back={back} text={`Hola ${p.name.split(' ')[0]}, te paso el reporte de ${mes} con los ingresos y egresos${kind === 'propietario' ? ' de tus propiedades' : ' de tu alquiler'}: ${url}\n${biz.name}`} />
                    {p.email ? <form action={sendReportMail}><input type="hidden" name="kind" value={kind} /><input type="hidden" name="person" value={p.id} /><input type="hidden" name="mes" value={period} /><button className="btn btn-line sm">Mail</button></form> : <span className="small muted">Sin mail</span>}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
  return (
    <>
      <div className="ap-head"><div><h1>Reportes del mes</h1><p>Ingresos y egresos de cada mes, con tu logo y el de inmoya, para mandarle a cada propietario e inquilino. Es un link que se ve en el celu y se descarga en PDF.</p></div></div>
      {sp.ok && OK[sp.ok] && <div className={OK[sp.ok][0]} role="status">{OK[sp.ok][1]}</div>}
      <nav className="row" aria-label="Mes" style={{ alignItems: 'center' }}>
        <Link href={`/gestion/reportes?mes=${shift(-1)}`} className="btn btn-line sm">← {fmtPeriod(shift(-1))}</Link>
        <b style={{ fontSize: 18 }}>{fmtPeriod(period)}</b>
        {period < cur && <Link href={`/gestion/reportes?mes=${shift(1)}`} className="btn btn-line sm">{fmtPeriod(shift(1))} →</Link>}
      </nav>
      <section className="card">
        <h2>Propietarios</h2>
        {owners.length ? table('propietario', owners) : <p className="small muted" style={{ margin: 0 }}>Todavía no hay propietarios con propiedades.</p>}
      </section>
      <section className="card">
        <h2>Inquilinos</h2>
        {tenants.length ? table('inquilino', tenants) : <p className="small muted" style={{ margin: 0 }}>No hay inquilinos con contrato en {mes}.</p>}
      </section>
      <section className="card">
        <h2>Envío automático</h2>
        <form action={saveReportAuto} className="ginline" style={{ gap: 10 }}>
          <input type="hidden" name="mes" value={period} />
          <label className="row" style={{ alignItems: 'center', gap: 8 }}><input type="checkbox" name="rep_auto" defaultChecked={!!conf.rep_auto} /> Mandar solo por mail el reporte del mes anterior, el día</label>
          <input className="inp" name="rep_day" type="number" min={1} max={28} defaultValue={conf.rep_day ?? 5} style={{ width: 80 }} aria-label="Día del mes" />
          <span>de cada mes, a todos los que tienen mail.</span>
          <button className="btn btn-line sm">Guardar</button>
        </form>
        {conf.rep_last && <p className="small muted" style={{ margin: 0 }}>Último envío automático: reporte de {fmtPeriod(conf.rep_last).toLowerCase()}.</p>}
      </section>
    </>
  );
}
