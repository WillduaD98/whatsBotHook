// Types de la cartera del producto semanal (spec-18 B1): el pago que toca de cada crédito (`CreditPayment`), sus pagos
// aplicados y cambios de monto, su historial, las entradas de sus transiciones puras y de sus escrituras (CSV,
// comprobantes, pago físico, monto) y el efecto de cada pago en la racha (spec-33). Lo de la pantalla Cartera vive en
// portfolio.types y las entradas de las piezas de la racha en creditStreak.types. Solo types (§2).
import type { Types } from "mongoose";
import type { CREDIT_PAYMENT_CLOSERS, CREDIT_PAYMENT_KINDS, CREDIT_STREAK_CHANGES } from "../shared/creditPayment.constants.js";
import type { CalendarDay } from "./date.types.js";

/** Cómo se aplicó un pago: `PROOF` (comprobante validado) o `PHYSICAL` ("Pago físico"). */
export type CreditPaymentKind = (typeof CREDIT_PAYMENT_KINDS)[number];

/** Por qué se cerró un pago: `PAYMENT` (quedó cubierto) o `CSV` (el CSV trajo otra fecha). */
export type CreditPaymentCloser = (typeof CREDIT_PAYMENT_CLOSERS)[number];

/**
 * Un pago aplicado: de qué tipo, el comprobante (si fue por comprobante), cuánto, el día en que se pagó (el de llegada
 * del comprobante en México, o el que se escribió en "Pago físico"), si fue a tiempo, quién lo aplicó y cuándo.
 */
export type CreditPaymentApplication = {
  kind: CreditPaymentKind;
  proofId: string | null;
  amount: number;
  paidOn: CalendarDay;
  onTime: boolean;
  by: string;
  at: Date;
};

/** Un cambio de monto con "Actualizar monto": quién, cuándo, de cuánto a cuánto. */
export type CreditAmountChange = {
  by: string;
  at: Date;
  from: number;
  to: number;
};

/** Lo que un pago le hace a la racha (spec-33): uno de `CREDIT_STREAK_CHANGES`. */
export type CreditStreakChange = (typeof CREDIT_STREAK_CHANGES)[number];

/**
 * Un efecto de un pago en la racha del perfil del piloto (spec-33): su clave única (la que impide aplicarlo dos veces
 * en el perfil), el cambio y cuándo quedó aplicado en el perfil (`null` = pendiente; el barrido lo reintenta).
 */
export type CreditStreakEffect = {
  key: string;
  change: CreditStreakChange;
  appliedAt: Date | null;
};

/**
 * El pago que toca de un crédito: su día normal (cadencia) y el día en que toca (corrido si fue festivo), el monto
 * original (del CSV), el actualizado (o `null`), el día en que se actualizó, lo aplicado y su detalle, y sus efectos en
 * la racha (spec-33; falta en los documentos de antes, por eso es opcional).
 */
export type CreditPaymentCycle = {
  scheduledDay: CalendarDay;
  dueDay: CalendarDay;
  originalAmount: number;
  currentAmount: number | null;
  amountUpdatedDay: CalendarDay | null;
  appliedTotal: number;
  applications: CreditPaymentApplication[];
  amountChanges: CreditAmountChange[];
  streakEffects?: CreditStreakEffect[];
};

/** Un pago ya cerrado: el ciclo como quedó, cuándo y por qué se cerró. */
export type ClosedCreditPayment = Omit<CreditPaymentCycle, "scheduledDay" | "amountUpdatedDay"> & {
  closedAt: Date;
  closedBy: CreditPaymentCloser;
};

/**
 * Lo que falta de un pago ya cerrado al que después le rechazaron un comprobante (spec-18, decisión 3): el día de ese
 * pago (el más viejo si hay varios) y cuánto falta. Se quita con "Pago físico" o con el siguiente CSV.
 */
export type CreditPaymentShortfall = {
  dueDay: CalendarDay;
  amount: number;
};

/** Todo el estado de la cartera de un crédito: el pago que toca, su historial y el faltante de un pago cerrado. */
export type CreditPaymentState = CreditPaymentCycle & {
  history: ClosedCreditPayment[];
  shortfall: CreditPaymentShortfall | null;
};

/** El documento de `CreditPayment` como sale de BD con `.lean()`; `revision` sube en cada escritura (§12). */
export type CreditPaymentLean = CreditPaymentState & {
  _id: Types.ObjectId;
  numeroCredito: string;
  revision: number;
  updatedAt: Date;
};

/** Entrada de `toCreditPaymentState`: el documento leído. */
export type CreditPaymentStateReadInput = {
  payment: CreditPaymentLean;
};

