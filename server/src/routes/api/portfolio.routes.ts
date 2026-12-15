// Rutas de la pantalla Cartera (spec-18 B1). Todas privadas (`requireAuth`, §23); los errores llegan al errorHandler
// por `asyncHandler` (Express 4 no atrapa los `async`). El crédito va por su número en la ruta; el actor sale del token.
// Topes (spec-48): el recordatorio manda WhatsApp (por usuario y doble clic; el de 3 por hora por cliente cuenta en su
// servicio, que es donde se conoce el teléfono); los demás botones, 60 por minuto por usuario. Días inhábiles
// (spec-50 E1), "Con acuerdo" y el beneficio (E2): repetir el mismo cambio no hace nada, así que un doble clic no
// duplica. "Recordatorios no enviados" (E3) solo lee. Las escrituras responden 409 mientras hay una carga de créditos en
// curso (spec-56 E1b-1), justo después de la sesión y antes de los topes.
import { Router } from "express";
import {
  amountUpdateHandler,
  creditPhoneHandler,
  getPortfolioHandler,
  physicalPaymentHandler,
  portfolioReminderHandler,
  reminderAgreementHandler,
  reminderBenefitHandler
} from "../../controllers/portfolio.controller.js";
import {
  addNonWorkingDayHandler,
  getNonWorkingDaysHandler,
  removeNonWorkingDayHandler
} from "../../controllers/nonWorkingDay.controller.js";
import { getNotSentRemindersHandler } from "../../controllers/paymentReminderLog.controller.js";
import { requireAuth } from "../../middleware/auth.js";
import { rejectDuringCreditsUpload } from "../../middleware/creditsUploadLock.js";
import { panelClicksLimit, whatsAppButtonLimits } from "../../middleware/rateLimit.js";
import { PANEL_ACTIONS } from "../../shared/rateLimit.constants.js";
import { asyncHandler } from "../../utils/asyncHandler.js";

/** Router de `/api/portfolio`. */
export const portfolioRouter = Router();

portfolioRouter.get("/portfolio", requireAuth, asyncHandler({ handler: getPortfolioHandler }));
// "Recordatorios no enviados" (spec-50 E3): solo lectura.
portfolioRouter.get("/portfolio/reminders/not-sent", requireAuth, asyncHandler({ handler: getNotSentRemindersHandler }));
// Días inhábiles del calendario único (spec-50 E1): la lista del año, agregar un día y quitarlo.
portfolioRouter.get("/portfolio/non-working-days", requireAuth, asyncHandler({ handler: getNonWorkingDaysHandler }));
portfolioRouter.post(
  "/portfolio/non-working-days",
  requireAuth,
  rejectDuringCreditsUpload,
  panelClicksLimit,
  asyncHandler({ handler: addNonWorkingDayHandler })
);
portfolioRouter.delete(
  "/portfolio/non-working-days/:day",
  requireAuth,
  rejectDuringCreditsUpload,
  panelClicksLimit,
  asyncHandler({ handler: removeNonWorkingDayHandler })
);
portfolioRouter.post(
  "/portfolio/:numeroCredito/physical-payment",
  requireAuth,
  rejectDuringCreditsUpload,
  panelClicksLimit,
  asyncHandler({ handler: physicalPaymentHandler })
);
portfolioRouter.patch(
  "/portfolio/:numeroCredito/amount",
  requireAuth,
  rejectDuringCreditsUpload,
  panelClicksLimit,
  asyncHandler({ handler: amountUpdateHandler })
);
portfolioRouter.post(
  "/portfolio/:numeroCredito/reminder",
  requireAuth,
  rejectDuringCreditsUpload,
  ...whatsAppButtonLimits({ action: PANEL_ACTIONS.PORTFOLIO_REMINDER, param: "numeroCredito" }),
  asyncHandler({ handler: portfolioReminderHandler })
);
// Corregir el teléfono del crédito (spec-41).
portfolioRouter.patch(
  "/portfolio/:numeroCredito/phone",
  requireAuth,
  rejectDuringCreditsUpload,
  panelClicksLimit,
  asyncHandler({ handler: creditPhoneHandler })
);
// Preferencias del recordatorio (spec-50 E2): "Con acuerdo" y el beneficio de la plantilla de 2 días antes.
portfolioRouter.put(
  "/portfolio/:numeroCredito/agreement",
  requireAuth,
  rejectDuringCreditsUpload,
  panelClicksLimit,
  asyncHandler({ handler: reminderAgreementHandler })
);
portfolioRouter.put(
  "/portfolio/:numeroCredito/reminder-benefit",
  requireAuth,
  rejectDuringCreditsUpload,
  panelClicksLimit,
  asyncHandler({ handler: reminderBenefitHandler })
);
