// Rutas del panel "Solicitudes por confirmar" (spec-12). Todas privadas (`requireAuth`, §23); los errores llegan al
// errorHandler por `asyncHandler` (Express 4 no atrapa los `async`).
import { Router } from "express";
import { confirmProspectVisitHandler, listPendingProspectsHandler } from "../../controllers/prospectPanel.controller.js";
import { requireAuth } from "../../middleware/auth.js";
import { asyncHandler } from "../../utils/asyncHandler.js";

/** Router de `/api/prospects`. */
export const prospectsRouter = Router();

prospectsRouter.get("/prospects/pending", requireAuth, asyncHandler({ handler: listPendingProspectsHandler }));
prospectsRouter.post("/prospects/:id/confirm", requireAuth, asyncHandler({ handler: confirmProspectVisitHandler }));