/** Entrada de la lectura del pago de un crédito por su número. */
export type CreditPaymentLookupInput = {
  numeroCredito: string;
};

/** Fecha y monto del pago de una fila del CSV ya leídos (spec-18): el día que toca y cuánto. */
export type CsvPayment = {
  dueDay: CalendarDay;
  amount: number;
};

/** Lectura de las columnas de pago de una fila: el pago (o `null` si no trae ninguna) o el motivo del rechazo. */
export type CsvPaymentOutcome = { ok: true; payment: CsvPayment | null } | { ok: false; reason: string };

/** Entrada de `readRowPayment`: las dos columnas de pago de la fila, como texto sin validar. */
export type CreditPaymentCsvRow = {
  fechaPago?: string;
  monto?: string;
};

/** Pago del CSV de un crédito ya validado, listo para escribir, con el índice de su fila (para los errores). */
export type CsvPaymentWrite = CsvPayment & {
  numeroCredito: string;
  fila: number;
};

/** Entrada de `writeCsvPayments`: los pagos válidos del CSV. */
export type CsvPaymentsWriteInput = {
  payments: readonly CsvPaymentWrite[];
};

/** Entrada de la escritura de un pago del CSV: el pago (con su fila) y el momento de la carga. */
export type CsvPaymentWriteInput = {
  payment: CsvPaymentWrite;
  now: Date;
};

/** Entrada de `applyCsvPayment`: el estado actual (`null` si el crédito aún no tiene cartera), el pago del CSV y ahora. */
export type CsvPaymentApplyInput = {
  state: CreditPaymentState | null;
  payment: CsvPayment;
  now: Date;
};

/** Entrada de las transiciones que reciben el estado y el momento actual. */
export type CreditPaymentStateInput = {
  state: CreditPaymentState;
  now: Date;
};

/**
 * Entrada de `closeIfCovered`: el estado, ahora y si cubrirlo cuenta para la racha (spec-33: sí cuando lo cubrieron
 * pagos o "Actualizar monto"; no cuando lo cubrió el CSV).
 */
export type CreditPaymentCloseInput = CreditPaymentStateInput & {
  countsForStreak: boolean;
};

/** Entrada de `applyPayment`: el estado, el pago a aplicar y ahora. */
export type CreditPaymentApplyInput = CreditPaymentStateInput & {
  application: CreditPaymentApplication;
};

/** Entrada de `updateAmount`: el estado, el monto nuevo, quién lo cambió y ahora. */
export type CreditAmountUpdateInput = CreditPaymentStateInput & {
  amount: number;
  by: string;
};

/** Entrada de `removeProofPayment`: el estado, el comprobante que se deshace y ahora. */
export type CreditProofRemovalInput = CreditPaymentStateInput & {
  proofId: string;
};

/** Entrada de `amountDueOf`: el pago (o el pago cerrado). */
export type CreditAmountDueInput = {
  cycle: Pick<CreditPaymentCycle, "originalAmount" | "currentAmount">;
};

/** Entrada de `pendingOf`: el pago que toca o uno ya cerrado. */
export type CreditPendingInput = {
  cycle: CreditPaymentCycle | ClosedCreditPayment;
};

/** Entrada de la apertura de un pago: su día normal, el día en que toca y el monto original. */
export type OpenCycleInput = {
  scheduledDay: CalendarDay;
  dueDay: CalendarDay;
  amount: number;
};

/** Entrada del cierre de un pago: el pago, cuándo se cierra y por qué. */
export type CloseCycleInput = {
  cycle: CreditPaymentCycle;
  closedAt: Date;
  closedBy: CreditPaymentCloser;
};

/** Entrada de la suma de un pago físico a un pago cerrado con faltante: el pago cerrado y lo que se le abona. */
export type ClosedApplicationInput = {
  closed: ClosedCreditPayment;
  application: CreditPaymentApplication;
};

/** Lo que dejó un pago físico al cubrir el faltante de un pago cerrado: el estado y lo que sobra para el que toca. */
export type ShortfallCoverage = {
  state: CreditPaymentState;
  rest: number;
};

/** Entrada de la resta de un comprobante en un pago (el que toca o uno cerrado). */
export type ProofCycleInput<TCycle> = {
  cycle: TCycle;
  proofId: string;
};

/** Entrada de la búsqueda de un comprobante ya aplicado (en el pago que toca o en el historial). */
export type ProofAppliedInput = {
  state: CreditPaymentState;
  proofId: string;
};

/** Un comprobante que queda validado: cuánto, el día en que llegó (México) y quién lo validó. */
export type ValidatedProofPayment = {
  amount: number;
  paidOn: CalendarDay;
  by: string;
};

