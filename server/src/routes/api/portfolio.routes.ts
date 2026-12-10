// Rutas de la pantalla Cartera (spec-18 B1). Todas privadas (`requireAuth`, §23); los errores llegan al errorHandler
// por `asyncHandler` (Express 4 no atrapa los `async`). El crédito va por su número en la ruta; el actor sale del token.
import { Router } from "express";
import {
  amountUpdateHandler,
  creditPhoneHandler,
  getPortfolioHandler,
  physicalPaymentHandler,
  portfolioReminderHandler
} from "../../controllers/portfolio.controller.js";
import { requireAuth } from "../../middleware/auth.js";
import { asyncHandler } from "../../utils/asyncHandler.js";

/** Router de `/api/portfolio`. */
export const portfolioRouter = Router();

portfolioRouter.get("/portfolio", requireAuth, asyncHandler({ handler: getPortfolioHandler }));
portfolioRouter.post("/portfolio/:numeroCredito/physical-payment", requireAuth, asyncHandler({ handler: physicalPaymentHandler }));
portfolioRouter.patch("/portfolio/:numeroCredito/amount", requireAuth, asyncHandler({ handler: amountUpdateHandler }));
portfolioRouter.post("/portfolio/:numeroCredito/reminder", requireAuth, asyncHandler({ handler: portfolioReminderHandler }));
// Corregir el teléfono del crédito (spec-41).
portfolioRouter.patch("/portfolio/:numeroCredito/phone", requireAuth, asyncHandler({ handler: creditPhoneHandler }));
