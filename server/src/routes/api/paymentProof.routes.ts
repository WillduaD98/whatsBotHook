// Rutas de los comprobantes de pago del panel. Privadas (`requireAuth`, §23); los errores llegan al errorHandler por
// `asyncHandler` (Express 4 no atrapa los `async`).
import { Router } from "express";
import { requireAuth } from "../../middleware/auth.js";
import {
  discardPaymentProofHandler,
  listPaymentProofs,
  updatePaymentProofStatus
} from "../../controllers/paymentProof.controller.js";
import { asyncHandler } from "../../utils/asyncHandler.js";

/** Router de `/api/payment-proofs`. */
export const paymentProofRouter = Router();

paymentProofRouter.get("/payment-proofs", requireAuth, asyncHandler({ handler: listPaymentProofs }));
paymentProofRouter.patch("/payment-proofs/:id", requireAuth, asyncHandler({ handler: updatePaymentProofStatus }));
paymentProofRouter.post("/payment-proofs/:id/discard", requireAuth, asyncHandler({ handler: discardPaymentProofHandler }));
