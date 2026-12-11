// Convierte un link pegado por la inmobiliaria en un embed externo.
// Nada se sube a nuestro almacenamiento: guardamos solo el link y el reproductor
// se carga desde la plataforma original, y recién cuando la persona toca "play".

export type MediaKind = 'youtube' | 'instagram' | 'vimeo' | 'tiktok' | 'tour360' | 'link';

export interface ParsedMedia {
  kind: MediaKind;
  label: string;
  url: string;
  embed: string | null;
  thumb: string | null;
  vertical: boolean;
  /** Links de muestra de los datos de ejemplo: no se cargan. */
  demo: boolean;
}

export function parseMedia(url: string): ParsedMedia {
  const demo = /EJEMPLO|\/000000000/.test(url);
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return { kind: 'link', label: 'Link', url, embed: null, thumb: null, vertical: false, demo };
  }
  const host = u.hostname.replace(/^www\./, '');

  if (host === 'youtu.be' || host.endsWith('youtube.com')) {
    const id = host === 'youtu.be' ? u.pathname.slice(1) : u.searchParams.get('v') || u.pathname.split('/').filter(Boolean).pop() || '';
    const short = u.pathname.startsWith('/shorts/');
    return {
      kind: 'youtube',
      label: short ? 'YouTube Short' : 'YouTube',
      url,
      // youtube-nocookie: no deja cookies de seguimiento hasta que la persona reproduce.
      embed: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`,
      thumb: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
      vertical: short,
      demo,
    };
  }
  if (host.endsWith('instagram.com')) {
    const m = u.pathname.match(/\/(p|reel|tv)\/([^/]+)/);
    return {
      kind: 'instagram',
      label: m?.[1] === 'reel' ? 'Reel de Instagram' : 'Instagram',
      url,
      embed: m ? `https://www.instagram.com/${m[1]}/${m[2]}/embed` : null,
      thumb: null,
      vertical: true,
      demo,
    };
  }
  if (host.endsWith('vimeo.com')) {
    const id = u.pathname.split('/').filter(Boolean).pop();
    return { kind: 'vimeo', label: 'Vimeo', url, embed: `https://player.vimeo.com/video/${id}?autoplay=1`, thumb: null, vertical: false, demo };
  }
  if (host.endsWith('tiktok.com')) {
    const id = u.pathname.match(/video\/(\d+)/)?.[1];
    return { kind: 'tiktok', label: 'TikTok', url, embed: id ? `https://www.tiktok.com/embed/v2/${id}` : null, thumb: null, vertical: true, demo };
  }
  if (host.endsWith('matterport.com') || host.includes('kuula') || host.includes('360')) {
    return { kind: 'tour360', label: 'Recorrido 360°', url, embed: url, thumb: null, vertical: false, demo };
  }
  return { kind: 'link', label: host, url, embed: null, thumb: null, vertical: false, demo };
}
