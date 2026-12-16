// Types de la BD falsa del cambio de número y de la carga con el formato nuevo (spec-56 E1b-2) y de la captura de la
// renovación (spec-55 E3b-2). Solo types (CLAUDE.md §2).
import type { PlazoSemanas } from '../../types/clienteCredito.types.js';
import type { RenewalAppointmentStatus } from '../../types/renovacion.types.js';

/** Los modelos que toca el cambio de número de un crédito (y la carga del CSV que le sigue). */
export type FakeModelName = 'Credit' | 'CreditPayment' | 'PaymentReminderLog' | 'Message' | 'RenewalAppointment' | 'ClienteCredito';

/** Un documento guardado: solo los campos que leen o escriben la migración y la carga; `tag` lo distingue en el test. */
export type FakeNumberedDoc = {
  tag?: string;
  numeroCredito?: string;
  numeroCliente?: string | null;
  hookOnceKey?: string;
  waId?: string;
  phoneEditedAt?: Date | null;
  nombre?: string;
  activo?: boolean;
  settledAt?: Date | null;
  /** spec-55 E3b-2: los campos de la cita, del perfil y de la cartera que lee o escribe la captura. */
  _id?: string;
  status?: string;
  renewalApplied?: boolean;
  capturedCreditNumber?: string | null;
  monto?: number;
  plazoSemanas?: number;
  tasaSemanal?: number;
  cuotaSemanal?: number;
  nivel?: number;
  renovaciones?: number;
  racha?: number;
  fechaCita?: string | null;
  createdAt?: Date;
  updatedAt?: Date;
  limite?: number;
  plazos?: number[];
  clabe?: string;
  referencia?: string;
  scheduledDay?: string;
  dueDay?: string;
  originalAmount?: number;
  progressBase?: FakeProgressBase;
};

/** La base del avance de una cartera capturada (spec-55 E3b-2). */
export type FakeProgressBase = {
  totalPayments: number;
  paymentsMade: number;
  balance: number;
  loadedAt: Date;
};

/** Filtro por igualdad de la migración y de las cargas (`numeroCliente: null` = sin número de cliente). */
export type FakeNumberFilter = {
  numeroCredito?: string;
  /** spec-60: también "sin número de cliente" como `{ $in: [null, ""] }` (el filtro sin NumeroCliente de clientNumberMigration.service, withoutClientNumber). */
  numeroCliente?: string | null | { $in: Array<string | null> };
  hookOnceKey?: string;
  waId?: string;
};

/** Actualización de la migración y de las cargas: solo `$set`. */
export type FakeNumberUpdate = {
  $set: FakeNumberedDoc;
};

/** Cómo deshacer una escritura hecha dentro de una transacción. */
export type FakeUndo = () => void;

/** El trabajo de una transacción (`session.withTransaction`). */
export type FakeTransactionWork = () => Promise<void>;

/**
 * Sesión falsa de Mongo: cada escritura con `{ session }` guarda cómo deshacerse; si el trabajo de la transacción lanza,
 * se deshace todo (abort) y el error sube; si no, se confirma (commit).
 */
export type FakeSession = {
  id: number;
  undo: FakeUndo[];
  ended: boolean;
  withTransaction: (work: FakeTransactionWork) => Promise<void>;
  endSession: () => Promise<void>;
};

/** Opciones de una escritura (la sesión de su transacción, si la lleva). */
export type FakeWriteOptions = {
  session?: FakeSession;
};

/** Una escritura registrada: en qué modelo, con qué filtro y en qué sesión (`null` = fuera de transacción). */
export type FakeWriteRecord = {
  model: FakeModelName;
  filter: FakeNumberFilter;
  session: number | null;
};

/** Una operación de `bulkWrite` de la carga de siempre (upsert por número de crédito o por teléfono). */
export type FakeUpsertOperation = {
  updateOne: { filter: FakeUpsertFilter; update: FakeNumberUpdate };
};

/** Filtro de un upsert de la carga de siempre: por número de crédito (catálogo) o por teléfono (perfil). */
export type FakeUpsertFilter = {
  numeroCredito?: string;
  waId?: string;
};

/** Filtro de `readExistingNumbers` sobre Credit. */
export type FakeExistingCreditsFilter = {
  $or: [{ numeroCredito: { $in: string[] } }, { numeroCliente: { $in: string[] } }];
};

/** Filtro por lista de números (carteras de `readExistingNumbers` o liquidadas, teléfonos corregidos de `readEditedPhones`). */
export type FakeNumbersInFilter = {
  numeroCredito: { $in: string[] };
  phoneEditedAt?: { $ne: null };
  settledAt?: { $ne: null };
};

/**
 * Filtro de la traducción del número de cliente (spec-56 E1c): créditos activos de esos teléfonos por número de crédito
 * o por número de cliente; y el de `findCreditForPhone` (un número exacto).
 */
export type FakePhoneCreditsFilter = {
  numeroCredito?: string | { $in: string[] };
  numeroCliente?: { $in: string[] };
  activo: boolean;
  waId: { $in: string[] };
};