/**
 * Entrada de `reviewProofPayment`: el estado, el comprobante, si antes estaba validado, cómo queda validado (`null` si
 * ya no queda validado) y ahora.
 */
export type ProofReviewStateInput = ProofAppliedInput & {
  wasValidated: boolean;
  validated: ValidatedProofPayment | null;
  now: Date;
};

/** Entrada de la suma de faltantes: el que ya había (si había) y el nuevo. */
export type ShortfallAddInput = {
  current: CreditPaymentShortfall | null;
  added: CreditPaymentShortfall;
};

/**
 * Cambio que se le hace al estado de un crédito: el estado nuevo, o `null` si no hay nada que cambiar (p. ej. ese
 * comprobante no estaba aplicado).
 */
export type CreditPaymentMutation = (state: CreditPaymentState) => CreditPaymentState | null;

/** Entrada de `mutateCreditPayment`: el crédito, el día que vio el panel (si aplica) y el cambio. */
export type CreditPaymentMutateInput = {
  numeroCredito: string;
  expectedDueDay?: CalendarDay;
  mutate: CreditPaymentMutation;
};

/** Desenlace de escribir un crédito: el documento como quedó, sin cartera, o el pago ya no es el que vio el panel. */
export type CreditPaymentMutateOutcome =
  | { kind: "SAVED"; payment: CreditPaymentLean }
  | { kind: "NOT_FOUND" }
  | { kind: "DUE_DAY_CHANGED" };

/** Entrada de `registerPhysicalPayment`: el crédito, el pago que vio, el día y monto pagados, y quién lo registró. */
export type PhysicalPaymentInput = {
  numeroCredito: string;
  dueDay: CalendarDay;
  paidOn: CalendarDay;
  amount: number;
  username: string;
};

/** Entrada de `changeAmountDue`: el crédito, el pago que vio, el monto nuevo y quién lo cambió. */
export type AmountDueChangeInput = {
  numeroCredito: string;
  dueDay: CalendarDay;
  amount: number;
  username: string;
};

/**
 * Lo que la cartera lee de un comprobante revisado: su id, su teléfono, el número de crédito que mandó el cliente (si
 * mandó), cuándo llegó y su estado antes de la revisión.
 */
export type ReviewedProof = {
  _id: Types.ObjectId;
  waId: string;
  numeroCredito?: string | null;
  createdAt: Date;
  status: string;
};

/** Entrada de la búsqueda del crédito que ya tiene aplicado un comprobante. */
export type ProofOwnerLookupInput = {
  proofId: string;
};

/** Entrada de `proofOwnerFilter`: los ids (en texto) de los comprobantes cuyo dueño se busca. */
export type ProofOwnerFilterInput = {
  proofIds: readonly string[];
};

/**
 * Entrada de `proofCandidateNumbers`: el crédito que ya tiene aplicado el comprobante (`null` si ninguno) y sus
 * créditos ligados en orden.
 */
export type ProofCandidateNumbersInput = {
  owner: string | null;
  linkedNumbers: readonly string[];
};

/** Entrada del cambio al primer crédito ligado con cartera: los números en orden y el cambio. */
export type LinkedProofMutationInput = {
  numbers: readonly string[];
  mutate: CreditPaymentMutation;
};

/**
 * Entrada de `applyProofReviewSafely`: el comprobante antes de la revisión, el número del crédito de su teléfono
 * (spec-16; `null` si no tiene), el monto validado (`null` si no quedó validado), quién lo revisó y ahora.
 */
export type ProofReviewPortfolioInput = {
  proof: ReviewedProof;
  phoneCreditNumber: string | null;
  validatedAmount: number | null;
  username: string;
  now: Date;
};

/** Entrada de `findProofPaymentDay` (spec-19): el comprobante que se rechaza y el crédito de su teléfono. */
export type ProofPaymentDayInput = Pick<ProofReviewPortfolioInput, "proof" | "phoneCreditNumber">;

/** Entrada de `readDuePayments`: los números de crédito de una lista. */
export type DuePaymentsInput = {
  numerosCredito: readonly string[];
};

/** Entrada de `linkedCreditNumbers`: el número que mandó el cliente (si mandó) y el crédito de su teléfono. */
export type LinkedCreditNumberInput = {
  proofNumber: string | null | undefined;
  phoneCreditNumber: string | null;
};

/** El pago que toca de un crédito para la línea de contexto al validar un comprobante (spec-18). */
export type DuePaymentDto = {
  dueDay: CalendarDay;
  amountDue: number;
  pending: number;
};

/** Entrada de `toDuePaymentDto`: el pago leído. */
export type DuePaymentDtoInput = {
  payment: CreditPaymentLean;
};
