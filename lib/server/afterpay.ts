import 'server-only';
import { avisarPagoMP, mailApproved } from './notify';
import { issueInvoiceLater } from './arca';

/** Todo lo que pasa cuando un cobro queda pagado: mail al negocio, aviso al equipo y factura electrónica (si está prendida). */
export function onPaid(chargeId: number) {
  mailApproved(chargeId);
  avisarPagoMP(chargeId);
  issueInvoiceLater(chargeId);
}
