// Types del crédito (spec-15: un concepto = un archivo, todo en types/): el número de crédito que liga varios dominios
// y, del catálogo de créditos (`Credit`), la fila de carga, el resultado de la carga, la consulta paginada del panel y
// su DTO de salida. Solo types (§2).
import type { InferSchemaType, Types } from "mongoose";
import type { Credit } from "../models/Credit.js";
import type { CreditPaymentCsvRow, CsvPayment, CsvPaymentWrite } from "./creditPayment.types.js";
import type { CsvPaymentProgress } from "./creditProgress.types.js";
import type { ListPage, PageQueryInput, PageWindow } from "./pagination.types.js";
import type { WaId } from "./whatsapp.types.js";

/**
 * Número de crédito del cliente (el `numeroCredito` del CSV de Créditos y de ClienteCredito): con él se ligan el
 * perfil del piloto, los datos de pago, los comprobantes y las citas de renovación. Hoy lo usa renovacion.types;
 * clienteCredito, cliente, credit y paymentProof.types lo repiten como `string` y se pasan a este type en su tarea
 * propia (deuda escrita en spec-12).
 */
export type CreditNumber = string;

/** Entrada de `isValidCreditNumber` (spec-21): el número de crédito ya en solo dígitos (`normalizeCreditNumber`). */
export type CreditNumberInput = {
  numeroCredito: CreditNumber;
};

/** Crédito tal como sale de BD con `.lean()`. */
export type CreditLean = InferSchemaType<typeof Credit.schema> & { _id: Types.ObjectId };

/** Una fila a cargar al catálogo, tal como llega del CSV (texto sin validar; puede faltar cualquier columna). */
export type CreditRow = {
  numeroCredito?: string;
  nombre?: string;
  clabe?: string;
  referencia?: string;
};

/** Columna del catálogo de créditos (las cuatro son obligatorias en el CSV). */
export type CreditRowColumn = keyof CreditRow;

/**
 * Las dos columnas de teléfono del CSV (spec-16): `NumeroWhatsapp` (52 + 10 dígitos) y `waId` (puede venir con el
 * "1" de 521). Texto sin validar; puede faltar cualquiera.
 */
export type CreditPhoneCsvRow = {
  numeroWhatsapp?: string;
  waId?: string;
};

/**
 * Una fila del CSV tal como la recibe la carga del catálogo: sus columnas, sus teléfonos (spec-16) y su pago que toca
 * (spec-18: "Fecha de pago" y "Monto").
 */
export type CreditCsvLoadRow = CreditRow & CreditPhoneCsvRow & CreditPaymentCsvRow;

/**
 * Teléfono de una fila ya resuelto (spec-16): el `WaId` (52 + 10 dígitos) o `null` si la fila no trae teléfono; o el
 * motivo por el que se rechaza la fila completa.
 */
export type RowWaIdOutcome = { ok: true; waId: WaId | null } | { ok: false; reason: string };

/**
 * Fila ya validada: número de crédito normalizado a dígitos y los demás campos recortados, todos con valor. `waId`
 * solo si la fila trajo teléfono (si no, no se manda y no borra el que ya estaba).
 */
export type CreditUpsertFields = Required<CreditRow> & { waId?: WaId };

/**
 * Resultado de validar una fila: los campos listos para escribir, su pago (spec-18; `null` si la fila no trae fecha ni
 * monto) y su avance (spec-42; `null` sin esas columnas), o el motivo por el que se omite.
 */
export type CreditRowOutcome =
  | { ok: true; fields: CreditUpsertFields; payment: CsvPayment | null; progress: CsvPaymentProgress | null }
  | { ok: false; reason: string };

/**
 * Fila que no se cargó y por qué. `fila` es el índice de la fila en lo que recibió la carga (los campos son el
 * contrato con el panel y quedan en español).
 */
export type UpsertCreditsError = {
  fila: number;
  motivo: string;
};

/** Resumen de una carga del catálogo que se muestra en el panel. */
export type UpsertCreditsResult = {
  recibidos: number;
  insertados: number;
  actualizados: number;
  omitidos: number;
  errores: UpsertCreditsError[];
};

