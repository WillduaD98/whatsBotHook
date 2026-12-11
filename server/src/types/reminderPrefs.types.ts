// Types de las preferencias del recordatorio de cada crédito (spec-50 E2): "Con acuerdo" (quién y cuándo) y el
// beneficio de la plantilla del piloto de 2 días antes, como se guardan, como salen al panel y las entradas de sus
// piezas. Viven fuera de `CreditPaymentState`: ni el CSV ni `revision` las tocan. Solo types (§2).
import type { z } from "zod";
import type { reminderAgreementBodySchema, reminderBenefitBodySchema } from "../schemas/reminderPrefs.schema.js";
import type { PILOTO_REMINDER_BENEFITS } from "../shared/portfolio.constants.js";

/** Uno de los 2 beneficios fijos de la plantilla del piloto de 2 días antes (spec-27). */
export type PilotoReminderBenefit = (typeof PILOTO_REMINDER_BENEFITS)[number];

/** "Con acuerdo" activo: quién lo activó (del token) y cuándo. */
export type ReminderAgreement = {
  by: string;
  at: Date;
};

/** Las preferencias del recordatorio de un crédito, ya con sus valores por defecto. */
export type ReminderPrefs = {
  withAgreement: ReminderAgreement | null;
  benefit: PilotoReminderBenefit;
};

/**
 * Las preferencias como vienen de Mongo (el schema siempre pone `benefit`). Los documentos de antes de spec-50 no
 * traen el subdocumento entero; lo completa `reminderPrefsOf`.
 */
export type ReminderPrefsLean = {
  withAgreement?: ReminderAgreement | null;
  benefit: PilotoReminderBenefit;
};

/** Entrada de `reminderPrefsOf`: el pago leído, con sus preferencias si las tiene. */
export type ReminderPrefsReadInput = {
  payment: { reminderPrefs?: ReminderPrefsLean | null };
};

/** "Con acuerdo" para el panel: quién y cuándo (ISO). */
export type ReminderAgreementDto = {
  by: string;
  at: string;
};

/** Las preferencias del recordatorio para el panel. */
export type ReminderPrefsDto = {
  withAgreement: ReminderAgreementDto | null;
  benefit: PilotoReminderBenefit;
};

/** Entrada de `toReminderPrefsDto`. */
export type ReminderPrefsDtoInput = {
  prefs: ReminderPrefs;
};

/** Cuerpo de "Con acuerdo" ya validado: activarlo o quitarlo. */
export type ReminderAgreementBody = z.output<typeof reminderAgreementBodySchema>;

/** Cuerpo del beneficio ya validado. */
export type ReminderBenefitBody = z.output<typeof reminderBenefitBodySchema>;

/** Entrada de la lectura de un cuerpo de las preferencias. */
export type ReminderPrefsBodyInput = {
  body: unknown;
};

/** Entrada de `setReminderAgreement`: el crédito, activarlo o quitarlo, quién (del token) y el momento. */
export type ReminderAgreementChangeInput = ReminderAgreementBody & {
  numeroCredito: string;
  by: string;
  now: Date;
};

/** Entrada de `setReminderBenefit`: el crédito y el beneficio. */
export type ReminderBenefitChangeInput = ReminderBenefitBody & {
  numeroCredito: string;
};
