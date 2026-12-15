// Rutas de los comprobantes de pago del panel. Privadas (`requireAuth`, §23); los errores llegan al errorHandler por
// `asyncHandler` (Express 4 no atrapa los `async`). Topes (spec-48): validar o rechazar le manda WhatsApp al cliente
// (por usuario y doble clic, sin el de 3 por hora); descartar, 60 por minuto. Validar o rechazar responde 409 mientras
// hay una carga de créditos en curso (spec-56 E1b-1).
import { Router } from "express";
import { requireAuth } from "../../middleware/auth.js";
import { rejectDuringCreditsUpload } from "../../middleware/creditsUploadLock.js";
import { panelClicksLimit, whatsAppButtonLimits } from "../../middleware/rateLimit.js";
import { PANEL_ACTIONS } from "../../shared/rateLimit.constants.js";
import {
  discardPaymentProofHandler,
  listPaymentProofs,
  updatePaymentProofStatus
} from "../../controllers/paymentProof.controller.js";
import { asyncHandler } from "../../utils/asyncHandler.js";

/** Router de `/api/payment-proofs`. */
export const paymentProofRouter = Router();

paymentProofRouter.get("/payment-proofs", requireAuth, asyncHandler({ handler: listPaymentProofs }));
paymentProofRouter.patch(
  "/payment-proofs/:id",
  requireAuth,
  rejectDuringCreditsUpload,
  ...whatsAppButtonLimits({ action: PANEL_ACTIONS.PAYMENT_PROOF_REVIEW, param: "id" }),
  asyncHandler({ handler: updatePaymentProofStatus })
);
paymentProofRouter.post(
  "/payment-proofs/:id/discard",
  requireAuth,
  panelClicksLimit,
  asyncHandler({ handler: discardPaymentProofHandler })
);
