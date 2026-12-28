import Link from 'next/link';
import { db, getSetting, now } from '@/lib/server/db';
import { parseJSON, type ListingRow } from '@/lib/server/listings';
import type { Business } from '@/lib/server/auth';
import { postData } from '@/lib/server/posteo';
import { getHomeContent } from '@/lib/server/home-content';
import { postCaption } from '@/lib/posteo';
import { ZONES } from '@/lib/data';
import { regionName } from '@/lib/geo';
import { ZONE_SEO, guiaPath } from '@/lib/seo';
import { saveGuia } from '@/lib/server/actions/contenido';
import { Thumb } from '@/components/app/Thumb';
import type { Guias } from '@/lib/guias';

// Contenido para redes y para el sitio: placas de Instagram de cada propiedad y guías de barrios.
export default async function Contenido({ searchParams }: { searchParams: Promise<{ ver?: string; ok?: string }> }) {
  const sp = await searchParams;
  const ver = sp.ver === 'guias' ? 'guias' : 'placas';
  return (
    <>
      <div className="ap-head">
        <div><h1>Contenido</h1><p>Placas listas para el Instagram de InmoYa y guías de cada barrio para el sitio.</p></div>
      </div>
      <nav className="pub-tabs" aria-label="Qué ver">
        <Link href="/admin/contenido" aria-current={ver === 'placas' ? 'page' : undefined}>Placas para Instagram</Link>
        <Link href="/admin/contenido?ver=guias" aria-current={ver === 'guias' ? 'page' : undefined}>Guías de barrios</Link>
      </nav>
      {ver === 'placas' ? <Placas /> : <GuiasAdmin ok={sp.ok} />}
    </>
  );
}

type Row = ListingRow & { featured: number };

function Placas() {
  const t = now();
  const ig = getHomeContent().social.instagram || 'inmoya.arg';
  const rows = db().prepare(
    `SELECT l.*, (l.featured_until > ?) featured FROM listings l JOIN businesses b ON b.id = l.business_id
     WHERE l.status IN ('activa','reservada') AND b.status = 'activo'
     ORDER BY (l.featured_until > ?) DESC, COALESCE(l.bumped_at, l.published_at, l.created_at) DESC LIMIT 40`,
  ).all(t, t) as unknown as Row[];
  if (!rows.length) return <section className="card"><p className="muted" style={{ margin: 0 }}>Todavía no hay propiedades publicadas por negocios. Cuando haya, acá salen las placas listas para subir a @{ig}.</p></section>;
  return (
    <section className="card">
      <p className="small muted" style={{ marginTop: 0 }}>Primero las destacadas, después las más nuevas. Cada placa lleva la foto principal, el precio, los datos y @{ig}. Descargala, copiá el texto y subila.</p>
      <div className="ct-grid">
        {rows.map((l) => {
          const biz = db().prepare('SELECT * FROM businesses WHERE id = ?').get(l.business_id) as unknown as Business;
          const d = { ...postData(l, biz), bizName: 'InmoYa', bizInstagram: ig };
          const caption = `${postCaption(d)}\n\nPublica: ${biz.name}${biz.instagram ? ` (@${biz.instagram})` : ''}`;
          return (
            <article key={l.id} className="ct-item">
              <div className="row" style={{ gap: 10, flexWrap: 'nowrap' }}>
                <Thumb photo={parseJSON<string[]>(l.photos, [])[0]} zona={l.zona} />
                <div style={{ minWidth: 0 }}>
                  <b>{d.title}</b>{l.featured ? <span className="pub-tag" style={{ marginLeft: 6 }}>★ Destacada</span> : null}
                  <div className="tiny muted">{d.price} · {biz.name}</div>
                </div>
              </div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/admin/placa/${l.id}?f=feed`} alt={`Placa de ${d.title}`} loading="lazy" className="ct-prev" />
              <div className="row" style={{ gap: 6 }}>
                <a className="btn sm btn-primary" href={`/api/admin/placa/${l.id}?f=feed&dl=1`}>Bajar posteo</a>
                <a className="btn sm btn-line" href={`/api/admin/placa/${l.id}?f=historia&dl=1`}>Bajar historia</a>
              </div>
              <details><summary className="small">Texto para copiar</summary><textarea className="inp" readOnly rows={8} defaultValue={caption} /></details>
            </article>
          );
        })}
      </div>
    </section>
  );
}

function GuiasAdmin({ ok }: { ok?: string }) {
  const g = getSetting<Guias>('guias', {});
  return (
    <section className="card">
      <p className="small muted" style={{ marginTop: 0 }}>Cada zona tiene su guía pública en <b>/barrios</b> con precios del m², lo que hay cerca y las últimas propiedades. Acá podés sumar tu texto. Si lo dejás vacío, sale el texto de fábrica.</p>
      {ZONES.map((z) => (
        <form key={z.id} id={`g-${z.id}`} action={saveGuia} className="pt-item" style={{ marginBottom: 14 }}>
          <input type="hidden" name="zona" value={z.id} />
          <div className="row sb"><b>{z.name} <span className="small muted">· {regionName(z.region)}</span></b><a className="small" href={guiaPath(z.id)} target="_blank" rel="noopener noreferrer">Ver guía →</a></div>
          {ok === z.id && <div className="okmsg" role="status">Guardado.</div>}
          <label className="fld"><span>Cómo es vivir ahí</span><textarea className="inp" name="intro" rows={3} maxLength={1500} defaultValue={g[z.id]?.intro ?? ''} placeholder={ZONE_SEO[z.id]?.text} /></label>
          <label className="fld"><span>Lo mejor del barrio (uno por renglón)</span><textarea className="inp" name="puntos" rows={3} maxLength={1500} defaultValue={g[z.id]?.puntos ?? ''} placeholder={'Plazas y arbolado\nColegios cerca\nSalida rápida al centro'} /></label>
          <div><button className="btn sm btn-primary">Guardar</button></div>
        </form>
      ))}
    </section>
  );
}
