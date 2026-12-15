// Rutas del panel para los mensajes de un chat: historial, envío de texto y plantillas (recordatorio de pago, video de
// ejemplo del comprobante y plantillas del piloto). Todas con `requireAuth` (§23). Las de messages.controller van con
// `asyncHandler`: sus errores los responde el errorHandler (spec-40). El consejo semanal se eliminó (spec-08). Topes
// (spec-48), en orden: WhatsApp por usuario → doble clic → plantillas por cliente; el texto libre, 15 por minuto por
// usuario. El recordatorio de pago y las plantillas del piloto responden 409 mientras hay una carga de créditos en curso
// (spec-56 E1b-1), antes de los topes.
import { Router } from "express";
import { getMessages, sendMessage, sendPaymentProofExample, sendPaymentReminder } from "../../controllers/messages.controller.js";
import { sendPilotoTemplate } from "../../controllers/piloto.controller.js";
import { requireAuth } from "../../middleware/auth.js";
import { rejectDuringCreditsUpload } from "../../middleware/creditsUploadLock.js";
import { panelUserKeyOf, panelWhatsAppLimit, rateLimitBy, templateLimits } from "../../middleware/rateLimit.js";
import { PANEL_ACTIONS } from "../../shared/rateLimit.constants.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { templateVideoUploadMiddleware } from "./uploads.js";

/** Router de los mensajes de un chat (se monta en `/api`). */
export const messagesRouter = Router();

messagesRouter.get("/messages/:waId", requireAuth, asyncHandler({ handler: getMessages }));
messagesRouter.post(
  "/messages/send",
  requireAuth,
  panelWhatsAppLimit,
  rateLimitBy({ rule: "PANEL_CHAT_TEXT", keyOf: panelUserKeyOf }),
  asyncHandler({ handler: sendMessage })
);
messagesRouter.post(
  "/chats/:waId/payment-reminder",
  requireAuth,
  rejectDuringCreditsUpload,
  ...templateLimits({ action: PANEL_ACTIONS.PAYMENT_REMINDER, param: "waId" }),
  asyncHandler({ handler: sendPaymentReminder })
);
// Plantilla ejemplo_comprobante_pago: video de cómo hacer válido el comprobante (para clientes nuevos). Los topes van
// antes de subir el video: un rechazo no sube nada.
messagesRouter.post(
  "/chats/:waId/payment-proof-example",
  requireAuth,
  ...templateLimits({ action: PANEL_ACTIONS.PAYMENT_PROOF_EXAMPLE, param: "waId" }),
  templateVideoUploadMiddleware,
  asyncHandler({ handler: sendPaymentProofExample })
);
// Plantillas del piloto (streak_alert, due_date_action, prox_credito_gancho) con datos del cliente en BD.
messagesRouter.post(
  "/chats/:waId/piloto-template",
  requireAuth,
  rejectDuringCreditsUpload,
  ...templateLimits({ action: PANEL_ACTIONS.PILOTO_TEMPLATE, param: "waId" }),
  sendPilotoTemplate
);
