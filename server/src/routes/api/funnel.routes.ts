// Rutas del tablero del embudo de crédito (spec-14 tarea A). Todas privadas (`requireAuth`, §23); los errores llegan
// al errorHandler por `asyncHandler` (Express 4 no atrapa los `async`). La persona va por su id del embudo, nunca por
// su teléfono (no viaja en la URL ni en los logs).
import { Router } from "express";
import { getFunnelBoardHandler, getFunnelLeadHandler, moveFunnelLeadHandler } from "../../controllers/funnel.controller.js";
import { requireAuth } from "../../middleware/auth.js";
import { asyncHandler } from "../../utils/asyncHandler.js";

/** Router de `/api/funnel`. */
export const funnelRouter = Router();

funnelRouter.get("/funnel", requireAuth, asyncHandler({ handler: getFunnelBoardHandler }));
funnelRouter.get("/funnel/:id", requireAuth, asyncHandler({ handler: getFunnelLeadHandler }));
funnelRouter.post("/funnel/:id/move", requireAuth, asyncHandler({ handler: moveFunnelLeadHandler }));
