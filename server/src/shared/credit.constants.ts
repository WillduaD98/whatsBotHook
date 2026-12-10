// Valores fijos del catálogo de créditos: columnas obligatorias, encabezados reconocidos del CSV (con los de avance,
// spec-42), motivos de rechazo de una fila y largo del número de crédito. Los límites del listado paginado viven en
// shared/pagination.constants.ts.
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
  monto: "monto",
  pagostotales: "pagosTotales",
  pagosrealizados: "pagosRealizados",
  saldo: "saldo"
};

/** Motivos de rechazo de una fila por su avance (spec-42, "Pagos totales", "Pagos realizados" y "Saldo"). */
export const CREDIT_PROGRESS_REASONS = {
  madeOverTotal: "Pagos realizados mayor que Pagos totales",
  totalInvalid: "Pagos totales inválido (usa un número entero ≥ 1)",
  madeInvalid: "Pagos realizados inválido (usa un número entero ≥ 0)",
  pairMissing: "Pagos totales y Pagos realizados van juntos",
  balanceInvalid: "Saldo inválido (usa un monto ≥ 0)",
  /** "Saldo" sin "Pagos totales" ni "Pagos realizados": sin ellos no hay avance donde guardarlo. */
  balanceAlone: "Saldo necesita Pagos totales y Pagos realizados",
  /** Sin fecha y monto no hay pago donde guardar el avance (P1). */
  paymentMissing: "Pagos totales y Pagos realizados necesitan Fecha de pago y Monto"
} as const;

/** Motivos de rechazo de una fila por su pago (textos de spec-18, "Formato del CSV"). */
export const CREDIT_PAYMENT_REASONS = {
  invalidDate: "Fecha de pago inválida (usa dd/mm/aaaa)",
  invalidAmount: "Monto inválido",
  /** El pago de la fila no se pudo escribir (otra escritura lo cambiaba a la vez). */
  writeFailed: "No se pudo cargar la fecha y el monto; vuelve a subir el CSV"
} as const;
