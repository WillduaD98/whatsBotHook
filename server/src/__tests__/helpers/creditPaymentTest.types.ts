// Types de los tests de la cartera del producto semanal (spec-18 B1). Solo types (CLAUDE.md §2).
import type { Types } from 'mongoose';
import type { ClosedCreditPayment, CreditPaymentLean, CreditPaymentState, CreditStreakEffect } from '../../types/creditPayment.types.js';
import type { ReminderPrefsLean } from '../../types/reminderPrefs.types.js';

/** Documento guardado en la BD falsa de `CreditPayment`. */
export type CreditPaymentDocFixture = CreditPaymentLean;

/** Filtro con que el service lee o escribe un `CreditPayment` (por número, o por `_id` + `revision`). */
export type CreditPaymentFilterFixture = {
  numeroCredito?: string;
  _id?: Types.ObjectId;
  revision?: number;
  // spec-18 "Bug de Tests": el crédito donde quedó aplicado un comprobante (en el pago que toca o en uno cerrado).
  $or?: ProofIdFilterFixture[];
};

/** Una rama del `$or` que busca un comprobante aplicado, por su id. */
export type ProofIdFilterFixture = {
  'applications.proofId'?: string;
  'history.applications.proofId'?: string;
};

/** Actualización con que el service guarda un estado nuevo (concurrencia optimista). */
export type CreditPaymentUpdateFixture = {
  $set: CreditPaymentState;
  $inc: { revision: number };
};

/** Documento que crea el service (el estado del CSV con su número). */
export type CreditPaymentCreateFixture = CreditPaymentState & {
  numeroCredito: string;
};

/** Entrada de `givenCreditPayment`: el número del crédito y su estado guardado. */
export type GivenCreditPaymentInput = {
  numeroCredito: string;
  state: CreditPaymentState;
  /** spec-50 E2: las preferencias del recordatorio guardadas (fuera del estado del pago). */
  reminderPrefs?: ReminderPrefsLean;
};

/** Entrada de `storedPayment`: el número del crédito. */
export type StoredPaymentInput = {
  numeroCredito: string;
};

/** Entrada de `holdsProof` (helpers/creditPaymentStore.ts): un documento guardado y el id del comprobante. */
export type HoldsProofInput = {
  doc: CreditPaymentDocFixture;
  proofId: string;
};

/** Perfil del piloto guardado en la BD falsa de la racha (spec-33): su crédito, su racha y las claves ya aplicadas. */
export type StreakProfileFixture = {
  numeroCredito: string;
  racha: number;
  streakEffects: StreakAppliedKeyFixture[];
  /** spec-55 E3b-1: el NumeroCliente del perfil (la persona); sin él, solo se le encuentra por su crédito. */
  numeroCliente?: string;
  waId?: string;
};

/** Un efecto ya aplicado en el perfil (lo que guarda `ClienteCredito.streakEffects`). */
export type StreakAppliedKeyFixture = Pick<CreditStreakEffect, 'key' | 'change'>;

/** Entrada de `givenStreakProfile`: el crédito y la racha con que empieza el perfil. */
export type GivenStreakProfileInput = {
  numeroCredito: string;
  racha: number;
  numeroCliente?: string;
  waId?: string;
};

/** Filtro de la escritura de la racha: el crédito y que el perfil todavía no tenga esa clave. */
export type StreakProfileFilterFixture = {
  numeroCredito?: string;
  numeroCliente?: string;
  'streakEffects.key': { $ne: string };
};

/** Filtro de las lecturas del perfil por persona (spec-55 E3b-1): por su crédito o por su NumeroCliente. */
export type StreakProfileLookupFixture = {
  numeroCredito?: string;
  numeroCliente?: string;
};

/** Entrada de `isProfileOf`: el perfil guardado y el filtro de la lectura o de la escritura. */
export type StreakProfileMatchInput = {
  profile: StreakProfileFixture;
  filter: StreakProfileLookupFixture;
};

/** Un crédito de Credit para la búsqueda del perfil por persona (spec-55 E3b-1): su NumeroCliente y su teléfono. */
export type StreakCreditFixture = {
  numeroCredito: string;
  numeroCliente?: string;
  waId?: string;
};

/** Entrada de `givenStreakCredit`: el crédito tal como lo guarda la app. */
export type GivenStreakCreditInput = {
  credit: StreakCreditFixture;
};

