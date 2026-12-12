import type { Metadata } from 'next';
import { requireAdmin } from '@/lib/server/auth';
import { getSetting } from '@/lib/server/db';
import { publicProps } from '@/lib/server/listings';
import { saveGoogle, saveZoneTexts } from '@/lib/server/actions/seo';
import { landingSitemap } from '@/components/seo/LandingPage';
import { ZONES } from '@/lib/data';
import { SITE_URL, ZONE_SEO } from '@/lib/seo';

export const metadata: Metadata = { title: 'SEO' };
export const dynamic = 'force-dynamic';

export default async function Seo({ searchParams }: { searchParams: Promise<{ ok?: string }> }) {
  const sp = await searchParams;
  await requireAdmin();
  const google = getSetting<string>('seo_google', '');
  const textos = getSetting<Record<string, string>>('seo_zonas', {});
  const pages = landingSitemap();
  const conAvisos = pages.filter((p) => p.count > 0).length;
  const props = publicProps().length;
  const top = [...pages].filter((p) => p.count > 0).sort((a, b) => b.count - a.count).slice(0, 12);
  return (
    <>
      <div className="ap-head">
        <div><h1>SEO</h1><p>Para que inmoya aparezca en Google cuando alguien busca &quot;casas en venta en Godoy Cruz&quot; o &quot;alquiler de departamentos en Mendoza&quot;.</p></div>
      </div>
      {sp.ok === 'google' && <div className="okmsg" role="status">¡Listo! Guardamos el código. Esperá 5 minutos y tocá Verificar en Google Search Console.</div>}
      {sp.ok === 'textos' && <div className="okmsg" role="status">Textos de las zonas guardados.</div>}

      <div className="card">
        <h2>Qué ve Google hoy</h2>
        <ul style={{ margin: 0, paddingLeft: 20, lineHeight: 1.8 }}>
          <li><b>{pages.length}</b> páginas de búsqueda por zona, tipo y barrio ({conAvisos} con avisos). Se suman solas cuando entran avisos nuevos.</li>
          <li><b>{props}</b> fichas de propiedades reales. Las de ejemplo no se muestran a Google.</li>
          <li>Mapa del sitio: <a href="/sitemap.xml" target="_blank" rel="noopener">{SITE_URL}/sitemap.xml</a> · Reglas para buscadores: <a href="/robots.txt" target="_blank" rel="noopener">robots.txt</a> · Resumen para IA: <a href="/llms.txt" target="_blank" rel="noopener">llms.txt</a></li>
        </ul>
        {top.length > 0 && (
          <p className="muted" style={{ marginBottom: 0 }}>Páginas con más avisos: {top.map((p, i) => <span key={p.path}>{i > 0 && ' · '}<a href={p.path} target="_blank" rel="noopener">{p.path}</a> ({p.count})</span>)}</p>
        )}
      </div>

      <div className="card">
        <h2>{google ? '✓ Google Search Console conectado' : 'Conectar con Google Search Console'}</h2>
        <ol style={{ margin: 0, paddingLeft: 20, lineHeight: 1.7 }}>
          <li>Entrá a <a href="https://search.google.com/search-console" target="_blank" rel="noopener noreferrer">search.google.com/search-console</a> con tu cuenta de Google.</li>
          <li>Tocá <b>Agregar propiedad</b>, elegí <b>Prefijo de la URL</b> y escribí <code>{SITE_URL}</code>.</li>
          <li>En los métodos de verificación abrí <b>Etiqueta HTML</b>, copiá la etiqueta y pegala acá abajo. Guardá.</li>
          <li>Esperá 5 minutos y en Google tocá <b>Verificar</b>.</li>
          <li>Ya adentro, andá a <b>Sitemaps</b>, escribí <code>sitemap.xml</code> y tocá <b>Enviar</b>.</li>
        </ol>
        <form action={saveGoogle} className="upd-zip-row">
          <input className="inp" name="google" defaultValue={google} placeholder='<meta name="google-site-verification" content="...">' aria-label="Código de verificación de Google" style={{ flex: 1, minWidth: 260 }} />
          <button className="btn btn-dark">Guardar</button>
        </form>
      </div>

      <div className="card">
        <h2>Texto de cada zona</h2>
        <p className="muted" style={{ marginTop: 0 }}>Aparece en las páginas de cada zona (&quot;Vivir en Godoy Cruz&quot;). Escribirlo con tus palabras y datos del lugar ayuda mucho en Google. Si lo dejás vacío, va el texto de base.</p>
        <form action={saveZoneTexts} style={{ display: 'grid', gap: 14 }}>
          {ZONES.map((z) => (
            <label key={z.id} style={{ display: 'grid', gap: 6 }}>
              <b>{ZONE_SEO[z.id].name}</b>
              <textarea className="inp" name={'z_' + z.id} rows={3} defaultValue={textos[z.id] || ''} placeholder={ZONE_SEO[z.id].text} />
            </label>
          ))}
          <div><button className="btn btn-dark">Guardar textos</button></div>
        </form>
      </div>
    </>
  );
}
