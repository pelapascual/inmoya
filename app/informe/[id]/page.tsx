import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { db } from '@/lib/server/db';
import { PUBLIC_OFFSET, parseJSON, type ListingRow } from '@/lib/server/listings';
import { reportOk } from '@/lib/server/report';
import { daily, kpis, places, sources } from '@/lib/server/stats';
import { fmtC, zoneName } from '@/lib/data';
import { opFrom, OP_TXT } from '@/lib/temporario';
import { isTipo, tipoDef } from '@/lib/tipos';
import type { ZoneId } from '@/lib/types';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Informe de tu propiedad', robots: { index: false, follow: false } };

// Informe para el dueño: lo que pasó con su aviso (visitas, gente, consultas, de dónde la miran). Datos agregados, nunca personas.
export default async function Informe({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ t?: string; d?: string }> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const lid = Number(id);
  if (!reportOk(lid, sp.t)) notFound();
  const l = db().prepare('SELECT * FROM listings WHERE id = ?').get(lid) as ListingRow | undefined;
  if (!l) notFound();
  const b = db().prepare('SELECT name, logo, whatsapp FROM businesses WHERE id = ?').get(l.business_id) as { name: string; logo: string | null; whatsapp: string | null };
  const days = [7, 30, 90].includes(Number(sp.d)) ? Number(sp.d) : 30;
  const pid = PUBLIC_OFFSET + lid;
  const s = { prop: pid, days };
  const k = kpis(s);
  const dl = daily(s);
  const max = Math.max(1, ...dl.map((x) => x.n));
  const pl = places(s).slice(0, 5);
  const src = sources(s).slice(0, 5);
  const leads = (db().prepare('SELECT COUNT(*) n FROM leads WHERE listing_id = ? AND ts >= ?').get(lid, Date.now() - days * 864e5) as { n: number }).n;
  // Comparación: promedio de visitas de propiedades parecidas (misma operación, tipo y zona) en el mismo período.
  const peers = db().prepare(
    `SELECT COUNT(*) n, (SELECT COUNT(*) FROM events e WHERE e.type='ficha_view' AND e.ts >= ? AND e.prop_id IN (SELECT ${PUBLIC_OFFSET} + id FROM listings WHERE op = ? AND tipo = ? AND zona = ? AND status = 'activa' AND id != ?)) v
     FROM listings WHERE op = ? AND tipo = ? AND zona = ? AND status = 'activa' AND id != ?`,
  ).get(Date.now() - days * 864e5, l.op, l.tipo, l.zona, lid, l.op, l.tipo, l.zona, lid) as { n: number; v: number };
  const avg = peers.n ? Math.round(peers.v / peers.n) : null;
  const op = opFrom(l.op);
  const photo = parseJSON<string[]>(l.photos, [])[0];
  const pub = l.published_at ? Math.max(1, Math.round((Date.now() - l.published_at) / 864e5)) : null;
  const name = l.title || `${isTipo(l.tipo) ? tipoDef(l.tipo).name : l.tipo} en ${l.barrio || zoneName(l.zona as ZoneId)}`;
  const tile = (n: number | string, t: string) => <div className="inf-k"><b>{typeof n === 'number' ? n.toLocaleString('es-AR') : n}</b><span>{t}</span></div>;
  return (
    <main className="inf">
      <style>{`
        .inf{max-width:760px;margin:0 auto;padding:20px 16px 40px;font:15px/1.5 Inter,system-ui,sans-serif;color:#13212C}
        .inf h1{font:700 24px 'Space Grotesk',Inter,sans-serif;margin:6px 0 2px}.inf h2{font:700 17px 'Space Grotesk',sans-serif;margin:22px 0 8px}
        .inf-top{display:flex;gap:14px;align-items:center}.inf-top img{width:96px;height:96px;object-fit:cover;border-radius:14px}
        .inf-ks{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px}
        .inf-k{background:#fff;border-radius:14px;padding:12px 14px;box-shadow:0 1px 0 #0001}.inf-k b{display:block;font:700 26px 'Space Grotesk',sans-serif}.inf-k span{font-size:13px;color:#5b6b78}
        .inf-bars{display:flex;align-items:flex-end;gap:3px;height:110px;background:#fff;border-radius:14px;padding:12px}
        .inf-bars i{flex:1;background:#5EE0B5;border-radius:3px 3px 0 0;min-height:2px}
        .inf-li{background:#fff;border-radius:14px;padding:8px 14px}.inf-li div{display:flex;justify-content:space-between;padding:5px 0;border-bottom:1px solid #eef}
        .inf-d a{margin-right:8px}.inf-note{font-size:13px;color:#5b6b78}
        .inf-print{background:#13212C;color:#5EE0B5;border:0;border-radius:999px;padding:9px 16px;font-weight:600;cursor:pointer}
        @media print{.inf-print,.inf-d,.a11y{display:none!important}}
      `}</style>
      <div className="inf-note">Informe de {b.name} · últimos {days} días</div>
      <div className="inf-top">
        {photo && <img src={`${photo}-800.webp`} alt="" />}
        <div>
          <h1>{name}</h1>
          <div>{OP_TXT[op].short} · {l.price ? fmtC(l.price, op === 'venta' ? 'USD' : 'ARS') + OP_TXT[op].per : 'Precio a consultar'}{pub ? ` · publicada hace ${pub} días` : ''}</div>
          <div className="inf-d small"><a href={`?t=${sp.t}&d=7`}>7 días</a><a href={`?t=${sp.t}&d=30`}>30 días</a><a href={`?t=${sp.t}&d=90`}>90 días</a></div>
        </div>
      </div>
      <h2>Lo que pasó con tu aviso</h2>
      <div className="inf-ks">
        {tile(k.views, 'veces que abrieron la ficha')}
        {tile(k.people, 'personas distintas')}
        {tile(k.seen, 'veces que apareció en búsquedas')}
        {tile(k.contacts + leads, 'consultas y contactos')}
        {tile(k.favs, 'la guardaron en favoritos')}
        {tile(k.avgMs ? `${Math.max(1, Math.round(k.avgMs / 1000))} s` : '—', 'tiempo promedio mirándola')}
      </div>
      {avg != null && (
        <p>Las {peers.n} propiedades parecidas (mismo tipo, operación y zona) tuvieron en promedio <b>{avg.toLocaleString('es-AR')}</b> visitas. La tuya: <b>{k.views.toLocaleString('es-AR')}</b>{k.views >= avg ? ' 👏' : '.'}</p>
      )}
      <h2>Visitas por día</h2>
      <div className="inf-bars" aria-label="Visitas por día">{dl.map((x, i) => <i key={i} title={`${x.label}: ${x.n}`} style={{ height: `${(x.n / max) * 100}%` }} />)}</div>
      {pl.length > 0 && (<><h2>Desde dónde la miran</h2><div className="inf-li">{pl.map((x) => <div key={x.label}><span>{x.label}</span><b>{x.n}</b></div>)}</div></>)}
      {src.length > 0 && (<><h2>Cómo llegaron</h2><div className="inf-li">{src.map((x) => <div key={x.label}><span>{x.label}</span><b>{x.n}</b></div>)}</div></>)}
      <p className="inf-note">Datos de inmoya.com.ar, contados sin identificar a nadie. {l.status === 'activa' ? <a href={`/propiedad/${pid}`}>Ver el aviso publicado</a> : null}</p>
      <button type="button" className="inf-print" data-print>Imprimir o guardar PDF</button>
      <script dangerouslySetInnerHTML={{ __html: "document.querySelector('[data-print]').onclick=()=>print()" }} />
    </main>
  );
}
