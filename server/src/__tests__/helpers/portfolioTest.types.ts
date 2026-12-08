// Types de los tests de la pantalla Cartera (spec-18 B1). Solo types (CLAUDE.md §2).
import type { CreditPaymentLean } from '../../types/creditPayment.types.js';
import type { PortfolioRowLean } from '../../types/portfolio.types.js';
import type { PanelJsonBody, PanelMethod } from './panelRoutes.types.js';

/** Entrada de `portfolioRequest`: método, ruta bajo `/api`, el cuerpo JSON y, si se quiere, sin token (`null`). */
export type PortfolioRequestInput = {
  method: PanelMethod;
  path: string;
  json?: PanelJsonBody | undefined;
  authorization?: string | null;
};

/** Pago de cartera de prueba tal como lo devuelve `.lean()`. */
export type CreditPaymentFixture = CreditPaymentLean;

/** Renglón de la Cartera de prueba tal como lo devuelve el aggregate (pago + nombre y teléfono del crédito). */
export type PortfolioRowFixture = PortfolioRowLean;

/** Entrada de `paymentAt`: el día que toca (y su día normal) y, si se quiere, otros campos del pago. */
export type PaymentAtInput = {
  dueDay: string;
  overrides?: Partial<CreditPaymentFixture>;
};