/** Filtro de `Credit.exists` del formato viejo: algún crédito con número de cliente. */
export type FakeClientNumberExistsFilter = {
  numeroCliente: { $type: 'string' };
};

/** Entrada de `failOn`: la escritura número `call` (desde 1) de ese modelo truena. */
export type FailOnInput = {
  model: FakeModelName;
  call: number;
};

/** Entrada de `givenDocs` / `docsOf`: el modelo (y, para sembrar, sus documentos como los deja la app). */
export type GivenDocsInput = {
  model: FakeModelName;
  docs: FakeNumberedDoc[];
};

/** Entrada de `docsOf`: el modelo a leer. */
export type DocsOfInput = {
  model: FakeModelName;
};

/** Entrada de `matches`: el documento y el filtro. */
export type FakeMatchInput = {
  doc: FakeNumberedDoc;
  filter: FakeNumberFilter;
};

/** Entrada de `write`: el modelo, si toca uno o todos, el filtro, el `$set` y la sesión (si la lleva). */
export type FakeWriteInput = {
  model: FakeModelName;
  many: boolean;
  filter: FakeNumberFilter;
  update: FakeNumberUpdate;
  options: FakeWriteOptions | undefined;
};

/** Entrada de `bulkUpsert`: el modelo y sus operaciones. */
export type FakeBulkUpsertInput = {
  model: FakeModelName;
  operations: FakeUpsertOperation[];
};

/** Entrada de `leanOf`: los documentos a regresar como `.lean()`. */
export type FakeLeanInput = {
  docs: FakeNumberedDoc[];
};

/** Entrada de `matchesPhoneCredit`: el crédito guardado y el filtro de la traducción o de `findCreditForPhone`. */
export type FakePhoneCreditMatchInput = {
  doc: FakeNumberedDoc;
  filter: FakePhoneCreditsFilter;
};

/** Filtro de `findUnsettledCreditForPhone` (spec-56 E2): todos los créditos de un WhatsApp, activos o no. */
export type FakePhoneOnlyFilter = {
  waId: { $in: string[] };
};

/** Entrada de `trackUndo`: la sesión de la escritura (si la lleva) y cómo deshacerla. */
export type TrackUndoInput = {
  session: FakeSession | undefined;
  undo: FakeUndo;
};

/** Filtro de la cita por id, con la marca (`renewalApplied: { $ne: true }`) al capturar. */
export type FakeAppointmentCaptureFilter = {
  _id: unknown;
  renewalApplied?: { $ne: true };
};

/** Filtro del perfil activo del teléfono (`activeClienteFilter`). */
export type FakeProfileFilter = {
  waId: string;
  activo?: boolean;
};

/** La etapa `$set` del pipeline con que la captura mueve el perfil (+1/+1, crédito nuevo y NumeroCliente si no tenía). */
export type FakeProfileCaptureUpdate = [{ $set: FakeProfileCaptureSet }];

/** Las expresiones del `$set` del perfil al capturar. */
export type FakeProfileCaptureSet = {
  renovaciones: FakeCounterExpression;
  nivel: FakeCounterExpression;
  numeroCredito?: { $literal: string };
  numeroCliente?: { $ifNull: ['$numeroCliente', { $literal: string }] };
};

/** Opciones de las escrituras de la captura (la sesión de su transacción). */
export type FakeCaptureOptions = {
  session?: FakeSession;
  updatePipeline?: boolean;
};

/** Entrada de `copyOf`: el documento a copiar (como `.lean()`), si lo hay. */
export type FakeCopyInput = {
  doc: FakeNumberedDoc | undefined;
};

/** Entrada de `profileOf`: el filtro del perfil. */
export type FakeProfileLookupInput = {
  filter: FakeProfileFilter;
};

/** Expresión de Mongo para el nivel o las renovaciones: +1 al entrar, o −1 con piso al deshacer (spec-55 E3a). */
export type FakeCounterExpression = { $add: [string, number] } | { $max: [number, { $subtract: [string, number] }] };

/** Entrada de `evaluateCounter`: el valor guardado y la expresión del pipeline. */
export type FakeCounterInput = {
  value: number;
  expression: FakeCounterExpression;
};

/** Entrada de `givenRenewal` (renewalCapture.service.test.ts): lo que cambia del crédito viejo y del perfil. */
export type RenewalCaptureFixtureInput = {
  oldCredit: FakeNumberedDoc;
  profile: FakeNumberedDoc;
};

/** La captura que manda el panel (spec-55 E3b-2): el cn, el desembolso, el monto y el plazo. */
export type RenewalCaptureFixture = {
  creditNumber: string;
  disbursementDay: string;
  amount: number;
  termWeeks: PlazoSemanas;
};

/** Entrada de `changeTo` (renewalCapture.service.test.ts): el estado nuevo y, al capturar, la captura. */
export type CaptureChangeInput = {
  status: RenewalAppointmentStatus;
  capture?: RenewalCaptureFixture;
};

/** Entrada de `send` (clientNumberConfirm.routes.test.ts): el CSV, si es la vista previa y el campo `confirmaciones`. */
export type ConfirmUploadInput = {
  csv: string;
  preview?: boolean;
  confirmations?: string;
};
