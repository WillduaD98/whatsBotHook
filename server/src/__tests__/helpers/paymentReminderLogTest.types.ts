// Types de los tests de la bitácora y el barrido de recordatorios de pago (spec-50 E3). Solo types (§2).
import type { CreditPaymentLean } from '../../types/creditPayment.types.js';
import type { PaymentReminderLogLean, PaymentReminderLogStatus, PaymentReminderTurn } from '../../types/paymentReminderLog.types.js';

/** Fila guardada en la BD falsa de `PaymentReminderLog`. */
export type FakeReminderLogRow = PaymentReminderLogLean;

/** Filtro con que paymentReminderLog.service lee y escribe: la clave, el estado y los rangos que usa. */
export type FakeReminderLogFilter = {
  numeroCredito?: string;
  dueDay?: string;
  turn?: PaymentReminderTurn | { $in: PaymentReminderTurn[] };
  day?: string;
  status?: PaymentReminderLogStatus | { $nin: PaymentReminderLogStatus[] };
  claimedAt?: { $lt: Date };
  /** spec-55 E2: el "una sola vez" del gancho (igual o `$in`). */
  hookOnceKey?: string | { $in: string[] };
};

/** Escritura: `$set` y, al insertar con upsert, `$setOnInsert`. */
export type FakeReminderLogUpdate = {
  $set?: Partial<FakeReminderLogRow>;
  $setOnInsert?: Partial<FakeReminderLogRow>;
  /** spec-55 E2: suelta el "una sola vez" del gancho. */
  $unset?: { hookOnceKey?: 1 };
};

/** Opciones de `updateOne` (upsert). */
export type FakeReminderLogOptions = {
  upsert?: boolean;
};

/** Entrada de `matchesReminderLogFilter`: la fila y el filtro. */
export type ReminderLogMatchInput = {
  row: FakeReminderLogRow;
  filter: FakeReminderLogFilter;
};

/** Entrada de `givenReminderLogRow`: la fila tal como quedaría guardada (lo que falte, con sus valores por defecto). */
export type GivenReminderLogRowInput = {
  row: Pick<FakeReminderLogRow, 'numeroCredito' | 'dueDay' | 'turn' | 'day' | 'status'> & Partial<FakeReminderLogRow>;
};

/** Entrada de `paymentDue` (paymentReminderTurn.mapper.test.ts): el día de pago y lo que cambia del pago de base. */
export type PaymentDueInput = {
  dueDay: string;
  overrides?: Partial<CreditPaymentLean>;
};

/** Entrada de `notSentRow` (paymentReminderLog.mapper.test.ts): el crédito, el turno y el motivo de la fila final. */
export type NotSentRowInput = {
  numeroCredito: string;
  turn: PaymentReminderTurn;
  reason: PaymentReminderLogLean['reason'];
};

/** Documento falso del arranque de los recordatorios (`PaymentReminderSettings`). */
export type FakeReminderSettings = {
  key: string;
  activeFrom: string;
};

/** Escritura del arranque: solo `$setOnInsert` (nunca sobrescribe). */
export type FakeReminderSettingsUpdate = {
  $setOnInsert: { activeFrom: string };
};

/** Entrada de `startSweep` (paymentReminderSweep.service.test.ts): el día de arranque guardado. */
export type StartSweepInput = {
  activeFrom: string;
};

/** Entrada de `passAt` (paymentReminderSweep.service.test.ts): la hora (ISO con zona de México) de la pasada. */
export type SweepPassInput = {
  at: string;
};
