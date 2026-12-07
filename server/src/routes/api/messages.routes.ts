// Rutas del panel para los mensajes de un chat: historial, envío de texto y plantillas (recordatorio de pago, video de
// ejemplo del comprobante y plantillas del piloto). Todas con `requireAuth` (§23). El consejo semanal se eliminó
// (spec-08).
import { Router } from "express";
import { getMessages, sendMessage, sendPaymentProofExample, sendPaymentReminder } from "../../controllers/messages.controller.js";
import { sendPilotoTemplate } from "../../controllers/piloto.controller.js";
import { requireAuth } from "../../middleware/auth.js";
import { rateLimitByKey } from "../../middleware/rateLimit.js";
import { templateVideoUploadMiddleware } from "./uploads.js";

/** Router de los mensajes de un chat (se monta en `/api`). */
export const messagesRouter = Router();

messagesRouter.get("/messages/:waId", requireAuth, getMessages);
messagesRouter.post("/messages/send",
    requireAuth,
    rateLimitByKey({ windowMs: 60_000, max: 15, keyFn: (req) => req.ip || "unknown" }),
    sendMessage);
messagesRouter.post("/chats/:waId/payment-reminder", requireAuth, sendPaymentReminder);
// Plantilla ejemplo_comprobante_pago: video de cómo hacer válido el comprobante (para clientes nuevos).
messagesRouter.post("/chats/:waId/payment-proof-example", requireAuth, templateVideoUploadMiddleware, sendPaymentProofExample);
// Plantillas del piloto (streak_alert, due_date_action, prox_credito_gancho) con datos del cliente en BD.
messagesRouter.post("/chats/:waId/piloto-template", requireAuth, sendPilotoTemplate);
