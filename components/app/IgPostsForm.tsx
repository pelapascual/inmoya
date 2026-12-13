'use client';
import { useActionState } from 'react';
import { saveIgPosts } from '@/lib/server/actions/posteo';

export function IgPostsForm({ posts }: { posts: string[] }) {
  const [state, action, pending] = useActionState(saveIgPosts, undefined);
  return (
    <form action={action} className="card">
      <h2>Tus mejores posteos en tu página</h2>
      <p className="small muted" style={{ margin: 0 }}>Pegá hasta 6 links de posteos o reels (uno por línea). Se muestran en tu página de inmoya y en tu link de la bio, cargados directo desde Instagram. Para copiar el link: en el posteo tocá los tres puntos → <b>Copiar enlace</b>.</p>
      <textarea className="inp" name="posts" rows={4} defaultValue={posts.join('\n')} placeholder={'https://www.instagram.com/p/…\nhttps://www.instagram.com/reel/…'} aria-label="Links de tus posteos" />
      {state?.error && <p className="err" style={{ margin: 0 }}>{state.error}</p>}
      {state?.ok && <p className="okmsg" style={{ margin: 0 }}>{state.ok}</p>}
      <div><button className="btn btn-primary" disabled={pending}>{pending ? 'Guardando…' : 'Guardar'}</button></div>
    </form>
  );
}
