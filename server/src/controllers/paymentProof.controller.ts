// Endpoints REST de los comprobantes de pago del panel: la lista de un crédito de la Cartera o de "Sin crédito ligado"
// (spec-37), la revisión del asesor (validar con monto, rechazar…) y el descarte sin aviso ni pago (spec-40). Handlers
// delgados (§7): leen `req`, delegan y responden con el DTO. Cualquier falla llega al errorHandler por `asyncHandler`:
// el crédito o comprobante que no existe sale como su DomainError (404), el que ya no se puede cambiar como 409, y lo
// demás como 500 con mensaje seguro; los 400 y el 404 del PATCH son los de siempre.
import type { Request, Response } from "express";
import { panelActorOf } from "../mappers/authUser.mapper.js";
import {
  toPaymentProofDiscardInput,
  toPaymentProofDto,
  toPaymentProofListDto,
  toPaymentProofListInput,
  toPaymentProofReviewInput
} from "../mappers/paymentProof.mapper.js";
import { discardPaymentProof, listPaymentProofs as findPaymentProofPage, reviewPaymentProof } from "../services/paymentProof.service.js";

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
 * PATCH /api/payment-proofs/:id   body: { status, monto? }. 400 si el body no es válido, 404 si no existe, 409 si está
 * descartado (spec-40). Quién lo revisó sale del token (spec-18: queda en el pago aplicado a la cartera).
 */
export async function updatePaymentProofStatus(req: Request, res: Response) {
  const request = toPaymentProofReviewInput({ id: req.params.id, body: req.body ?? {} });
  if (!request.ok) return res.status(400).json({ message: request.message });
  const outcome = await reviewPaymentProof({ ...request.input, username: panelActorOf({ authUser: req.authUser }) });
  if (!outcome.found) return res.status(404).json({ message: "Comprobante no encontrado" });
  return res.status(200).json(toPaymentProofDto(outcome));
}

/**
 * POST /api/payment-proofs/:id/discard   body vacío (spec-40). 400 si trae algún campo, 404 si no existe, 409 si ya no
 * está pendiente. Quién lo descartó sale del token. Responde el comprobante ya descartado.
 */
export async function discardPaymentProofHandler(req: Request, res: Response) {
  const request = toPaymentProofDiscardInput({ id: req.params.id, body: req.body ?? {} });
  if (!request.ok) return res.status(400).json({ message: request.message });
  const discarded = await discardPaymentProof({ ...request.input, username: panelActorOf({ authUser: req.authUser }) });
  return res.status(200).json(toPaymentProofDto(discarded));
}
