// Rutas del catálogo de créditos del panel: el listado y la carga del CSV (con tope por IP en su propio contador,
// spec-48). Todas privadas (`requireAuth`, §23); los errores llegan al errorHandler por `asyncHandler` (Express 4 no
// atrapa los `async`).
import { Router } from "express";
import { listCredits, uploadCredits } from "../../controllers/credits.controller.js";
import { requireAuth } from "../../middleware/auth.js";
import { ipKeyOf, rateLimitBy } from "../../middleware/rateLimit.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { creditsCsvUploadMiddleware } from "./uploads.js";

/** Router del catálogo de créditos (se monta en `/api`). */
export const creditsRouter = Router();

creditsRouter.get("/credits", requireAuth, asyncHandler({ handler: listCredits }));
creditsRouter.post(
  "/credits/upload",
  requireAuth,
  rateLimitBy({ rule: "CREDITS_UPLOAD", keyOf: ipKeyOf }),
  creditsCsvUploadMiddleware,
  asyncHandler({ handler: uploadCredits })
);
