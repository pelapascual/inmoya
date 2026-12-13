import { IconInstagram } from './Icons';

// Los posteos que la inmobiliaria eligió, embebidos desde Instagram. Cada uno carga recién cuando aparece en pantalla.
export function IgPosts({ posts, handle }: { posts: string[]; handle?: string | null }) {
  const list = posts
    .map((u) => u.match(/^https:\/\/www\.instagram\.com\/(p|reel|tv)\/([\w-]+)\/$/))
    .filter((m): m is RegExpMatchArray => !!m);
  if (!list.length) return null;
  return (
    <section className="ig-posts" aria-label="Posteos de Instagram">
      <h2 className="ig-posts-h">
        <IconInstagram size={20} /> {handle ? <a href={`https://www.instagram.com/${handle}/`} target="_blank" rel="noopener noreferrer" data-track="instagram">@{handle}</a> : 'En Instagram'}
      </h2>
      <div className="ig-posts-grid">
        {list.map((m) => (
          <iframe key={m[2]} src={`https://www.instagram.com/${m[1]}/${m[2]}/embed`} title="Posteo de Instagram" loading="lazy" allowFullScreen />
        ))}
      </div>
    </section>
  );
}
