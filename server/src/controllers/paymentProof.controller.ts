// Endpoints REST de los comprobantes de pago del panel: listado paginado (filtro por estado) y revisión del asesor
// (validar con monto, rechazar…). Handlers delgados (§7): leen `req`, delegan y responden con el DTO. Cualquier falla
// llega al errorHandler por `asyncHandler` (500 con mensaje seguro); los 400 y 404 son los de siempre.
import type { Request, Response } from "express";
import { panelActorOf } from "../mappers/authUser.mapper.js";
import { toPaymentProofDto, toPaymentProofListDto, toPaymentProofListInput, toPaymentProofReviewInput } from "../mappers/paymentProof.mapper.js";
import { listPaymentProofs as findPaymentProofPage, reviewPaymentProof } from "../services/paymentProof.service.js";

/** GET /api/payment-proofs?status=pendiente&page=1&pageSize=20. 400 si el estado no existe. */
export async function listPaymentProofs(req: Request, res: Response) {
  const request = toPaymentProofListInput({ page: req.query.page, pageSize: req.query.pageSize, status: req.query.status });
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
