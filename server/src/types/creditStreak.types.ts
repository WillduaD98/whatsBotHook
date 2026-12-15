// Types de la racha automática (spec-33): las entradas de las transiciones puras que deciden el efecto de un pago en la
// racha (cubrirlo, deshacerlo, el reinicio automático), los efectos pendientes de aplicar en el perfil del piloto y las
// escrituras que los aplican. El efecto guardado en la cartera vive en creditPayment.types. Solo types (§2).
import type { Types } from "mongoose";
import type { CreditLean } from "./credit.types.js";
import type { ClientNumber, CreditNumber } from "./creditNumber.types.js";
import type {
  CreditPaymentCycle,
  CreditPaymentLean,
  CreditPaymentState,
  CreditStreakEffect
} from "./creditPayment.types.js";

/** Lo que las piezas de la racha leen de un pago (el que toca o uno cerrado): su día, lo aplicado y sus efectos. */
export type StreakCycle = Pick<CreditPaymentCycle, "dueDay" | "applications" | "streakEffects">;

/** Entrada de las piezas que trabajan sobre un pago (el que toca o uno cerrado). */
export type StreakCycleInput<TCycle extends StreakCycle> = {
  cycle: TCycle;
};

/**
 * Entrada de `withStreakUndo`: el pago al que se le quitó un comprobante (ya sin él y que dejó de estar cubierto: uno
 * cerrado, o el que toca de un crédito liquidado, spec-42), los pagos posteriores a él y ahora.
 */
export type StreakUndoInput<TCycle extends StreakCycle> = {
  cycle: TCycle;
  later: readonly StreakCycle[];
  now: Date;
};

/**
 * Entrada de la decisión de qué hace deshacer un pago: el efecto que contaba y si después hubo otro efecto de racha en
 * el crédito (+1, reinicio o pago tarde en un pago posterior).
 */
export type StreakUndoChangeInput = {
  counted: CreditStreakEffect;
  hadLaterEffect: boolean;
};

/** Entrada de `pendingStreakEffects`: lo que lee de la cartera (el pago que toca y el historial). */
export type PendingStreakEffectsInput = {
  state: StreakCycle & Pick<CreditPaymentState, "history">;
};

/** Un efecto que falta aplicar en el perfil: el efecto y si está en un pago cerrado (si no, en el que toca). */
export type PendingStreakEffect = {
  effect: CreditStreakEffect;
  inHistory: boolean;
};

/** Entrada de `applyPendingStreakEffects`: la cartera como quedó guardada. */
export type StreakEffectsApplyInput = {
  payment: CreditPaymentLean;
};

/**
 * Cómo se encuentra el perfil de la persona de un crédito (spec-55 E3b, racha por persona), en este orden: por el
 * número de crédito (como hoy) o por el número de cliente del crédito.
 */
export type StreakProfileFilter = { numeroCredito: CreditNumber } | { numeroCliente: ClientNumber };

/** Entrada de la búsqueda del perfil de un crédito: su número de crédito. */
export type StreakProfileLookupInput = {
  numeroCredito: CreditNumber;
};

/** Lo que se lee del crédito para encontrar a su persona cuando el perfil ya no apunta a él: su número de cliente. */
export type StreakCreditOwnerLean = Pick<CreditLean, "numeroCliente">;

/** Entrada de la escritura de un efecto en los perfiles del piloto de una persona: cómo encontrarlos y el efecto. */
export type StreakProfileChangeInput = {
  filter: StreakProfileFilter;
  effect: CreditStreakEffect;
};

/** Entrada de la marca "aplicado" de un efecto en la cartera: el documento, el efecto pendiente y cuándo. */
export type StreakEffectMarkInput = {
  paymentId: Types.ObjectId;
  pending: PendingStreakEffect;
  at: Date;
};
