// Rutas del tablero del embudo de crédito (spec-14 tarea A). Todas privadas (`requireAuth`, §23); los errores llegan
// al errorHandler por `asyncHandler` (Express 4 no atrapa los `async`). La persona va por su id del embudo, nunca por
// su teléfono (no viaja en la URL ni en los logs); "Atendido" y la ficha de quien no está en el embudo van por el id
// de la conversación (spec-14 A4a y A5a). "Bloquear" y "Desbloquear" (spec-35) van por las mismas dos formas, y el
// aviso de morosos detectados tiene su propia ruta.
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
funnelRouter.post("/funnel/:id/move", requireAuth, asyncHandler({ handler: moveFunnelLeadHandler }));
funnelRouter.post("/funnel/asesor/:conversationId/release", requireAuth, asyncHandler({ handler: releaseAttentionHandler }));
funnelRouter.post("/funnel/:id/block", requireAuth, asyncHandler({ handler: blockLeadHandler }));
funnelRouter.post("/funnel/:id/unblock", requireAuth, asyncHandler({ handler: unblockLeadHandler }));
funnelRouter.post("/funnel/conversation/:conversationId/block", requireAuth, asyncHandler({ handler: blockConversationHandler }));
funnelRouter.post("/funnel/conversation/:conversationId/unblock", requireAuth, asyncHandler({ handler: unblockConversationHandler }));
funnelRouter.get("/funnel-blocks/auto-notice", requireAuth, asyncHandler({ handler: getAutoBlockNoticeHandler }));
// Aviso de la limpieza de prospectos inactivos (spec-34): fuera de `/funnel/` para que `/funnel/:id` no la atrape.
funnelRouter.get("/funnel-purge/preview", requireAuth, asyncHandler({ handler: getFunnelPurgePreviewHandler }));
