// Valores fijos del catálogo de créditos: columnas obligatorias, encabezados reconocidos del CSV y largo del número
// de crédito. Los límites del listado paginado viven en shared/pagination.constants.ts.
import type { CreditRowColumn } from "../types/credit.types.js";
import type { CreditsCsvColumn } from "../types/creditsCsv.types.js";

/** Columnas del catálogo que toda fila (y todo encabezado del CSV) debe traer, en el orden en que se validan. */
export const CREDIT_REQUIRED_COLUMNS: readonly CreditRowColumn[] = ["numeroCredito", "nombre", "clabe", "referencia"];

/** Motivo que ve el panel cuando una fila trae vacía (o inválida) esa columna obligatoria. */
export const CREDIT_MISSING_COLUMN_REASONS: Readonly<Record<CreditRowColumn, string>> = {
  numeroCredito: "numeroCredito vacío o inválido",
  nombre: "nombre requerido",
  clabe: "clabe requerida",
  referencia: "referencia requerida"
};

/**
 * Motivos de rechazo de una fila por su teléfono (spec-16, reglas 3 y 4b). El de `waId` es el que ya usaba el piloto.
 */
export const CREDIT_PHONE_REASONS = {
  numeroWhatsappInvalid: "NumeroWhatsapp inválido (usa 52 + 10 dígitos)",
  waIdInvalid: "waId inválido (usa 52 + 10 dígitos)",
  mismatch: "NumeroWhatsapp y waId no coinciden"
} as const;

/**
 * Columna que corresponde a cada encabezado del CSV, ya pasado por `toCsvHeaderKey` (sin acentos, mayúsculas,
 * espacios, `_` ni `-`). Encabezados fuera de aquí se ignoran.
 */
export const CREDITS_CSV_COLUMN_BY_HEADER: Readonly<Partial<Record<string, CreditsCsvColumn>>> = {
  numerocredito: "numeroCredito",
  nombre: "nombre",
  clabe: "clabe",
  referencia: "referencia",
  numerowhatsapp: "numeroWhatsapp",
  waid: "waId",
  limite: "limite",
  plazos: "plazos",
  nivel: "nivel",
  racha: "racha",
  renovaciones: "renovaciones",
  fechadepago: "fechaPago",
  fechapago: "fechaPago",
  monto: "monto"
};

/** Motivos de rechazo de una fila por su pago (textos de spec-18, "Formato del CSV"). */
export const CREDIT_PAYMENT_REASONS = {
  invalidDate: "Fecha de pago inválida (usa dd/mm/aaaa)",
  invalidAmount: "Monto inválido",
  /** El pago de la fila no se pudo escribir (otra escritura lo cambiaba a la vez). */
  writeFailed: "No se pudo cargar la fecha y el monto; vuelve a subir el CSV"
} as const;

/** Dígitos de un número de crédito (WD, spec-05: "son 6 dígitos"). */
export const CREDIT_NUMBER_LENGTH = 6;
