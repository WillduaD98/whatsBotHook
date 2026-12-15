// Valores fijos del catálogo de créditos: columnas obligatorias, encabezados reconocidos del CSV (con los de avance,
// spec-42), motivos de rechazo de una fila y largo del número de crédito. Los límites del listado paginado viven en
// shared/pagination.constants.ts.
import type { CreditRowColumn } from "../types/credit.types.js";
import {
  CLIENT_NUMBER_MAX_LENGTH,
  CLIENT_NUMBER_MIN_LENGTH,
  CREDIT_NUMBER_MAX_LENGTH,
  CREDIT_NUMBER_MIN_LENGTH
} from "./limits.constants.js";
import type { CreditsCsvColumn } from "../types/creditsCsv.types.js";

/** Cómo se nombra el número de crédito en todo texto que ve el panel (spec-56; aprobado por WD 2026-12-15). */
export const CREDIT_NUMBER_LABEL = "NumeroCredito";

/**
 * Cómo se nombra el número de cliente en todo texto que ve el panel, y la columna del CSV (spec-56; aprobado por WD
 * 2026-12-15).
 */
export const CLIENT_NUMBER_LABEL = "NumeroCliente";

/** Columnas del catálogo que toda fila (y todo encabezado del CSV) debe traer, en el orden en que se validan. */
export const CREDIT_REQUIRED_COLUMNS: readonly CreditRowColumn[] = ["numeroCredito", "nombre", "clabe", "referencia"];

/** Motivo que ve el panel cuando una fila trae vacía (o inválida) esa columna obligatoria. */
export const CREDIT_MISSING_COLUMN_REASONS: Readonly<Record<CreditRowColumn, string>> = {
  numeroCredito: `${CREDIT_NUMBER_LABEL} vacío o inválido`,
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
  numerodecredito: "numeroCredito",
  numerocliente: "numeroCliente",
  numerodecliente: "numeroCliente",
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

/**
 * Motivos de rechazo de una fila del CSV con el formato nuevo, por su número de cliente o su número de crédito
 * (spec-56; textos aprobados por WD, 2026-12-15). La fila se salta y el resto se carga.
 */
export const CLIENT_NUMBER_REASONS = {
  clientNumberInvalid: `${CLIENT_NUMBER_LABEL} vacío o inválido (solo números, de ${CLIENT_NUMBER_MIN_LENGTH} a ${CLIENT_NUMBER_MAX_LENGTH})`,
  creditNumberInvalid: `${CREDIT_NUMBER_LABEL} inválido (solo números, de ${CREDIT_NUMBER_MIN_LENGTH} a ${CREDIT_NUMBER_MAX_LENGTH})`,
  clientNumberRepeated: `${CLIENT_NUMBER_LABEL} repetido en el archivo`,
  creditNumberRepeated: `${CREDIT_NUMBER_LABEL} repetido en el archivo`,
  /** El número de crédito de la fila es el número de cliente de otra fila del mismo archivo (se rechazan las dos). */
  chained: `El ${CREDIT_NUMBER_LABEL} de esta fila es el ${CLIENT_NUMBER_LABEL} de otra fila`,
  creditNumberTaken: `Ese ${CREDIT_NUMBER_LABEL} ya es de otro cliente`,
  /** Fila nueva cuyo número de cliente ya tiene un crédito activo sin liquidar (spec-55 E3b; aprobado por WD 2026-12-15). */
  clientNumberHasCurrentCredit: `Ese ${CLIENT_NUMBER_LABEL} ya tiene un crédito vigente con otro ${CREDIT_NUMBER_LABEL}`
} as const;

/** La vista previa recibió un CSV sin la columna NumeroCliente (spec-56; texto aprobado por WD, 2026-12-15). */
export const NEW_FORMAT_REQUIRED_MESSAGE = `Este archivo no trae la columna ${CLIENT_NUMBER_LABEL}; la vista previa es para el formato nuevo.`;

/** Motivos de rechazo de una fila por su pago (textos de spec-18, "Formato del CSV"). */
export const CREDIT_PAYMENT_REASONS = {
  invalidDate: "Fecha de pago inválida (usa dd/mm/aaaa)",
  invalidAmount: "Monto inválido",
  /** El pago de la fila no se pudo escribir (otra escritura lo cambiaba a la vez). */
  writeFailed: "No se pudo cargar la fecha y el monto; vuelve a subir el CSV"
} as const;
