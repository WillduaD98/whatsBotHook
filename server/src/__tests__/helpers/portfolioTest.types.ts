// Types de los tests de la pantalla Cartera (spec-18 B1). Solo types (CLAUDE.md §2).
import type { CreditPaymentLean } from '../../types/creditPayment.types.js';
import type { PortfolioReminderRowLean, PortfolioRowTab } from '../../types/portfolio.types.js';
import type { ReminderPrefsLean } from '../../types/reminderPrefs.types.js';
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

/**
 * Renglón de la Cartera de prueba tal como lo devuelve el aggregate: el pago, el nombre y el teléfono del crédito y su
 * último recordatorio (spec-40).
 */
export type PortfolioRowFixture = PortfolioReminderRowLean;

/** Entrada de `paymentAt`: el día que toca (y su día normal) y, si se quiere, otros campos del pago. */
export type PaymentAtInput = {
  dueDay: string;
  overrides?: Partial<CreditPaymentFixture>;
};

/**
 * Entrada de `rowAt` (portfolio.mapper y portfolio.routes): el pago y la pestaña que le puso el aggregate (spec-50 E4:
 * el mapper ya no la calcula, la lee del renglón).
 */
export type PortfolioRowAtInput = PaymentAtInput & {
  tab: PortfolioRowTab;
};

/**
 * Entrada de `givenPhoneOwners` (portfolioPhone.routes.test.ts, spec-41): los nombres de otros créditos activos con el
 * número y, si hay un perfil del piloto de otro crédito en el número, ese crédito (`null` si está inactivo o no existe).
 */
export type GivenPhoneOwnersInput = {
  otherCreditNames: readonly string[];
  profileCredit?: { numeroCredito: string; nombre: string } | null;
};

/** Cambio a mano al calendario guardado en la BD falsa de "Días inhábiles" (spec-50 E1, `NonWorkingDayOverride`). */
export type FakeNonWorkingDayOverride = {
  day: string;
  kind: 'AGREGAR' | 'QUITAR';
  by: string;
  at: Date;
};

/** Filtros con que nonWorkingDay.service lee: todos (`{}`), los de un año (`$gte`/`$lte`) o uno por día. */
export type FakeNonWorkingDayFilter = {
  day?: string | { $gte: string; $lte: string };
  kind?: 'AGREGAR' | 'QUITAR';
};

/** Escritura del cambio: su tipo, quién y cuándo (`$set`, con upsert por día). */
export type FakeNonWorkingDayUpdate = {
  $set: Pick<FakeNonWorkingDayOverride, 'kind' | 'by' | 'at'>;
};

/** Entrada de `matchesNonWorkingDayFilter`: el documento y el filtro. */
export type NonWorkingDayMatchInput = {
  doc: FakeNonWorkingDayOverride;
  filter: FakeNonWorkingDayFilter;
};

/** Llave del upsert del cambio: el día. */
export type FakeNonWorkingDayKey = {
  day: string;
};

/** Filtro con que reminderPrefs.service escribe: el crédito y, al activar "Con acuerdo", que no esté activo ya. */
export type FakeReminderPrefsFilter = {
  numeroCredito: string;
  'reminderPrefs.withAgreement'?: null;
};

/** Escritura de las preferencias: solo su subcampo (`$set` con la ruta punteada). */
export type FakeReminderPrefsUpdate = {
  $set: {
    'reminderPrefs.withAgreement'?: { by: string; at: Date } | null;
    'reminderPrefs.benefit'?: string;
  };
};

/** Entrada de `put` (portfolioReminderPrefs.routes.test.ts): la ruta de la preferencia, el cuerpo y, si va, sin token. */
export type ReminderPrefsPutInput = {
  route: 'agreement' | 'reminder-benefit';
  json: Record<string, unknown>;
  authorization?: null;
};

/** Entrada de `appliedPrefs` (portfolioReminderPrefs.routes.test.ts): lo guardado y la escritura. */
export type AppliedPrefsInput = {
  current: ReminderPrefsLean;
  update: FakeReminderPrefsUpdate;
};
