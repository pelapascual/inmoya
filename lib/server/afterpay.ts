import 'server-only';
import { mailApproved } from './notify';
import { issueInvoiceLater } from './arca';

/** Todo lo que pasa cuando un cobro queda pagado: mail al negocio y factura electrónica (si está prendida). */
export function onPaid(chargeId: number) {
  mailApproved(chargeId);
  issueInvoiceLater(chargeId);
}
