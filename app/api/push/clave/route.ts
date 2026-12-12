import { vapidPublic } from '@/lib/server/push';
export const dynamic = 'force-dynamic';
export function GET() {
  return Response.json({ key: vapidPublic() }, { headers: { 'Cache-Control': 'no-store' } });
}
