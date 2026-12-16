import type { Metadata } from 'next';
import { getHomeContent } from '@/lib/server/home-content';
import { resetHome, saveHome } from '@/lib/server/actions/portada';
import { ZONES } from '@/lib/data';
import { HOME_SECTIONS, homeOrder } from '@/lib/home-content';

export const metadata: Metadata = { title: 'Portada y textos' };

const F = ({ n, l, v, ph, area, max, hint }: { n: string; l: string; v?: string; ph?: string; area?: boolean; max?: number; hint?: string }) => (
  <label className="fld"><span>{l}</span>
    {area ? <textarea className="inp" name={n} defaultValue={v} placeholder={ph} maxLength={max} rows={3} /> : <input className="inp" name={n} defaultValue={v} placeholder={ph} maxLength={max} />}
    {hint && <small>{hint}</small>}
  </label>
);
const Show = ({ n, v, l }: { n: string; v: boolean; l: string }) => (
  <label className="tg"><span>{l}</span><input type="checkbox" name={n} value="1" defaultChecked={v} /></label>
);

export default async function Portada({ searchParams }: { searchParams: Promise<{ ok?: string }> }) {
  const ok = (await searchParams).ok;
  const h = getHomeContent();
  const dest = [...h.destacados.items, ...Array(Math.max(0, 6 - h.destacados.items.length)).fill(null)].slice(0, 6);
  const serv = [...h.servicios.items, ...Array(Math.max(0, 8 - h.servicios.items.length)).fill(null)].slice(0, 8);
  return (
    <>
      <div className="ap-head">
        <div><h1>Portada y textos</h1><p>Cambiá los textos de la portada, los destacados y los servicios sin tocar código. Se ve al instante.</p></div>
        <a className="btn btn-line" href="/" target="_blank" rel="noopener">Ver la portada ↗</a>
      </div>
      {ok && <div className="okmsg" role="status">{ok === 'reset' ? 'Volvió a los textos originales.' : 'Listo, la portada ya muestra los cambios.'}</div>}
      <form action={saveHome} className="pt-form">
        <section className="card">
          <h2>Arriba de todo (el mapa)</h2>
          <div className="halves">
            <F n="h_title1" l="Título, primera línea" v={h.hero.title1} max={60} />
            <F n="h_title2" l="Título, segunda línea (en color)" v={h.hero.title2} max={60} hint="Vacía para que no aparezca." />
          </div>
          <F n="h_lead" l="Bajada" v={h.hero.lead} area max={240} hint="Hoy no se muestra: la portada quedó más corta." />
          <F n="h_hello" l="Saludo de Moya" v={h.hero.hello} max={120} />
          <F n="h_hints" l="Ejemplos para tocar (uno por renglón, hasta 6)" v={h.hero.hints.join('\n')} area max={600} hint="Hoy no se muestran: la portada quedó más corta." />
        </section>

        <section className="card">
          <h2>Explorá por zona</h2>
          <p className="small">Hoy no se muestra: las zonas se eligen desde el mapa de arriba.</p>
          <div className="halves"><F n="z_title" l="Título" v={h.zonas.title} max={60} /><F n="z_sub" l="Aclaración" v={h.zonas.sub} max={160} /></div>
        </section>

        <section className="card">
          <div className="row" style={{ justifyContent: 'space-between' }}><h2>Destacados</h2><Show n="d_show" v={h.destacados.show} l="Mostrar" /></div>
          <div className="halves"><F n="d_title" l="Título" v={h.destacados.title} max={60} /><F n="d_note" l="Aclaración" v={h.destacados.note} max={160} /></div>
          <p className="small muted" style={{ margin: 0 }}>Las propiedades destacadas de verdad salen primero y se manejan en <a href="/admin/destacados">Destacados</a>. Estas tarjetas a mano completan los lugares libres (hasta 6), por ejemplo para un desarrollo que no está cargado como propiedad. Para sacar una, borrale el título.</p>
          <div className="pt-items">
            {dest.map((f, i) => (
              <fieldset key={i} className="pt-item">
                <legend>Destacado {i + 1}</legend>
                <F n={`d${i}_title`} l="Título" v={f?.title} max={80} ph="Ej: Casa quinta con pileta" />
                <div className="halves"><F n={`d${i}_kind`} l="Etiqueta" v={f?.kind} max={40} ph="Casa destacada" /><F n={`d${i}_price`} l="Precio" v={f?.price} max={40} ph="USD 265.000" /></div>
                <div className="halves">
                  <F n={`d${i}_where`} l="Dónde" v={f?.where} max={60} ph="Chacras de Coria" />
                  <label className="fld"><span>Dibujo de zona</span><select className="inp" name={`d${i}_zone`} defaultValue={f?.zone ?? 'ciudad'}>{ZONES.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}</select></label>
                </div>
                <F n={`d${i}_detail`} l="Detalle" v={f?.detail} max={120} ph="4 dormitorios · 280 m²" />
                <div className="halves"><F n={`d${i}_by`} l="Quién lo publica" v={f?.by} max={60} /><F n={`d${i}_link`} l="Link (opcional)" v={f?.link} max={300} ph="/propiedad/… o https://…" /></div>
              </fieldset>
            ))}
          </div>
        </section>

        <section className="card">
          <div className="row" style={{ justifyContent: 'space-between' }}><h2>Lo nuevo de esta semana</h2><Show n="n_show" v={h.novedades.show} l="Mostrar" /></div>
          <div className="halves"><F n="n_eyebrow" l="Volanta" v={h.novedades.eyebrow} max={40} /><F n="n_title" l="Título" v={h.novedades.title} max={80} /></div>
        </section>

        <section className="card">
          <h2>Más filas de propiedades y negocios</h2>
          <div className="halves"><F n="v_title" l="Título de Lo más visto" v={h.vistos.title} max={80} /><Show n="v_show" v={h.vistos.show} l="Mostrar" /></div>
          <div className="halves"><F n="p_title" l="Título de Mejor puntuadas" v={h.puntuados.title} max={80} /><Show n="p_show" v={h.puntuados.show} l="Mostrar" /></div>
          <div className="halves"><F n="op_title" l="Título de Opiniones de inmoya" v={h.opiniones.title} max={80} /><Show n="op_show" v={h.opiniones.show} l="Mostrar" /></div>
          <div className="halves"><F n="r_title" l="Título de Descubrí (al azar)" v={h.descubri.title} max={80} /><Show n="r_show" v={h.descubri.show} l="Mostrar" /></div>
          <div className="halves"><F n="zz_title" l="Título de Por zona" v={h.zonas2.title} max={80} /><Show n="zz_show" v={h.zonas2.show} l="Mostrar" /></div>
          <div className="halves"><F n="ii_title" l="Título de Por inmobiliaria" v={h.inmos2.title} max={80} /><Show n="ii_show" v={h.inmos2.show} l="Mostrar" /></div>
          <div className="halves"><F n="b_title" l="Título de Servicios y comercios" v={h.negocios.title} max={80} /><Show n="b_show" v={h.negocios.show} l="Mostrar" /></div>
          <div className="halves"><F n="tp_eyebrow" l="Volanta de Alquileres temporarios" v={h.temporarios.eyebrow} max={40} /><F n="tp_title" l="Título de Alquileres temporarios" v={h.temporarios.title} max={80} /></div>
          <div className="halves"><span /><Show n="tp_show" v={h.temporarios.show} l="Mostrar temporarios" /></div>
          <p className="small muted" style={{ margin: 0 }}>Los temporarios van solo en su fila (por defecto, al final de la portada): las demás filas no los muestran.</p>
          <p className="small muted" style={{ margin: 0 }}>Lo más visto aparece cuando hay al menos 4 fichas vistas en los últimos 30 días. Mejor puntuadas aparece cuando haya reseñas. Opiniones de inmoya muestra las que aprobaste en <a href="/admin/opiniones">Opiniones de inmoya</a>; si todavía no hay ninguna, sale una invitación a dejar la primera.</p>
        </section>

        <section className="card">
          <div className="row" style={{ justifyContent: 'space-between' }}><h2>Instagram de InmoYa</h2><Show n="ig_show" v={h.social.show} l="Mostrar franja en la portada" /></div>
          <F n="ig_user" l="Usuario (sale en el pie, en los mails y en la portada)" v={'@' + h.social.instagram} max={60} ph="@inmoya.arg" />
          <F n="ig_posts" l="Posteos para mostrar (opcional: pegá hasta 6 links de posteos o reels, uno por línea)" v={h.social.posts.join('\n')} area max={1000} ph="https://www.instagram.com/p/…" />
          <p className="small muted" style={{ margin: 0 }}>Los posteos se muestran con el visor de Instagram (no ocupan espacio en el sitio). Si no pegás ninguno, sale una franja con el botón para seguirlos.</p>
        </section>

        <section className="card">
          <div className="row" style={{ justifyContent: 'space-between' }}><h2>Banner Sumá lo tuyo</h2><Show n="sm_show" v={h.sumate.show} l="Mostrar" /></div>
          <div className="halves"><F n="sm_title" l="Título" v={h.sumate.title} max={90} /><F n="sm_text" l="Texto" v={h.sumate.text} max={200} /></div>
          <div className="halves"><F n="sm_ititle" l="Título 2 (inmobiliarias)" v={h.sumate.inmoTitle} max={90} /><F n="sm_itext" l="Texto 2" v={h.sumate.inmoText} max={200} /></div>
          <p className="small muted" style={{ margin: 0 }}>Los dos mensajes se van turnando solos cada 7 segundos. Botones: Tu casa (Publicá tu casa), Tu inmobiliaria, Tu comercio y Tu servicio; en el mensaje 2: Sumá tu inmobiliaria e Importar y ver planes.</p>
        </section>
        <section className="card">
          <div className="row" style={{ justifyContent: 'space-between' }}><h2>Banner Franquiciá InmoYa</h2><Show n="fq_show" v={h.franquicia.show} l="Mostrar" /></div>
          <div className="halves"><F n="fq_title" l="Título" v={h.franquicia.title} max={80} /><F n="fq_text" l="Texto" v={h.franquicia.text} max={200} /></div>
          <p className="small muted" style={{ margin: 0 }}>Lleva a la página /franquicias. Los interesados quedan en el CRM con la etiqueta &quot;franquicia&quot; y te llega un mail.</p>
        </section>

        <section className="card">
          <h2>Orden de la portada</h2>
          <p className="small muted" style={{ margin: 0 }}>Poné el número de lugar de cada fila (1 arriba de todo). El banner principal va después de la primera fila y el del medio después de la tercera.</p>
          <div className="pt-order">
            {homeOrder(h.orden.ids).map((id, i) => (
              <label key={id} className="row" style={{ gap: 10 }}>
                <input className="inp" type="number" min={1} max={9} name={`o_${id}`} defaultValue={i + 1} style={{ width: 70 }} />
                <span>{HOME_SECTIONS.find((x) => x.id === id)?.label}</span>
              </label>
            ))}
          </div>
        </section>

        <section className="card">
          <div className="row" style={{ justifyContent: 'space-between' }}><h2>Servicios <span className="small">(página /servicios)</span></h2><Show n="s_show" v={h.servicios.show} l="Mostrar" /></div>
          <div className="halves"><F n="s_eyebrow" l="Volanta" v={h.servicios.eyebrow} max={40} /><F n="s_title" l="Título" v={h.servicios.title} max={80} /></div>
          <F n="s_sub" l="Bajada" v={h.servicios.sub} max={200} />
          <p className="small muted" style={{ margin: 0 }}>Hasta 8. Para sacar uno, borrale el título.</p>
          <div className="pt-items">
            {serv.map((v, i) => (
              <fieldset key={i} className="pt-item">
                <legend>Servicio {i + 1}</legend>
                <div className="halves"><F n={`s${i}_title`} l="Título" v={v?.title} max={50} /><F n={`s${i}_cta`} l="Botón" v={v?.cta} max={30} ph="Ver más" /></div>
                <F n={`s${i}_text`} l="Texto" v={v?.text} max={140} />
                <F n={`s${i}_link`} l="Link (opcional)" v={v?.link} max={300} ph="https://… o wa.me/549…" />
              </fieldset>
            ))}
          </div>
        </section>

        <section className="card">
          <div className="row" style={{ justifyContent: 'space-between' }}><h2>Para inmobiliarias <span className="small">(página /para-inmobiliarias)</span></h2><Show n="i_show" v={h.inmos.show} l="Mostrar" /></div>
          <div className="halves"><F n="i_eyebrow" l="Volanta" v={h.inmos.eyebrow} max={40} /><F n="i_cta" l="Botón" v={h.inmos.cta} max={40} /></div>
          <F n="i_title" l="Título" v={h.inmos.title} max={120} />
          <F n="i_text" l="Texto" v={h.inmos.text} area max={500} />
          <p className="small muted" style={{ margin: 0 }}>Los precios de los planes salen solos de Planes y precios.</p>
        </section>

        <div className="pt-save"><button className="btn btn-primary">Guardar y publicar</button></div>
      </form>
      <form action={resetHome} style={{ marginTop: 8 }}><button className="btn btn-line sm">Volver a los textos originales</button></form>
    </>
  );
}
