// Rutas del catálogo de créditos del panel: el listado y la carga del CSV (con tope por IP). Todas privadas
// (`requireAuth`, §23); los errores llegan al errorHandler por `asyncHandler` (Express 4 no atrapa los `async`).
import { Router } from "express";
import { listCredits, uploadCredits } from "../../controllers/credits.controller.js";
import { requireAuth } from "../../middleware/auth.js";
import { rateLimitByKey } from "../../middleware/rateLimit.js";
import { CREDITS_UPLOAD_RATE_MAX, CREDITS_UPLOAD_RATE_WINDOW_MS } from "../../shared/limits.constants.js";
import { asyncHandler } from "../../utils/asyncHandler.js";
import { creditsCsvUploadMiddleware } from "./uploads.js";

/** Router del catálogo de créditos (se monta en `/api`). */
export const creditsRouter = Router();

creditsRouter.get("/credits", requireAuth, asyncHandler({ handler: listCredits }));
creditsRouter.post(
  "/credits/upload",
  requireAuth,
  rateLimitByKey({ windowMs: CREDITS_UPLOAD_RATE_WINDOW_MS, max: CREDITS_UPLOAD_RATE_MAX, keyFn: (req) => req.ip || "unknown" }),
  creditsCsvUploadMiddleware,
  asyncHandler({ handler: uploadCredits })
);
