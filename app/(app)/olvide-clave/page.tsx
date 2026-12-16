import type { Metadata } from 'next';
import { AuthSide } from '@/components/app/AuthSide';
import { ForgotPassForm } from '@/components/app/PassForms';

export const metadata: Metadata = { title: 'Me olvidé la contraseña', robots: { index: false } };

export default function OlvideClave() {
  return (
    <main className="auth">
      <AuthSide title="Tu inmobiliaria, en un solo panel." text="Te mandamos un link para que elijas una contraseña nueva y sigas donde estabas." />
      <div className="form-side"><ForgotPassForm /></div>
    </main>
  );
}
