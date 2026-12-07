// Rutas de la cobertura configurable del panel (spec-10). Todas privadas (`requireAuth`, §23); los errores llegan al
// errorHandler por `asyncHandler` (Express 4 no atrapa los `async`).
import { Router } from "express";
import {
  createCoverageCircleHandler,
  createCoverageCityHandler,
  createCoverageStateHandler,
  getCoverageHandler,
  listCoverageChangesHandler,
  updateCoverageCircleHandler,
  updateCoverageCityHandler,
  updateCoverageStateHandler
} from "../../controllers/coverage.controller.js";
import { requireAuth } from "../../middleware/auth.js";
import { asyncHandler } from "../../utils/asyncHandler.js";

/** Router de `/api/coverage`. */
export const coverageRouter = Router();

coverageRouter.get("/coverage", requireAuth, asyncHandler({ handler: getCoverageHandler }));
coverageRouter.get("/coverage/changes", requireAuth, asyncHandler({ handler: listCoverageChangesHandler }));
coverageRouter.post("/coverage/states", requireAuth, asyncHandler({ handler: createCoverageStateHandler }));
coverageRouter.patch("/coverage/states/:id", requireAuth, asyncHandler({ handler: updateCoverageStateHandler }));
coverageRouter.post("/coverage/states/:stateId/cities", requireAuth, asyncHandler({ handler: createCoverageCityHandler }));
coverageRouter.patch("/coverage/cities/:id", requireAuth, asyncHandler({ handler: updateCoverageCityHandler }));
coverageRouter.post("/coverage/cities/:cityId/circles", requireAuth, asyncHandler({ handler: createCoverageCircleHandler }));
coverageRouter.patch("/coverage/circles/:id", requireAuth, asyncHandler({ handler: updateCoverageCircleHandler }));
