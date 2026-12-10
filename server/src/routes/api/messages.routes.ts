// Rutas del panel para los mensajes de un chat: historial, envío de texto y plantillas (recordatorio de pago, video de
// ejemplo del comprobante y plantillas del piloto). Todas con `requireAuth` (§23). Las de messages.controller van con
// `asyncHandler`: sus errores los responde el errorHandler (spec-40). El consejo semanal se eliminó (spec-08).
import { Router } from "express";
import { getMessages, sendMessage, sendPaymentProofExample, sendPaymentReminder } from "../../controllers/messages.controller.js";
import { sendPilotoTemplate } from "../../controllers/piloto.controller.js";
import { requireAuth } from "../../middleware/auth.js";
import { rateLimitByKey } from "../../middleware/rateLimit.js";
import { PANEL_SEND_TEXT_RATE_MAX, PANEL_SEND_TEXT_RATE_WINDOW_MS } from "../../shared/limits.constants.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { templateVideoUploadMiddleware } from "./uploads.js";

/** Router de los mensajes de un chat (se monta en `/api`). */
export const messagesRouter = Router();

messagesRouter.get("/messages/:waId", requireAuth, asyncHandler({ handler: getMessages }));
messagesRouter.post(
  "/messages/send",
  requireAuth,
  rateLimitByKey({ windowMs: PANEL_SEND_TEXT_RATE_WINDOW_MS, max: PANEL_SEND_TEXT_RATE_MAX, keyFn: (req) => req.ip || "unknown" }),
  asyncHandler({ handler: sendMessage })
);
messagesRouter.post("/chats/:waId/payment-reminder", requireAuth, asyncHandler({ handler: sendPaymentReminder }));
// Plantilla ejemplo_comprobante_pago: video de cómo hacer válido el comprobante (para clientes nuevos).
messagesRouter.post(
  "/chats/:waId/payment-proof-example",
  requireAuth,
  templateVideoUploadMiddleware,
  asyncHandler({ handler: sendPaymentProofExample })
);
// Plantillas del piloto (streak_alert, due_date_action, prox_credito_gancho) con datos del cliente en BD.
messagesRouter.post("/chats/:waId/piloto-template", requireAuth, sendPilotoTemplate);
