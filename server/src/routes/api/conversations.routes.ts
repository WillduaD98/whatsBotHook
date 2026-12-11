// Rutas de la lista de conversaciones del panel y de su cambio (etapa, asesor). Privadas (`requireAuth`, §23); el
// cambio, 60 por minuto por usuario (spec-48).
import { Router } from "express";
import { requireAuth } from "../../middleware/auth.js";
import { panelClicksLimit } from "../../middleware/rateLimit.js";
import { getConversations, updateConversation } from "../../controllers/conversations.controller.js";

export const conversationsRouter = Router();

conversationsRouter.get("/conversations", requireAuth, getConversations);
conversationsRouter.patch("/conversations/:waId", requireAuth, panelClicksLimit, updateConversation);
