// Rutas de "Cita confirmada" (spec-12; desde spec-36 la usa la ficha del embudo) y de "Reagendar" (spec-45).
// Privada (`requireAuth`, §23); los errores llegan al errorHandler por `asyncHandler` (Express 4 no atrapa los
// `async`). Las dos mandan WhatsApp: tope por usuario y doble clic (spec-48).
import { Router } from "express";
import { confirmProspectVisitHandler, rescheduleProspectVisitHandler } from "../../controllers/prospectPanel.controller.js";
import { requireAuth } from "../../middleware/auth.js";
import { whatsAppButtonLimits } from "../../middleware/rateLimit.js";
import { PANEL_ACTIONS } from "../../shared/rateLimit.constants.js";
import { asyncHandler } from "../../utils/asyncHandler.js";

/** Router de `/api/prospects`. */
export const prospectsRouter = Router();

prospectsRouter.post(
  "/prospects/:id/confirm",
  requireAuth,
  ...whatsAppButtonLimits({ action: PANEL_ACTIONS.CONFIRM_VISIT, param: "id" }),
  asyncHandler({ handler: confirmProspectVisitHandler })
);
prospectsRouter.post(
  "/prospects/:id/reschedule",
  requireAuth,
  ...whatsAppButtonLimits({ action: PANEL_ACTIONS.RESCHEDULE_VISIT, param: "id" }),
  asyncHandler({ handler: rescheduleProspectVisitHandler })
);
