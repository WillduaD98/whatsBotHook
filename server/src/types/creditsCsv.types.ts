// Formas del CSV de Créditos (catálogo de Credit + columnas opcionales del piloto ClienteCredito) y las entradas
// de su mapper. Solo types (§2).
import type { ClienteCreditoCsvRow, ClienteCreditoLoadSummary } from "./clienteCredito.types.js";
import type {
  ClientNumberCsvRow,
  CreditCatalogLoadResult,
  CreditRowColumn,
  UpsertCreditsError,
  UpsertCreditsResult
} from "./credit.types.js";
import type { CreditPaymentCsvRow } from "./creditPayment.types.js";

/**
 * Cada columna conocida del CSV: las del Credit (obligatorias), las del piloto, las del pago (spec-18, opcionales) y
 * el número de cliente (spec-56, el formato nuevo).
 */
export type CreditsCsvColumn = CreditRowColumn | keyof ClienteCreditoCsvRow | keyof CreditPaymentCsvRow | keyof ClientNumberCsvRow;

/** Columna de cada posición del encabezado; `null` = columna desconocida (se ignora). */
type CreditsCsvHeaderColumns = Array<CreditsCsvColumn | null>;

/** Una fila ya separada por columna conocida (todo texto, sin validar). */
export type CreditsCsvRow = Partial<Record<CreditsCsvColumn, string>>;

/** Entrada de la alineación de una fila: las columnas del encabezado y las celdas de esa fila. */
export type CsvRowCellsInput = {
  columns: CreditsCsvHeaderColumns;
  cells: string[];
};

/** Resultado de alinear una fila con el encabezado: las celdas ya alineadas o por qué se rechaza. */
export type CreditsCsvRowAlignment = { ok: true; cells: string[] } | { ok: false; reason: string };

/** Entrada de `prepareCsvRows`: las columnas del encabezado y las filas de datos (sin el encabezado). */
export type PrepareCsvRowsInput = {
  columns: CreditsCsvHeaderColumns;
  dataRows: string[][];
};

/** Filas listas para cargar + la fila original del CSV de cada una + las filas rechazadas por formato. */
export type CreditsCsvPrepared = {
  rows: CreditsCsvRow[];
  originalRowIndexes: number[];
  formatErrors: UpsertCreditsError[];
};

/** Lo común de los resúmenes de carga (Credit y piloto) que se ajusta al reportar filas al panel. */
export type CreditsCsvLoadSummary = Pick<UpsertCreditsResult, "recibidos" | "omitidos" | "errores">;

/**
 * Entrada de `adjustCsvSummary`: el resumen de una carga, la fila original del CSV de cada fila que recibió y las
 * filas rechazadas por formato que no llegaron a esa carga (solo se suman al resumen del catálogo).
 */
export type AdjustCsvSummaryInput<TSummary extends CreditsCsvLoadSummary> = {
  summary: TSummary;
  originalRowIndexes: number[];
  formatErrors?: UpsertCreditsError[];
};

/** Entrada de `readCsvHeader`: la primera fila del CSV, tal cual. */
export type CsvHeaderInput = {
  headerRow: string[];
};

/** Resultado de leer el encabezado: la columna de cada posición, o las columnas obligatorias que faltan. */
export type CreditsCsvHeaderOutcome =
  | { ok: true; columns: CreditsCsvHeaderColumns }
  | { ok: false; missing: CreditRowColumn[] };

/** Entrada de `readCreditsCsvFile`: el archivo que dejó multer en `req.file` (puede faltar). */
export type CreditsCsvFileInput = {
  file: Pick<Express.Multer.File, "buffer"> | undefined;
};

/** Resultado de leer el CSV completo: las filas preparadas, o el mensaje (400) de por qué no se puede cargar. */
export type CreditsCsvReadOutcome = { ok: true; prepared: CreditsCsvPrepared } | { ok: false; message: string };

/**
 * Respuesta de `POST /api/credits/upload`: el resumen del catálogo (con los pagos ya cubiertos que se conservaron,
 * spec-41) más el del piloto.
 */
export type CreditsCsvUploadSummary = CreditCatalogLoadResult & {
  piloto: ClienteCreditoLoadSummary;
};

/** Entrada de `loadCreditsCsv`: las filas ya preparadas del CSV. */
export type CreditsCsvLoadInput = {
  rows: readonly CreditsCsvRow[];
};

/** Lo que regresó cada carga del CSV: la del catálogo (con su cartera) y la del piloto. */
export type CreditsCsvLoadResults = {
  credits: CreditCatalogLoadResult;
  piloto: ClienteCreditoLoadSummary;
};

/** Entrada de `toCreditsCsvUploadSummary`: las filas preparadas y lo que regresó cada carga. */
export type CreditsCsvUploadSummaryInput = CreditsCsvLoadResults & {
  prepared: CreditsCsvPrepared;
};
