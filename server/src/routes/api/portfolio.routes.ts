// Rutas de la pantalla Cartera (spec-18 B1). Todas privadas (`requireAuth`, §23); los errores llegan al errorHandler
// por `asyncHandler` (Express 4 no atrapa los `async`). El crédito va por su número en la ruta; el actor sale del token.
// Topes (spec-48): el recordatorio manda WhatsApp (por usuario y doble clic; el de 3 por hora por cliente cuenta en su
// servicio, que es donde se conoce el teléfono); los demás botones, 60 por minuto por usuario.
import { Router } from "express";
import {
  amountUpdateHandler,
  creditPhoneHandler,
  getPortfolioHandler,
  physicalPaymentHandler,
  portfolioReminderHandler
} from "../../controllers/portfolio.controller.js";
import { requireAuth } from "../../middleware/auth.js";
import { panelClicksLimit, whatsAppButtonLimits } from "../../middleware/rateLimit.js";
import { PANEL_ACTIONS } from "../../shared/rateLimit.constants.js";
import { asyncHandler } from "../../utils/asyncHandler.js";

/** Router de `/api/portfolio`. */
export const portfolioRouter = Router();

portfolioRouter.get("/portfolio", requireAuth, asyncHandler({ handler: getPortfolioHandler }));
portfolioRouter.post(
  "/portfolio/:numeroCredito/physical-payment",
  requireAuth,
  panelClicksLimit,
  asyncHandler({ handler: physicalPaymentHandler })
);
portfolioRouter.patch("/portfolio/:numeroCredito/amount", requireAuth, panelClicksLimit, asyncHandler({ handler: amountUpdateHandler }));
portfolioRouter.post(
  "/portfolio/:numeroCredito/reminder",
  requireAuth,
  ...whatsAppButtonLimits({ action: PANEL_ACTIONS.PORTFOLIO_REMINDER, param: "numeroCredito" }),
  asyncHandler({ handler: portfolioReminderHandler })
);
// Corregir el teléfono del crédito (spec-41).
portfolioRouter.patch("/portfolio/:numeroCredito/phone", requireAuth, panelClicksLimit, asyncHandler({ handler: creditPhoneHandler }));
