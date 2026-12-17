import { BizForm, PasswordForm } from '@/components/app/BizForm';
import { requireBusiness } from '@/lib/server/auth';
import { parseJSON } from '@/lib/server/listings';
import { WatermarkCard } from '@/components/app/WatermarkCard';
import { wmGlobal, wmOf } from '@/lib/server/watermark';

export default async function Negocio() {
  const { user, biz } = await requireBusiness();
  return (
    <>
      <div className="ap-head"><div><h1>Mi negocio</h1><p>Así te ven los interesados en cada ficha y en tu página de inmoya.</p></div></div>
      <BizForm b={{ ...biz, zones: parseJSON<string[]>(biz.zones, []), verified: !!biz.verified, iva_cond: parseJSON<{ iva_cond?: number }>(biz.settings, {}).iva_cond }} />
      {(() => { const wm = wmOf(biz.settings); return <WatermarkCard admin={user.role === 'admin'} on={wm.logo} pos={wm.pos} inmoyaPos={wm.inmoyaPos} inmoyaOn={wmGlobal().on} logo={biz.logo} />; })()}
      <PasswordForm />
    </>
  );
}
