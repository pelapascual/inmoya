import Link from 'next/link';
import { requireBusiness } from '@/lib/server/auth';
import { db } from '@/lib/server/db';
import { parseJSON } from '@/lib/server/listings';
import { parseMedia } from '@/lib/media';
import type { MediaLink } from '@/lib/types';
import { abs } from '@/lib/seo';
import { CopyButton } from '@/components/app/CopyButton';
import { IgPostsForm } from '@/components/app/IgPostsForm';

export default async function Redes() {
  const { biz } = await requireBusiness();
  const rows = db().prepare('SELECT id, title, tipo, barrio, media, instagram FROM listings WHERE business_id = ? ORDER BY updated_at DESC').all(biz.id) as {
    id: number; title: string | null; tipo: string; barrio: string | null; media: string; instagram: string | null;
  }[];
  const withMedia = rows.filter((r) => parseJSON<MediaLink[]>(r.media, []).length || r.instagram);
  const without = rows.filter((r) => !parseJSON<MediaLink[]>(r.media, []).length && !r.instagram);
  const bio = abs(`/bio/${biz.slug}`);
  return (
    <>
      <div className="ap-head"><div><h1>Instagram y videos</h1><p>Todo se reproduce desde Instagram, YouTube o TikTok: no ocupa espacio y carga solo cuando el interesado toca play.</p></div></div>
      <section className="card">
        <div className="row sb">
          <div className="row">
            <div className="av" style={{ background: 'linear-gradient(45deg,#F9CE34,#EE2A7B,#6228D7)', color: '#fff' }}>IG</div>
            <div>{biz.instagram ? <><b>@{biz.instagram}</b><br /><span className="small muted">Aparece en tus fichas y en tu página</span></> : <><b>Sin Instagram vinculado</b><br /><span className="small muted">Cargalo en Mi negocio</span></>}</div>
          </div>
          <Link href="/panel/negocio" className="btn sm btn-line">{biz.instagram ? 'Cambiar' : 'Vincular'}</Link>
        </div>
        <p className="small muted" style={{ margin: 0 }}>Publicar automáticamente en Instagram requiere conectar la app oficial de Meta: lo activamos cuando el portal esté en marcha. Mientras tanto, cada propiedad tiene su botón <b>Posteo</b> que arma la imagen con tu marca y el texto con hashtags.</p>
      </section>
      <section className="card">
        <h2>Tu link para la bio</h2>
        <p className="small muted" style={{ margin: 0 }}>Una página con tu logo, tu WhatsApp y todas tus propiedades, pensada para el celu. Pegala en Instagram en <b>Editar perfil → Enlaces</b>: cada posteo puede decir “link en la bio” y la gente te escribe directo.</p>
        <div className="row" style={{ flexWrap: 'wrap' }}>
          <code className="pst-url">{bio.replace(/^https?:\/\//, '')}</code>
          <CopyButton text={bio} label="Copiar link" />
          <a className="btn sm btn-line" href={bio} target="_blank" rel="noopener">Ver cómo queda</a>
        </div>
      </section>
      <IgPostsForm posts={parseJSON<{ igPosts?: string[] }>(biz.settings, {}).igPosts ?? []} />
      <div className="halves">
        <section className="card">
          <h2>Crear posteos</h2>
          <p className="small muted" style={{ margin: 0 }}>Elegí una propiedad y te armamos la imagen (posteo o historia) y el texto.</p>
          {rows.slice(0, 12).map((r) => (
            <div className="mrow" key={r.id}>
              <span className="u" style={{ color: 'var(--text)' }}>{r.title || `${r.tipo} ${r.barrio ?? ''}`}</span>
              <Link href={`/panel/propiedades/${r.id}/posteo`} className="btn sm btn-mint">Crear posteo</Link>
            </div>
          ))}
          {!rows.length && <p className="small muted" style={{ margin: 0 }}>Cargá una propiedad y volvé.</p>}
        </section>
        <section className="card">
          <h2>Propiedades con video o posteo</h2>
          {!withMedia.length && <p className="small muted" style={{ margin: 0 }}>Todavía ninguna. Las fichas con video reciben más consultas.</p>}
          {withMedia.map((r) => (
            <div className="mrow" key={r.id}>
              <span className="u" style={{ color: 'var(--text)' }}>{r.title || `${r.tipo} ${r.barrio ?? ''}`}</span>
              {parseJSON<MediaLink[]>(r.media, []).map((m, i) => <span key={i} className="pill n">{parseMedia(m.url).label}</span>)}
              {r.instagram && <span className="pill n">Posteo</span>}
              <Link href={`/panel/propiedades/${r.id}`} className="btn sm btn-line">Editar</Link>
            </div>
          ))}
        </section>
        <section className="card">
          <h2>Sumales video</h2>
          {!without.length && <p className="small muted" style={{ margin: 0 }}>¡Todas tienen! 🎉</p>}
          {without.slice(0, 12).map((r) => (
            <div className="mrow" key={r.id}>
              <span className="u" style={{ color: 'var(--text)' }}>{r.title || `${r.tipo} ${r.barrio ?? ''}`}</span>
              <Link href={`/panel/propiedades/${r.id}`} className="btn sm btn-mint">Pegar link</Link>
            </div>
          ))}
        </section>
      </div>
    </>
  );
}
