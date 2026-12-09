// Types del perfil de crédito del cliente (piloto de renovación): plazos y niveles permitidos, persistido, filas del
// CSV, validación, carga y búsquedas. Solo types (§2); los valores viven en shared/clienteCredito.constants.ts.
import type { InferSchemaType, Types } from "mongoose";
import type { ClienteCreditoSchema } from "../models/ClienteCredito.js";
import type { NIVELES_CONFIANZA, PLAZOS_SEMANAS } from "../shared/clienteCredito.constants.js";
import type { CreditLean, CreditPhoneCsvRow, UpsertCreditsError, UpsertCreditsResult } from "./credit.types.js";
import type { WaId } from "./whatsapp.types.js";

/** Plazo (en semanas) que se le puede autorizar a un cliente: uno de `PLAZOS_SEMANAS`. */
export type PlazoSemanas = (typeof PLAZOS_SEMANAS)[number];

/** Nivel de confianza del cliente: uno de `NIVELES_CONFIANZA` (1 Arranque → 4 Socio). */
export type NivelConfianza = (typeof NIVELES_CONFIANZA)[number];

/** Perfil tal como sale de BD con `.lean()`: derivado del schema para no re-tiparlo a mano. */
export type ClienteCreditoLean = InferSchemaType<typeof ClienteCreditoSchema> & { _id: Types.ObjectId };

/**
 * Columnas del piloto tal como llegan en el CSV de créditos (todo texto, sin validar), con los dos teléfonos de la
 * fila (spec-16). `racha` se acepta y se ignora: la calcula el sistema con los pagos (spec-33).
 */
export type ClienteCreditoCsvRow = CreditPhoneCsvRow & {
  numeroCredito?: string;
  limite?: string;
  plazos?: string;
  nivel?: string;
  racha?: string;
  renovaciones?: string;
};

/**
 * Perfil ya validado, listo para escribir. nivel/renovaciones vacíos en el CSV no se tocan (al crear usan su default);
 * la racha nunca la pone el CSV (spec-33: un perfil nuevo empieza en 0).
 */
export type ClienteCreditoInput = {
  waId: WaId;
  numeroCredito: string;
  limite: number;
  plazos: PlazoSemanas[];
  nivel?: NivelConfianza;
  renovaciones?: number;
};

/** Resultado de validar una fila del CSV: el perfil listo o el motivo (texto del panel) por el que se omite. */
export type ClienteCreditoRowOutcome = { ok: true; input: ClienteCreditoInput } | { ok: false; reason: string };

/** Entrada de la lectura de una celda opcional del CSV (vacía o ausente según la columna). */
export type CsvCellInput = {
  cell: string | undefined;
};

/** Entrada de la lectura de plazos: la celda y el límite ya validado (con límite 0 los plazos pueden ir vacíos). */
export type PlazosForLimitInput = CsvCellInput & {
  limite: number;
};

/** Campos obligatorios de una fila del piloto ya validados (base del perfil). */
type ClienteCreditoRequiredFields = Pick<ClienteCreditoInput, "waId" | "numeroCredito" | "limite" | "plazos">;

/** Resultado de validar los campos obligatorios: los campos listos o el motivo por el que se omite la fila. */
export type ClienteCreditoRequiredOutcome =
  | { ok: true; fields: ClienteCreditoRequiredFields }
  | { ok: false; reason: string };

/** Campos opcionales de una fila del piloto ya validados; `undefined` = no vino (no se toca en BD). */
type ClienteCreditoOptionalFields = Pick<ClienteCreditoInput, "nivel" | "renovaciones">;

/** Resultado de validar los campos opcionales: los campos o el motivo por el que se omite la fila. */
export type ClienteCreditoOptionalOutcome =
  | { ok: true; fields: ClienteCreditoOptionalFields }
  | { ok: false; reason: string };

/** Entrada de `classifyPilotRows` y de `loadClientesCreditoFromCsv`: las filas del CSV en su orden. */
export type PilotRowsInput = {
  rows: readonly ClienteCreditoCsvRow[];
};

/**
 * Filas del piloto separadas antes de tocar BD: cuántas traían datos del piloto, los perfiles válidos con la fila
 * original de cada uno (para regresar los errores de `bulkWrite` a su fila) y las rechazadas por validación.
 */
export type PilotRowsClassification = {
  received: number;
  profiles: ClienteCreditoInput[];
  rowIndexByOperation: number[];
  errores: UpsertCreditsError[];
};

/** Resumen de la carga del piloto que ve el panel: la misma forma que el de la carga del catálogo. */
export type ClienteCreditoLoadSummary = UpsertCreditsResult;

/** Entrada de las búsquedas por cliente: su waId (se normaliza: "521…" y "52…" son el mismo). */
export type ClienteCreditoLookupInput = {
  waId: WaId;
};

/** Filtro base de las búsquedas por cliente: el waId ya normalizado (52 + 10 dígitos). */
export type ClienteCreditoWaIdFilter = Pick<ClienteCreditoLean, "waId">;

/** Perfil del piloto y su crédito del catálogo; cada uno `null` si no existe. */
export type ClienteWithCredit = {
  cliente: ClienteCreditoLean | null;
  credit: CreditLean | null;
};