/**
 * Resumen de la carga del catálogo (no del piloto): el de siempre, cuántos créditos conservaron su pago porque el CSV
 * traía la fecha de un pago ya cubierto (spec-41) y cuántos conservaron su avance porque el archivo traía menos pagos
 * realizados de los que ya llevaba el sistema (spec-42, borde 3).
 */
export type CreditCatalogLoadResult = UpsertCreditsResult & {
  keptCoveredPayments: number;
  keptProgress: number;
};

/**
 * Lo que dejó la escritura de los pagos del CSV: las filas que no se pudieron escribir, cuántas conservaron su pago
 * (spec-41) y cuántas conservaron su avance porque el archivo traía menos pagos realizados (spec-42, borde 3).
 */
export type CsvPaymentsWriteResult = {
  errores: UpsertCreditsError[];
  keptCoveredPayments: number;
  keptProgress: number;
};

/** Entrada de `upsertCredits` y de `classifyCreditRows`: las filas a cargar, en el orden del CSV. */
export type UpsertCreditsInput = {
  rows: readonly CreditCsvLoadRow[];
};

/** Nombre y número del crédito ligado a un teléfono, para mostrar en el panel (spec-16). */
export type CreditContact = {
  creditName: string;
  creditNumber: string;
};

/** Una fila de la lectura por teléfonos: el teléfono (`_id` del `$group`) y su crédito para mostrar. */
export type CreditContactRow = CreditContact & {
  _id: WaId;
};

/** Entrada de `readCreditNamesByWaId` y de su pipeline: los teléfonos de una lista (en cualquier forma). */
export type CreditContactsInput = {
  waIds: readonly WaId[];
};

/** Entrada de `toCreditContactsByWaId`: las filas leídas. */
export type CreditContactRowsInput = {
  rows: readonly CreditContactRow[];
};

/** Entrada de `creditContactOf`: los créditos leídos por teléfono y el teléfono que se busca (en cualquier forma). */
export type CreditContactLookupInput = {
  contacts: ReadonlyMap<WaId, CreditContact>;
  waId: WaId;
};

/**
 * Filas separadas antes de tocar BD: los campos válidos, el índice original de cada uno (para regresar los errores
 * de `bulkWrite` a su fila) y las filas rechazadas por validación.
 */
export type CreditRowsClassification = {
  fields: CreditUpsertFields[];
  rowIndexByOperation: number[];
  errores: UpsertCreditsError[];
  /** Los pagos de las filas válidas que traen fecha y monto (spec-18), con su fila. */
  payments: CsvPaymentWrite[];
};

/** Entrada de `findCreditByNumber`: el número tal como se escribió (se compara solo en dígitos). */
export type FindCreditByNumberInput = {
  numeroCredito: string;
};

/**
 * Entrada de `findCreditForPhone` (spec-48): el número tal como se escribió y el WhatsApp que escribe (el 52 y el 521
 * cuentan como el mismo).
 */
export type CreditForPhoneInput = FindCreditByNumberInput & {
  waId: WaId;
};

/** Entrada de `listCredits`: la página ya validada y la búsqueda por número de crédito. */
export type CreditListInput = PageWindow & {
  /** Texto buscado ya recortado; vacío = sin filtro. */
  search: string;
};

/** Parámetros crudos del query string de `GET /api/credits`, antes de validarlos (frontera, §17). */
export type CreditListQueryInput = PageQueryInput & {
  search: unknown;
};

/** Página de créditos tal como sale de BD. */
export type CreditListResult = ListPage<CreditLean>;

/** Crédito tal como lo ve el panel: solo lo que muestra la tabla más su `id` (sin `_id`, `__v` ni fechas). */
export type CreditDto = {
  id: string;
  numeroCredito: string;
  nombre: string;
  clabe: string;
  referencia: string;
  activo: boolean;
};

/** Respuesta de `GET /api/credits`. */
export type CreditListDto = ListPage<CreditDto>;
