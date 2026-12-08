// Types del crédito (spec-15: un concepto = un archivo, todo en types/): el número de crédito que liga varios dominios
// y, del catálogo de créditos (`Credit`), la fila de carga, el resultado de la carga, la consulta paginada del panel y
// su DTO de salida. Solo types (§2).
import type { InferSchemaType, Types } from "mongoose";
import type { Credit } from "../models/Credit.js";
import type { ListPage, PageQueryInput, PageWindow } from "./pagination.types.js";

/**
 * Número de crédito del cliente (el `numeroCredito` del CSV de Créditos y de ClienteCredito): con él se ligan el
 * perfil del piloto, los datos de pago, los comprobantes y las citas de renovación. Hoy lo usa renovacion.types;
 * clienteCredito, cliente, credit y paymentProof.types lo repiten como `string` y se pasan a este type en su tarea
 * propia (deuda escrita en spec-12).
 */
export type CreditNumber = string;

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

/** Fila ya validada: número de crédito normalizado a dígitos y los demás campos recortados, todos con valor. */
export type CreditUpsertFields = Required<CreditRow>;

/** Resultado de validar una fila: los campos listos para escribir o el motivo por el que se omite. */
export type CreditRowOutcome = { ok: true; fields: CreditUpsertFields } | { ok: false; reason: string };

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

/** Entrada de `upsertCredits` y de `classifyCreditRows`: las filas a cargar, en el orden del CSV. */
export type UpsertCreditsInput = {
  rows: readonly CreditRow[];
};

/**
 * Filas separadas antes de tocar BD: los campos válidos, el índice original de cada uno (para regresar los errores
 * de `bulkWrite` a su fila) y las filas rechazadas por validación.
 */
export type CreditRowsClassification = {
  fields: CreditUpsertFields[];
  rowIndexByOperation: number[];
  errores: UpsertCreditsError[];
};

/** Entrada de `findCreditByNumber`: el número tal como se escribió (se compara solo en dígitos). */
export type FindCreditByNumberInput = {
  numeroCredito: string;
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
