import { ogLogo } from '@/lib/server/og';

// Imagen que sale al compartir cualquier página del sitio (que no sea una propiedad o un negocio): el logo.
export async function GET() {
  return ogLogo();
}
