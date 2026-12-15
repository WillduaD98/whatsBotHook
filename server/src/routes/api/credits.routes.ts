// Rutas del catálogo de créditos del panel: el listado, la carga del CSV y su vista previa (spec-56) (con tope por IP en su propio contador,
// spec-48). Todas privadas (`requireAuth`, §23); los errores llegan al errorHandler por `asyncHandler` (Express 4 no
// atrapa los `async`). La carga responde 409 si ya hay otra en curso (spec-56 E1b-1), antes de recibir el archivo; la
// vista previa no escribe y sigue abierta.
import { Router } from "express";
import { listCredits, previewCreditsUpload, uploadCredits } from "../../controllers/credits.controller.js";
import { requireAuth } from "../../middleware/auth.js";
import { rejectDuringCreditsUpload } from "../../middleware/creditsUploadLock.js";
import { ipKeyOf, rateLimitBy } from "../../middleware/rateLimit.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { creditsCsvUploadMiddleware } from "./uploads.js";

/** Router del catálogo de créditos (se monta en `/api`). */
export const creditsRouter = Router();

creditsRouter.get("/credits", requireAuth, asyncHandler({ handler: listCredits }));
creditsRouter.post(
  "/credits/upload",
  requireAuth,
  rejectDuringCreditsUpload,
  rateLimitBy({ rule: "CREDITS_UPLOAD", keyOf: ipKeyOf }),
  creditsCsvUploadMiddleware,
  asyncHandler({ handler: uploadCredits })
);
// Vista previa del formato nuevo (spec-56): privada, mismo tope y mismo filtro de archivo que la carga; no escribe.
creditsRouter.post(
  "/credits/upload/preview",
  requireAuth,
  rateLimitBy({ rule: "CREDITS_UPLOAD", keyOf: ipKeyOf }),
  creditsCsvUploadMiddleware,
  asyncHandler({ handler: previewCreditsUpload })
);
