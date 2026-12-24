import type { Metadata } from 'next';
import Link from 'next/link';
import { requireAdmin } from '@/lib/server/auth';
import { actividad, appStats, isTipo, TIPOS, type Item } from '@/lib/server/actividad';
import { adminDevices } from '@/lib/server/push';
import { AutoRefresh } from '@/components/app/AutoRefresh';
import { Kpi } from '@/components/app/Charts';
import { PushButton } from '@/components/pwa/PushButton';
import { SyncPush } from '@/components/pwa/SyncPush';

export const metadata: Metadata = { title: 'Lo que va pasando' };
export const dynamic = 'force-dynamic';

const BASE = '/admin/actividad';
const TZ = 'America/Argentina/Buenos_Aires';
const day = (ms: number) => new Date(ms).toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: TZ });
const hour = (ms: number) => new Date(ms).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: TZ });

export default async function Actividad({ searchParams }: { searchParams: Promise<{ tipo?: string; antes?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const tipo = isTipo(sp.tipo) ? sp.tipo : undefined;
  const before = Number(sp.antes) || undefined;
  const { items, next } = actividad({ tipo, before });
  const st = appStats();
  const mine = adminDevices();
  const href = (t?: string, antes?: number) => {
    const q = new URLSearchParams({ ...(t ? { tipo: t } : {}), ...(antes ? { antes: String(antes) } : {}) }).toString();
    return q ? `${BASE}?${q}` : BASE;
  };
  const days: [string, Item[]][] = [];
  const today = day(Date.now());
  const yesterday = day(Date.now() - 864e5);
  for (const i of items) {
    const d = day(i.ts);
    const label = d === today ? 'Hoy' : d === yesterday ? 'Ayer' : d[0].toUpperCase() + d.slice(1);
    if (days.at(-1)?.[0] === label) days.at(-1)![1].push(i);
    else days.push([label, [i]]);
  }
  return (
    <>
      <SyncPush />
      {!before && <AutoRefresh every={30000} />}
      <div className="ap-head">
        <div><h1>Lo que va pasando</h1><p>Todo lo que hace la gente en inmoya, lo más nuevo arriba. Se actualiza solo.</p></div>
        <PushButton kind="cliente" className="btn btn-line" label="Avisarme en este dispositivo" />
      </div>
      <div className="kpis">
        <Kpi k="App instalada" n={st.inst.total}><span className="small muted">{st.inst.week} esta semana · {st.inst.ios} en iPhone</span></Kpi>
        <Kpi k="Con notificaciones activadas" n={st.push.total}><span className="small muted">{st.push.week} esta semana</span></Kpi>
        <Kpi k="Te avisan a vos en" n={mine}><span className="small muted">{mine === 1 ? 'dispositivo' : 'dispositivos'}, además del mail</span></Kpi>
      </div>
      <p className="tiny muted" style={{ margin: 0 }}>Son dispositivos, no personas. En iPhone la app se cuenta la primera vez que la abren. No se puede saber quién la desinstaló.</p>
      <div className="row" aria-label="Qué ver">
        <Link href={BASE} className="chip" aria-pressed={!tipo} style={{ textDecoration: 'none' }}>Todo</Link>
        {TIPOS.map((t) => <Link key={t.id} href={href(t.id)} className="chip" aria-pressed={tipo === t.id} style={{ textDecoration: 'none' }}>{t.icon} {t.label}</Link>)}
      </div>
      {!items.length && <div className="card empty"><strong>Todavía no hay nada</strong><span>Cuando pase algo, aparece acá.</span></div>}
      {days.map(([d, list]) => (
        <section className="card" key={d}>
          <h2>{d}</h2>
          <ul className="act-list">
            {list.map((i, n) => (
              <li key={`${i.tipo}-${i.ts}-${n}`}>
                <span className="act-ic" aria-hidden="true">{TIPOS.find((t) => t.id === i.tipo)!.icon}</span>
                <div>
                  <b>{i.href ? <Link href={i.href}>{i.title}</Link> : i.title}</b>
                  {i.text && <div className="small act-tx">{i.text}</div>}
                  {i.contact && <div className="small muted">{i.contact}</div>}
                </div>
                <time className="small muted" dateTime={new Date(i.ts).toISOString()}>{hour(i.ts)}</time>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {(before || next) && (
        <div className="row">
          {before && <Link className="btn btn-line" href={href(tipo)}>Volver a lo último</Link>}
          {next && <Link className="btn btn-line" href={href(tipo, next)}>Ver más viejo</Link>}
        </div>
      )}
    </>
  );
}
