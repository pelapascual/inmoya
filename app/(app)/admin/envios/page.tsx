import type { Metadata } from 'next';
import Link from 'next/link';
import { db } from '@/lib/server/db';
import { requireAdmin } from '@/lib/server/auth';
import { mailReady, mailUser } from '@/lib/server/mail';
import {
  GROUPS, NO_ZONE, audienceSummary, campaignRecipients, getCampaign, groupLabel, kick, listCampaigns, optoutCount, paceCfg, parseAudience,
  previewHtml, recipients, running, type Campaign,
} from '@/lib/server/campaigns';
import { envioEstado, envioGuardar, envioMandar, envioPrueba, envioReAlta, envioRitmo } from '@/lib/server/actions/envios';
import { ZONES } from '@/lib/data';
import { Kpi } from '@/components/app/Charts';
import { AutoRefresh } from '@/components/app/AutoRefresh';

export const metadata: Metadata = { title: 'Mails a usuarios' };
export const dynamic = 'force-dynamic';

const BASE = '/admin/envios';
const STATUS: Record<Campaign['status'], [string, string]> = {
  borrador: ['Borrador', 'blue'], enviando: ['Enviando', 'warn'], pausada: ['En pausa', 'warn'], enviada: ['Enviado', 'ok'], cancelada: ['Cancelado', 'dark'],
};
const ERR: Record<string, string> = {
  faltan: 'Faltan el asunto, el título o el texto.',
  confirmar: 'Tildá la confirmación para mandarlo.',
  smtp: 'Los mails todavía no salen: falta cargar SMTP_PASS en la aplicación de cPanel (mirá la sección Mails).',
  prueba: 'No se pudo mandar la prueba. Mirá el registro en la sección Mails.',
  vacio: 'Con esos filtros no hay nadie a quien mandarle.',
};
const fecha = (ms: number | null) => ms ? new Date(ms).toLocaleString('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'America/Argentina/Buenos_Aires' }) : '';
const audText = (s: string) => {
  const a = parseAudience(s);
  return `${a.groups.length === GROUPS.length ? 'Todos' : a.groups.map(groupLabel).join(', ') || 'Nadie'}${a.zonas.length ? ' · ' + a.zonas.map((z) => ZONES.find((x) => x.id === z)?.name ?? z).join(', ') : ''}`;
};

type SP = { id?: string; nuevo?: string; editar?: string; ver?: string; e?: string; ok?: string; prueba?: string; arranco?: string };

export default async function Envios({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const u = await requireAdmin();
  const ready = mailReady();
  const c = sp.id ? getCampaign(Number(sp.id)) : undefined;
  if (c?.status === 'enviando' && !running()) kick();
  const editing = sp.nuevo === '1' || (c?.status === 'borrador' && sp.editar === '1');

  return (
    <>
      <div className="ap-head">
        <div><h1>Mails a usuarios</h1><p>Escribí un mail y mandalo a todos o a un grupo: inmobiliarias, comercios, gente que busca, por zona. Sale en tandas, cada mail trae su link de baja y queda todo en el historial.</p></div>
        {!editing && <Link className="btn btn-primary" href={`${BASE}?nuevo=1`}>Nuevo mail</Link>}
      </div>
      {sp.e && ERR[sp.e] && <div className="err" role="alert">{ERR[sp.e]}</div>}
      {sp.prueba && <div className="okmsg" role="status">Prueba enviada a {sp.prueba}. Revisá la bandeja (y por las dudas, spam).</div>}
      {sp.arranco && <div className="okmsg" role="status">¡Arrancó! Se van a mandar {sp.arranco} mails de a poco. Podés cerrar esta página.</div>}
      {sp.ok === 'ritmo' && <div className="okmsg" role="status">Guardado.</div>}
      {sp.ok === 'realta' && <div className="okmsg" role="status">Listo, vuelve a recibir los mails.</div>}
      {!ready && <div className="notice wm-notice">Los mails todavía no salen: falta cargar SMTP_PASS en la aplicación de cPanel (mirá <Link href="/admin/mails">Mails</Link>). Podés escribir y dejar todo listo igual.</div>}

      {editing ? <Editor c={sp.nuevo === '1' ? undefined : c} /> : c ? <Detail c={c} email={u.email} ready={ready} /> : sp.ver === 'bajas' ? <Bajas /> : <List />}
    </>
  );
}

function Editor({ c }: { c?: Campaign }) {
  const a = c ? parseAudience(c.audience) : { groups: ['inmobiliaria', 'particular', 'comercio', 'servicios'], zonas: [] as string[] };
  const counts = Object.fromEntries(GROUPS.map((g) => [g.id, recipients({ groups: [g.id], zonas: [] }).length]));
  return (
    <form action={envioGuardar} className="card" style={{ display: 'grid', gap: 14, maxWidth: 760 }}>
      {c && <input type="hidden" name="id" value={c.id} />}
      <h2 style={{ margin: 0 }}>{c ? 'Editar mail' : 'Nuevo mail'}</h2>
      <label className="fld"><span>Asunto</span><input className="inp" name="subject" required maxLength={150} defaultValue={c?.subject} placeholder="Ej: Novedades de inmoya para tu inmobiliaria" /><small>Lo que se ve en la bandeja de entrada.</small></label>
      <label className="fld"><span>Título</span><input className="inp" name="title" required maxLength={120} defaultValue={c?.title} placeholder="Ej: Hola {nombre}, sumamos algo nuevo" /></label>
      <label className="fld"><span>Texto</span><textarea className="inp" name="body" required rows={9} maxLength={6000} defaultValue={c?.body} placeholder={'Escribilo como un mail común. Los renglones se respetan.\n\nPodés poner {nombre} y se cambia por el nombre de cada uno (a los negocios, el nombre del negocio). Si alguien no tiene nombre, se saca.'} /></label>
      <div className="two">
        <label className="fld"><span>Botón (opcional)</span><input className="inp" name="button_label" maxLength={40} defaultValue={c?.button_label ?? ''} placeholder="Ej: Ver las novedades" /></label>
        <label className="fld"><span>El botón abre</span><input className="inp" name="button_url" maxLength={400} defaultValue={c?.button_url ?? ''} placeholder="/panel o https://…" /></label>
      </div>
      <fieldset className="pt-item" style={{ display: 'grid', gap: 10 }}>
        <legend>A quién</legend>
        <div style={{ display: 'grid', gap: 6 }}>
          {GROUPS.map((g) => (
            <label key={g.id} className="small" style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
              <input type="checkbox" name="groups" value={g.id} defaultChecked={a.groups.includes(g.id)} style={{ marginTop: 3, flex: 'none' }} />
              <span><b>{g.label}</b> <span className="muted">· {counts[g.id]} con mail · {g.hint}</span></span>
            </label>
          ))}
        </div>
        <small className="muted">Los propietarios e inquilinos de Gestión son la cartera de cada inmobiliaria: usalo solo para avisos del servicio (por ejemplo, la app del inquilino), no para publicidad.</small>
        <div className="chips">{ZONES.map((z) => <label key={z.id}><input type="checkbox" name="zonas" value={z.id} defaultChecked={a.zonas.includes(z.id)} /><span>{z.name}</span></label>)}</div>
        <small className="muted">Sin zonas = todas. La zona sale de las zonas del negocio, de lo que buscó cada persona o de la propiedad que administra o alquila. {NO_ZONE.map(groupLabel).join(' y ')} no tienen zona: si elegís zonas, quedan afuera.</small>
      </fieldset>
      <div className="row" style={{ gap: 10 }}>
        <button className="btn btn-primary">Guardar y ver cómo queda</button>
        <Link className="btn btn-line" href={c ? `${BASE}?id=${c.id}` : BASE}>Cancelar</Link>
      </div>
      <p className="tiny muted" style={{ margin: 0 }}>Todavía no se manda nada: en el paso siguiente ves el mail, cuántos lo reciben y te podés mandar una prueba.</p>
    </form>
  );
}

function Detail({ c, email, ready }: { c: Campaign; email: string; ready: boolean }) {
  const a = parseAudience(c.audience);
  const draft = c.status === 'borrador';
  const sum = draft ? audienceSummary(a) : null;
  const first = draft ? sum!.sample[0] : campaignRecipients(c.id, undefined, 1)[0];
  const html = previewHtml(c, first ?? { email, name: 'Juan' });
  const done = c.sent + c.failed + c.skipped;
  const left = Math.max(0, c.targets - done);
  const pace = paceCfg().porHora;
  const errs = draft ? [] : campaignRecipients(c.id, 'error', 50);
  return (
    <>
      {(c.status === 'enviando') && <AutoRefresh every={10000} />}
      <p className="small"><Link href={BASE}>← Todos los mails</Link></p>
      <div className="two">
        <section className="card" style={{ display: 'grid', gap: 12, alignContent: 'start' }}>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <h2 style={{ margin: 0 }}>{c.subject}</h2>
            <span className={'badge ' + STATUS[c.status][1]}>{STATUS[c.status][0]}</span>
          </div>
          <p className="small muted" style={{ margin: 0 }}>Para: {audText(c.audience)}{c.author ? ` · lo armó ${c.author}` : ''} · {fecha(c.created_at)}</p>

          {draft && sum && (
            <>
              <div className="kpis">
                <Kpi k="Lo reciben" n={sum.total} />
                <Kpi k="Dados de baja" n={sum.bajas}><span className="small muted">no les llega</span></Kpi>
                <Kpi k="Tarda más o menos" n={sum.total ? dur(sum.total / pace) : '—'}><span className="small muted">a {pace} por hora</span></Kpi>
              </div>
              {Object.keys(sum.per).length > 0 && (
                <ul className="small" style={{ margin: 0, paddingLeft: 18, lineHeight: 1.7 }}>
                  {GROUPS.filter((g) => sum.per[g.id]).map((g) => <li key={g.id}>{g.label}: <b>{sum.per[g.id]}</b></li>)}
                </ul>
              )}
              {sum.sample.length > 0 && <p className="tiny muted" style={{ margin: 0 }}>Por ejemplo: {sum.sample.slice(0, 6).map((r) => r.email).join(', ')}{sum.total > 6 ? '…' : ''}</p>}
              <form action={envioPrueba} className="row" style={{ gap: 8 }}>
                <input type="hidden" name="id" value={c.id} />
                <input className="inp" type="email" name="to" defaultValue={email} aria-label="Mandar la prueba a" style={{ maxWidth: 280 }} />
                <button className="btn btn-line" disabled={!ready}>Mandarme una prueba</button>
              </form>
              <form action={envioMandar} className="row" style={{ gap: 10, justifyContent: 'space-between' }}>
                <input type="hidden" name="id" value={c.id} />
                <label className="row small" style={{ gap: 6 }}><input type="checkbox" name="confirm" value="1" /> Confirmo, mandarlo a {sum.total} {sum.total === 1 ? 'persona' : 'personas'}</label>
                <button className="btn btn-primary" disabled={!ready || !sum.total}>Mandar</button>
              </form>
              <div className="row" style={{ gap: 8 }}>
                <Link className="btn sm btn-line" href={`${BASE}?id=${c.id}&editar=1`}>Editar</Link>
                <form action={envioEstado}><input type="hidden" name="id" value={c.id} /><button className="btn sm btn-line" name="a" value="borrar">Borrar borrador</button></form>
              </div>
            </>
          )}

          {!draft && (
            <>
              <div className="kpis">
                <Kpi k="Enviados" n={c.sent}><span className="small muted">de {c.targets}</span></Kpi>
                <Kpi k="Faltan" n={c.status === 'cancelada' ? 0 : left}>{left > 0 && c.status === 'enviando' && <span className="small muted">≈ {dur(left / pace)}</span>}</Kpi>
                <Kpi k="Con error" n={c.failed} />
                <Kpi k="Se dieron de baja antes" n={c.skipped} />
              </div>
              <div className="bar" aria-hidden style={{ height: 8, background: 'var(--line, #e5e7eb)', borderRadius: 99, overflow: 'hidden' }}>
                <div style={{ width: `${c.targets ? Math.round((done / c.targets) * 100) : 100}%`, height: '100%', background: '#5ee0b5' }} />
              </div>
              <p className="tiny muted" style={{ margin: 0 }}>
                {c.started_at ? `Arrancó ${fecha(c.started_at)}` : ''}{c.finished_at ? ` · terminó ${fecha(c.finished_at)}` : ''}
                {c.status === 'enviando' ? ` · sale de a uno, ${pace} por hora, para no pasarse del límite del hosting.` : ''}
              </p>
              {(c.status === 'enviando' || c.status === 'pausada') && (
                <form action={envioEstado} className="row" style={{ gap: 8 }}>
                  <input type="hidden" name="id" value={c.id} />
                  {c.status === 'enviando' ? <button className="btn btn-line" name="a" value="pausar">Pausar</button> : <button className="btn btn-primary" name="a" value="seguir">Seguir mandando</button>}
                  <button className="btn btn-line" name="a" value="cancelar">Cancelar lo que falta</button>
                </form>
              )}
              {errs.length > 0 && (
                <details>
                  <summary className="small">Ver los {c.failed} con error</summary>
                  <ul className="tiny" style={{ paddingLeft: 18 }}>{errs.map((r) => <li key={r.email}>{r.email}: {r.error}</li>)}</ul>
                </details>
              )}
            </>
          )}
        </section>
        <section className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <p className="tiny muted" style={{ margin: 0, padding: '10px 14px' }}>Así se ve{first?.email ? ` (para ${first.email})` : ''}. Sale desde {mailUser()}.</p>
          <iframe title="Vista previa del mail" srcDoc={html} sandbox="" style={{ width: '100%', height: 720, border: 0, display: 'block' }} />
        </section>
      </div>
    </>
  );
}

function dur(h: number) {
  if (h < 1 / 60) return '1 min';
  if (h < 1) return `${Math.ceil(h * 60)} min`;
  if (h < 24) return `${Math.round(h * 10) / 10} h`.replace('.', ',');
  return `${Math.round((h / 24) * 10) / 10} días`.replace('.', ',');
}

function Tabs({ v }: { v: 'lista' | 'bajas' }) {
  return (
    <div className="row" role="tablist" aria-label="Secciones">
      <a href={BASE} className="chip" aria-pressed={v === 'lista'} style={{ textDecoration: 'none' }}>Mails mandados</a>
      <a href={`${BASE}?ver=bajas`} className="chip" aria-pressed={v === 'bajas'} style={{ textDecoration: 'none' }}>Bajas ({optoutCount()})</a>
    </div>
  );
}

function List() {
  const list = listCampaigns(60);
  const pace = paceCfg().porHora;
  if (list.some((x) => x.status === 'enviando') && !running()) kick();
  return (
    <>
      <Tabs v="lista" />
      <section className="card">
        {!list.length && <p className="muted" style={{ margin: 0 }}>Todavía no mandaste ninguno. Tocá <b>Nuevo mail</b> para arrancar.</p>}
        {list.length > 0 && <div className="tbl-wrap"><table className="tbl">
          <thead><tr><th>Mail</th><th>Para</th><th>Enviados</th><th>Estado</th></tr></thead>
          <tbody>{list.map((x) => (
            <tr key={x.id}>
              <td><Link href={`${BASE}?id=${x.id}`}><b>{x.subject}</b></Link><div className="tiny muted">{fecha(x.started_at ?? x.created_at)}{x.author ? ` · ${x.author}` : ''}</div></td>
              <td className="small">{audText(x.audience)}</td>
              <td>{x.status === 'borrador' ? '—' : `${x.sent} de ${x.targets}`}{x.failed ? <div className="tiny muted">{x.failed} con error</div> : null}</td>
              <td><span className={'badge ' + STATUS[x.status][1]}>{STATUS[x.status][0]}</span></td>
            </tr>
          ))}</tbody>
        </table></div>}
      </section>
      <section className="card">
        <h2 style={{ marginTop: 0 }}>Ritmo de envío</h2>
        <form action={envioRitmo} className="row" style={{ gap: 8 }}>
          <label className="row small" style={{ gap: 6 }}>Mandar hasta <input className="inp" type="number" name="porHora" min={10} max={2000} defaultValue={pace} style={{ width: 90 }} /> mails por hora</label>
          <button className="btn btn-line">Guardar</button>
        </form>
        <p className="tiny muted" style={{ marginBottom: 0 }}>Los hostings con cPanel suelen permitir entre 100 y 500 mails por hora por casilla. Si te pasás, los mails rebotan o van a spam: mejor ir despacio. Los avisos automáticos (pagos, alertas) también cuentan.</p>
      </section>
    </>
  );
}

function Bajas() {
  const rows = db().prepare('SELECT email, ts, source FROM mail_optout ORDER BY ts DESC LIMIT 300').all() as { email: string; ts: number; source: string | null }[];
  return (
    <>
      <Tabs v="bajas" />
      <section className="card">
        <p className="small" style={{ marginTop: 0 }}>Quienes tocaron <b>“No quiero recibir más estos mails”</b>. No les llega ningún mail de acá ni el resumen semanal; los avisos de su cuenta (pagos, consultas, alertas) siguen igual. Si alguien te pide volver, sumalo de nuevo.</p>
        {!rows.length && <p className="muted" style={{ margin: 0 }}>Nadie se dio de baja.</p>}
        {rows.length > 0 && <div className="tbl-wrap"><table className="tbl">
          <thead><tr><th>Mail</th><th>Desde</th><th></th></tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.email}>
              <td>{r.email}</td><td className="small">{fecha(r.ts)}</td>
              <td><form action={envioReAlta}><input type="hidden" name="email" value={r.email} /><button className="btn sm btn-line">Volver a sumar</button></form></td>
            </tr>
          ))}</tbody>
        </table></div>}
      </section>
    </>
  );
}
