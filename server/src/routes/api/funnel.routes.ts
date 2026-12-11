// Rutas del tablero del embudo de crédito (spec-14 tarea A). Todas privadas (`requireAuth`, §23); los errores llegan
// al errorHandler por `asyncHandler` (Express 4 no atrapa los `async`). La persona va por su id del embudo, nunca por
// su teléfono (no viaja en la URL ni en los logs); "Atendido" y la ficha de quien no está en el embudo van por el id
// de la conversación (spec-14 A4a y A5a). "Bloquear" y "Desbloquear" (spec-35) van por las mismas dos formas, y el
// aviso de morosos detectados tiene su propia ruta. Topes (spec-48): "Mover a…" y "Bloquear" pueden mandar WhatsApp
// (WhatsApp por usuario → doble clic, con la etapa en la llave del mover); "Atendido" y "Desbloquear", 60 por minuto.
import { Router } from "express";
import {
  getFunnelBoardHandler,
  getFunnelConversationHandler,
  getFunnelLeadHandler,
  moveFunnelLeadHandler,
  releaseAttentionHandler
} from "../../controllers/funnel.controller.js";
import {
  blockConversationHandler,
  blockLeadHandler,
  getAutoBlockNoticeHandler,
  unblockConversationHandler,
  unblockLeadHandler
} from "../../controllers/contactBlock.controller.js";
import { getFunnelPurgePreviewHandler } from "../../controllers/funnelPurge.controller.js";
import { requireAuth } from "../../middleware/auth.js";
import { panelClicksLimit, whatsAppButtonLimits } from "../../middleware/rateLimit.js";
import { PANEL_ACTIONS } from "../../shared/rateLimit.constants.js";
import { asyncHandler } from "../../utils/asyncHandler.js";

/** Router de `/api/funnel`. */
export const funnelRouter = Router();

funnelRouter.get("/funnel", requireAuth, asyncHandler({ handler: getFunnelBoardHandler }));
funnelRouter.get("/funnel/:id", requireAuth, asyncHandler({ handler: getFunnelLeadHandler }));
funnelRouter.get(
  "/funnel/conversation/:conversationId",
  requireAuth,
  asyncHandler({ handler: getFunnelConversationHandler })
);
funnelRouter.post(
  "/funnel/:id/move",
  requireAuth,
  ...whatsAppButtonLimits({ action: PANEL_ACTIONS.MOVE, param: "id", bodyField: "to" }),
  asyncHandler({ handler: moveFunnelLeadHandler })
);
funnelRouter.post(
  "/funnel/asesor/:conversationId/release",
  requireAuth,
  panelClicksLimit,
  asyncHandler({ handler: releaseAttentionHandler })
);
funnelRouter.post(
  "/funnel/:id/block",
  requireAuth,
  ...whatsAppButtonLimits({ action: PANEL_ACTIONS.BLOCK, param: "id" }),
  asyncHandler({ handler: blockLeadHandler })
);
funnelRouter.post("/funnel/:id/unblock", requireAuth, panelClicksLimit, asyncHandler({ handler: unblockLeadHandler }));
funnelRouter.post(
  "/funnel/conversation/:conversationId/block",
  requireAuth,
  ...whatsAppButtonLimits({ action: PANEL_ACTIONS.BLOCK, param: "conversationId" }),
  asyncHandler({ handler: blockConversationHandler })
);
funnelRouter.post(
  "/funnel/conversation/:conversationId/unblock",
  requireAuth,
  panelClicksLimit,
  asyncHandler({ handler: unblockConversationHandler })
);
funnelRouter.get("/funnel-blocks/auto-notice", requireAuth, asyncHandler({ handler: getAutoBlockNoticeHandler }));
// Aviso de la limpieza de prospectos inactivos (spec-34): fuera de `/funnel/` para que `/funnel/:id` no la atrape.
funnelRouter.get("/funnel-purge/preview", requireAuth, asyncHandler({ handler: getFunnelPurgePreviewHandler }));
