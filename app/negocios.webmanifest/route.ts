import { businessManifest } from '@/lib/pwa';

export const dynamic = 'force-static';

export function GET() {
  return new Response(JSON.stringify(businessManifest), {
    headers: { 'content-type': 'application/manifest+json', 'cache-control': 'public, max-age=3600' },
  });
}
