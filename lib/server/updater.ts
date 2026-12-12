import 'server-only';

/** Lo que expone app.js (solo existe en el hosting, no en desarrollo). */
type Actualizador = {
  actualizar: (url: string, version: string) => Promise<void>;
  instalarZip?: (archivo: string, nombre: string) => Promise<void>;
  carpetaSubida?: string;
  volverAtras: () => void;
  reiniciar: () => void;
  info: () => {
    actual: Version | null;
    anterior: Version | null;
    estado: { estado: string; mensaje?: string; version?: string; fecha: number } | null;
    ocupado: boolean;
  };
};
export type Version = { tag: string; sha?: string; mensaje?: string; fecha?: string };
export type Release = { tag: string; titulo: string; notas: string; fecha: string; url: string | null };

export const REPO = process.env.UPDATE_REPO || 'pelapascual/inmoya';

export function actualizador(): Actualizador | null {
  return ((globalThis as Record<string, unknown>).__inmoyaActualizador as Actualizador) || null;
}

/** Últimas versiones publicadas en GitHub (las arma GitHub solo cada vez que se sube código). */
export async function releases(conToken = !!process.env.GITHUB_TOKEN): Promise<{ list: Release[]; error?: string }> {
  try {
    const h: Record<string, string> = { 'User-Agent': 'inmoya-actualizador', Accept: 'application/vnd.github+json' };
    if (conToken) h.Authorization = 'Bearer ' + process.env.GITHUB_TOKEN;
    const r = await fetch(`https://api.github.com/repos/${REPO}/releases?per_page=12`, { headers: h, cache: 'no-store', signal: AbortSignal.timeout(10000) });
    // Token vencido o mal copiado: se prueba sin token (alcanza si el repositorio es público).
    if (conToken && (r.status === 401 || r.status === 403)) return releases(false);
    if (!r.ok) return { list: [], error: r.status === 404 ? 'No encuentro el repositorio (¿es privado? falta GITHUB_TOKEN).' : `GitHub respondió ${r.status}.` };
    const data = (await r.json()) as { tag_name: string; name: string; body: string; published_at: string; draft: boolean; assets: { name: string; url: string; browser_download_url: string }[] }[];
    return {
      list: data
        .filter((d) => !d.draft)
        .map((d) => {
          const a = d.assets.find((x) => x.name === 'inmoya-sitio.tar.gz');
          // Con token se baja por la API (sirve para repos privados); sin token, por el link público.
          const url = a ? (conToken ? a.url : a.browser_download_url) : null;
          return { tag: d.tag_name, titulo: (d.name || d.tag_name).replace(/^v\d+ · /, ''), notas: d.body || '', fecha: d.published_at, url };
        }),
    };
  } catch (e) {
    return { list: [], error: 'No pude hablar con GitHub: ' + (e instanceof Error ? e.message : String(e)) };
  }
}

export function tagNum(t?: string | null) {
  const m = t?.match(/^v(\d+)$/);
  return m ? Number(m[1]) : 0;
}
