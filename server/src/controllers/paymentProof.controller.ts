// Endpoints REST de los comprobantes de pago del panel: listado paginado (filtro por estado) y revisión del asesor
// (validar con monto, rechazar…). Handlers delgados (§7): leen `req`, delegan y responden con el DTO.
import type { Request, Response } from "express";
import { toPaymentProofDto, toPaymentProofListDto, toPaymentProofListInput, toPaymentProofReviewInput } from "../mappers/paymentProof.mapper.js";
import { listPaymentProofs as findPaymentProofPage, reviewPaymentProof } from "../services/paymentProof.service.js";
import { createLogger } from "../utils/logger.js";
import { toSafeErrorFields } from "../utils/safeError.js";

const log = createLogger("paymentProof");

/** GET /api/payment-proofs?status=pendiente&page=1&pageSize=20. 400 si el estado no existe. */
export const listPaymentProofs = async (req: Request, res: Response) => {
  try {
    const request = toPaymentProofListInput({ page: req.query.page, pageSize: req.query.pageSize, status: req.query.status });
    if (!request.ok) return res.status(400).json({ message: request.message });

    const page = await findPaymentProofPage(request.input);
    return res.status(200).json(toPaymentProofListDto(page));
  } catch (error) {
    log.error("Error listing payment proofs", { error: toSafeErrorFields(error) });
    return res.status(500).json({ message: "Error listing payment proofs" });
  }
};

/** PATCH /api/payment-proofs/:id   body: { status, monto? }. 400 si el body no es válido, 404 si no existe. */
export const updatePaymentProofStatus = async (req: Request, res: Response) => {
  try {
    const request = toPaymentProofReviewInput({ id: req.params.id, body: req.body ?? {} });
    if (!request.ok) return res.status(400).json({ message: request.message });

    const outcome = await reviewPaymentProof(request.input);
    if (!outcome.found) return res.status(404).json({ message: "Comprobante no encontrado" });
    return res.status(200).json(toPaymentProofDto({ proof: outcome.proof, creditContact: outcome.creditContact }));
  } catch (error) {
    log.error("Error updating payment proof", { error: toSafeErrorFields(error) });
    return res.status(500).json({ message: "Error updating payment proof" });
  }
};
