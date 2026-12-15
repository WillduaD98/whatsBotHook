// Rutas del panel 🔥 Piloto: citas de renovación agendadas por el bot, su estado (spec-55 E3a) y su fecha (spec-55
// E3c), y catálogo de niveles
// con su imagen (spec-55; la imagen única del gancho se quitó en E2). Todas privadas (`requireAuth`, §23). Las
// escrituras, 60 por minuto por usuario (spec-48);
// subir una imagen, antes de recibir el archivo. Las de niveles llegan al errorHandler por `asyncHandler`. El estado y
// la fecha de una cita responden 409 mientras hay una carga de créditos en curso (spec-56 E1b-1). La cotización del
// crédito nuevo (solo lectura, spec-55 E3b) lleva su propio tope por usuario y no espera a la carga.
import { Router } from "express";
import { requireAuth } from "../../middleware/auth.js";
import { rejectDuringCreditsUpload } from "../../middleware/creditsUploadLock.js";
import { panelClicksLimit, renewalQuoteLimit } from "../../middleware/rateLimit.js";
import {
  changeAppointmentStatusHandler,
  listRenewalAppointments,
  renewalQuoteHandler,
  rescheduleAppointmentHandler
} from "../../controllers/piloto.controller.js";
import {
  createLoyaltyLevelHandler,
  deleteLoyaltyLevelHandler,
  listLoyaltyLevelsHandler,
  updateLoyaltyLevelHandler,
  uploadLoyaltyLevelImageHandler
} from "../../controllers/loyaltyLevel.controller.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { levelImageUploadMiddleware } from "./uploads.js";

/** Router del panel del piloto (todas sus rutas exigen sesión, §23). */
export const pilotoRouter = Router();

pilotoRouter.get("/piloto/citas", requireAuth, listRenewalAppointments);
pilotoRouter.patch(
  "/piloto/citas/:id/status",
  requireAuth,
  rejectDuringCreditsUpload,
  panelClicksLimit,
  asyncHandler({ handler: changeAppointmentStatusHandler })
);
pilotoRouter.get(
  "/piloto/citas/:id/renewal-quote",
  requireAuth,
  renewalQuoteLimit,
  asyncHandler({ handler: renewalQuoteHandler })
);
pilotoRouter.patch(
  "/piloto/citas/:id/date",
  requireAuth,
  rejectDuringCreditsUpload,
  panelClicksLimit,
  asyncHandler({ handler: rescheduleAppointmentHandler })
);

pilotoRouter.get("/piloto/niveles", requireAuth, asyncHandler({ handler: listLoyaltyLevelsHandler }));
pilotoRouter.post("/piloto/niveles", requireAuth, panelClicksLimit, asyncHandler({ handler: createLoyaltyLevelHandler }));
pilotoRouter.patch("/piloto/niveles/:number", requireAuth, panelClicksLimit, asyncHandler({ handler: updateLoyaltyLevelHandler }));
pilotoRouter.post(
  "/piloto/niveles/:number/imagen",
  requireAuth,
  panelClicksLimit,
  levelImageUploadMiddleware,
  asyncHandler({ handler: uploadLoyaltyLevelImageHandler })
);
pilotoRouter.delete("/piloto/niveles/:number", requireAuth, panelClicksLimit, asyncHandler({ handler: deleteLoyaltyLevelHandler }));
