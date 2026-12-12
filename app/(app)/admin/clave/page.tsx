import type { Metadata } from 'next';
import { PasswordForm } from '@/components/app/BizForm';

export const metadata: Metadata = { title: 'Tu contraseña' };

export default function Clave() {
  return (
    <>
      <div className="ap-head">
        <div><h1>Elegí tu contraseña</h1><p>Entraste con la contraseña temporal. Poné como actual la temporal y elegí una nueva tuya: desde ese momento la temporal deja de funcionar.</p></div>
      </div>
      <PasswordForm />
    </>
  );
}
