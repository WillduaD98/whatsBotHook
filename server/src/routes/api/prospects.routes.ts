// Ruta de "Cita confirmada" (spec-12; desde spec-36 la usa la ficha del embudo y ya no hay lista de pendientes).
// Privada (`requireAuth`, §23); los errores llegan al errorHandler por `asyncHandler` (Express 4 no atrapa los
// `async`).
import { Router } from "express";
import { confirmProspectVisitHandler } from "../../controllers/prospectPanel.controller.js";
import { requireAuth } from "../../middleware/auth.js";
import { asyncHandler } from "../../utils/asyncHandler.js";

/** Router de `/api/prospects`. */
export const prospectsRouter = Router();

prospectsRouter.post("/prospects/:id/confirm", requireAuth, asyncHandler({ handler: confirmProspectVisitHandler }));
