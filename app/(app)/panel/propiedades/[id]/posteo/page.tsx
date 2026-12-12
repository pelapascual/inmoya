import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PostStudio } from '@/components/app/PostStudio';
import { requireBusiness } from '@/lib/server/auth';
import { db } from '@/lib/server/db';
import { parseJSON, type ListingRow } from '@/lib/server/listings';
import { postData } from '@/lib/server/posteo';
import { POST_COLORS, isHex, postCaption } from '@/lib/posteo';
import { abs } from '@/lib/seo';

export const metadata = { title: 'Crear posteo' };

export default async function CrearPosteo({ params }: { params: Promise<{ id: string }> }) {
  const { biz } = await requireBusiness();
  const l = db().prepare('SELECT * FROM listings WHERE id = ? AND business_id = ?').get(Number((await params).id), biz.id) as ListingRow | undefined;
  if (!l) notFound();
  const d = postData(l, biz);
  const s = parseJSON<{ igColor?: string }>(biz.settings, {});
  const bioUrl = abs(`/bio/${biz.slug}`);
  return (
    <>
      <div className="ap-head">
        <div>
          <Link href={`/panel/propiedades/${l.id}`} className="small">← {d.title}</Link>
          <h1>Crear posteo para Instagram</h1>
          <p>La imagen sale con tu marca y en el tamaño justo. Descargala o, desde el celu, compartila directo a Instagram, y pegá el texto que ya viene armado.</p>
        </div>
      </div>
      <PostStudio id={l.id} photos={parseJSON<string[]>(l.photos, [])} color={isHex(s.igColor) ? s.igColor : POST_COLORS[0]} logo={biz.logo} caption={postCaption(d, { bioUrl })} bioUrl={bioUrl} />
    </>
  );
}
