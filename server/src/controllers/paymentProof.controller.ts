// Endpoints REST de los comprobantes de pago del panel: la lista de un crédito de la Cartera o de "Sin crédito ligado"
// (spec-37) y la revisión del asesor (validar con monto, rechazar…). Handlers delgados (§7): leen `req`, delegan y
// responden con el DTO. Cualquier falla llega al errorHandler por `asyncHandler`: el crédito que no existe sale como
// su DomainError (404) y lo demás como 500 con mensaje seguro; los 400 y el 404 del PATCH son los de siempre.
import type { Request, Response } from "express";
import { panelActorOf } from "../mappers/authUser.mapper.js";
import { toPaymentProofDto, toPaymentProofListDto, toPaymentProofListInput, toPaymentProofReviewInput } from "../mappers/paymentProof.mapper.js";
import { listPaymentProofs as findPaymentProofPage, reviewPaymentProof } from "../services/paymentProof.service.js";

/**
 * GET /api/payment-proofs?numeroCredito=… | unlinked=true &page=1&pageSize=20. 400 si la consulta no pide exactamente
 * uno de los dos (o trae otro campo); 404 si el crédito no existe.
 */
export async function listPaymentProofs(req: Request, res: Response) {
  const request = toPaymentProofListInput({ query: req.query });
  if (!request.ok) return res.status(400).json({ message: request.message });
  const page = await findPaymentProofPage(request.input);
  return res.status(200).json(toPaymentProofListDto(page));
}

/**
 * PATCH /api/payment-proofs/:id   body: { status, monto? }. 400 si el body no es válido, 404 si no existe. Quién lo
 * revisó sale del token (spec-18: queda en el pago aplicado a la cartera).
 */
export async function updatePaymentProofStatus(req: Request, res: Response) {
  const request = toPaymentProofReviewInput({ id: req.params.id, body: req.body ?? {} });
  if (!request.ok) return res.status(400).json({ message: request.message });
  const outcome = await reviewPaymentProof({ ...request.input, username: panelActorOf({ authUser: req.authUser }) });
  if (!outcome.found) return res.status(404).json({ message: "Comprobante no encontrado" });
  return res.status(200).json(toPaymentProofDto(outcome));
}
