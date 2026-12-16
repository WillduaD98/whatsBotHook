// Types del crédito (spec-15: un concepto = un archivo, todo en types/): el número de crédito que liga varios dominios
// y, del catálogo de créditos (`Credit`), la fila de carga, el resultado de la carga, la consulta paginada del panel y
// su DTO de salida. Solo types (§2).
import type { InferSchemaType, Types } from "mongoose";
import type { Credit } from "../models/Credit.js";
import type { CreditPaymentCsvRow, CsvPayment, CsvPaymentWrite } from "./creditPayment.types.js";
import type { CsvPaymentProgress } from "./creditProgress.types.js";
import type { ListPage, PageQueryInput, PageWindow } from "./pagination.types.js";
import type { ClientNumber, CreditNumber } from "./creditNumber.types.js";
import type { WaId } from "./whatsapp.types.js";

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
 * La columna "Número de cliente" del CSV con el formato nuevo (spec-56): texto sin validar. En la primera carga es el
 * número de crédito de hoy.
 */
export type ClientNumberCsvRow = {
  numeroCliente?: string;
};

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
 * (spec-18: "Fecha de pago" y "Monto"), y su número de cliente si el archivo es del formato nuevo (spec-56).
 */
export type CreditCsvLoadRow = CreditRow & CreditPhoneCsvRow & CreditPaymentCsvRow & ClientNumberCsvRow;

/**
 * Teléfono de una fila ya resuelto (spec-16): el `WaId` (52 + 10 dígitos) o `null` si la fila no trae teléfono; o el
 * motivo por el que se rechaza la fila completa.
 */
export type RowWaIdOutcome = { ok: true; waId: WaId | null } | { ok: false; reason: string };

/**
 * Fila ya validada: número de crédito normalizado a dígitos y los demás campos recortados, todos con valor. `waId`
 * solo si la fila trajo teléfono (si no, no se manda y no borra el que ya estaba). `numeroCliente` solo si el archivo
 * es del formato nuevo (spec-56), ya en solo dígitos; con el formato viejo no se manda y no borra el guardado.
 */
export type CreditUpsertFields = Required<CreditRow> & { waId?: WaId; numeroCliente?: ClientNumber };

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

/**
 * Nombre y número del crédito ligado a un teléfono, para mostrar en el panel (spec-16), con su número de cliente
 * (spec-56 E1c; `null` si todavía no tiene).
 */
export type CreditContact = {
  creditName: string;
  creditNumber: CreditNumber;
  clientNumber: ClientNumber | null;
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
  numeroCredito: CreditNumber;
  /** Su número de cliente (spec-56 E1c); `null` si todavía no tiene. */
  numeroCliente: ClientNumber | null;
  nombre: string;
  clabe: string;
  referencia: string;
  activo: boolean;
};

/** Entrada de `readClientNumbersByCreditNumber`: los números de crédito cuyo número de cliente se lee (spec-56 E1c). */
export type CreditClientNumbersInput = {
  numerosCredito: readonly CreditNumber[];
};

/** Lo que se lee de un crédito para saber su número de cliente: su número y el de cliente (spec-56 E1c). */
export type CreditClientNumberLean = Pick<CreditLean, "numeroCredito" | "numeroCliente">;

/** Respuesta de `GET /api/credits`. */
export type CreditListDto = ListPage<CreditDto>;

/**
 * Código de cada error de la carga de créditos (texto y código HTTP en errors/CreditsErrores.ts): `FORMATO_ANTERIOR` =
 * llegó un archivo sin "Número de cliente" cuando ya hay créditos con él (spec-56 E1b); `CARGA_EN_CURSO` = otra carga
 * tiene la marca vigente, o la pasada en curso de los barridos no terminó a tiempo (spec-56 E1b-1); `DATOS_INVALIDOS`
 * = las confirmaciones de "mismo cliente" no tienen la forma exigida o nombran una fila que no existe o repetida (spec-60).
 */
export type CreditsErrorCode = "FORMATO_ANTERIOR" | "CARGA_EN_CURSO" | "DATOS_INVALIDOS";

/** Entrada de `CreditsError`: qué desenlace de error fue. */
export type CreditsErrorInput = {
  creditsCode: CreditsErrorCode;
};