/** Filtro de `Credit.findOne` de la búsqueda por persona: el número de crédito del efecto. */
export type StreakCreditFilterFixture = {
  numeroCredito: string;
};

/** La expresión de Mongo con que el service calcula la racha nueva (spec-33, `STREAK_BY_CHANGE`). */
export type StreakExpressionFixture =
  | { $add: ['$racha', number] }
  | { $literal: number }
  | { $max: [number, { $subtract: ['$racha', number] }] }
  | '$racha';

/** La etapa `$set` del pipeline con que el service cambia la racha y guarda la clave aplicada. */
export type StreakProfileUpdateFixture = [{ $set: { racha: StreakExpressionFixture; streakEffects: StreakKeysExpressionFixture } }];

/** La expresión que agrega la clave aplicada a la lista del perfil (con su tope de las últimas N). */
export type StreakKeysExpressionFixture = {
  $slice: [{ $concatArrays: [{ $ifNull: ['$streakEffects', []] }, { $literal: StreakAppliedKeyFixture[] }] }, number];
};

/** Entrada de `evaluateStreak` (helpers/clienteCreditoStreakStore.ts): la racha actual y la expresión que la cambia. */
export type EvaluateStreakInput = {
  racha: number;
  expression: StreakExpressionFixture;
};

/** Entrada de `markApplied` (helpers/creditPaymentStore.ts): el documento, la ruta del `$set` y la clave del efecto. */
export type MarkAppliedInput = {
  doc: CreditPaymentDocFixture;
  inHistory: boolean;
  key: string;
  at: Date;
};

/** Filtro con que el barrido y el reintento de la racha buscan carteras (spec-33). */
export type StreakPaymentQueryFixture = {
  $or?: object[];
  dueDay?: { $gte: string; $lt: string };
  'streakEffects.change'?: { $ne: string };
};

/** Filtro con que el service marca un efecto de la racha aplicado: la cartera por su `_id`. */
export type StreakMarkFilterFixture = {
  _id: Types.ObjectId;
};

/** El `$set` de esa marca: la ruta del `appliedAt` (en el pago que toca o en el historial) y la hora. */
export type StreakMarkUpdateFixture = {
  $set: Record<string, Date>;
};

/** Los `arrayFilters` de esa marca: el último trae la clave del efecto (`effect.key`). */
export type StreakMarkOptionsFixture = {
  arrayFilters: Record<string, string>[];
};

/** Entrada de `openOn` (spec-33): el día que toca pagar (sin nada aplicado, $750, sin efectos en la racha). */
export type OpenOnInput = {
  dueDay: string;
};

/** Entrada de `paidPhysically` (spec-33): cuánto, qué día pagó el cliente, si fue a tiempo y cuándo se capturó. */
export type PaidPhysicallyInput = {
  amount: number;
  paidOn: string;
  onTime: boolean;
  at: Date;
};

/** Entrada de `tickAt` (spec-33): la hora (ISO) a la que corre el tic del barrido de la racha. */
export type SweepTickInput = {
  now: string;
};

/** Entrada de `proofApplication` (proofLink.mapper.test.ts): el comprobante aplicado. */
export type ProofApplicationInput = {
  proofId: string;
};

/** Entrada de `proofAt` (proofLink.mapper.test.ts): el estado del comprobante y cuándo llegó (ISO). */
export type ProofAtInput = {
  status: 'pendiente' | 'validado' | 'rechazado' | 'regresado_por_cliente' | 'descartado';
  createdAt: string;
};

/** Entrada de `proofLean` (paymentProofList.routes.test.ts): el comprobante guardado (lo que falte, fijo). */
export type ProofLeanInput = {
  waId: string;
  numeroCredito?: string;
  status: string;
  createdAt: string;
  monto?: number;
};

/** Entrada de `listed` (paymentProofList.routes.test.ts): la respuesta de la lista. */
export type ListedProofsInput = {
  text: string;
};

/** Entrada de `closedOn` (creditCsvCovered.mapper.test.ts): el día del pago cerrado y por qué se cerró. */
export type ClosedOnInput = {
  dueDay: string;
  closedBy: 'PAYMENT' | 'CSV';
};

/** Entrada de `openOnDec14` (creditCsvCovered.mapper.test.ts): el historial del pago abierto. */
export type OpenOnDec14Input = {
  history: ClosedCreditPayment[];
};
