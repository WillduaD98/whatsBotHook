// Prepara el CSV de Créditos antes de cargarlo (puro, sin BD): reconoce el encabezado, alinea cada fila con él
// para que un valor nunca caiga en la columna equivocada, reporta las filas que no se pueden alinear, resuelve el
// teléfono de cada fila (el mismo para el catálogo y para el piloto, spec-16) y arma el resumen que ve el panel.
import { CREDIT_PHONE_REASONS, CREDIT_REQUIRED_COLUMNS, CREDITS_CSV_COLUMN_BY_HEADER } from "../shared/credit.constants.js";
import type { CsvCellInput } from "../types/clienteCredito.types.js";
import type { CreditPhoneCsvRow, RowWaIdOutcome } from "../types/credit.types.js";
import type { TextInput } from "../types/text.types.js";
import type { WaId } from "../types/whatsapp.types.js";
import type {
  AdjustCsvSummaryInput,
  CreditsCsvFileInput,
  CreditsCsvHeaderOutcome,
  CreditsCsvLoadSummary,
  CreditsCsvPrepared,
  CreditsCsvReadOutcome,
  CreditsCsvRow,
  CreditsCsvRowAlignment,
  CreditsCsvUploadSummary,
  CreditsCsvUploadSummaryInput,
  CsvHeaderInput,
  CsvRowCellsInput,
  PrepareCsvRowsInput
} from "../types/creditsCsv.types.js";
import { parseCsv } from "../utils/csv.js";
import { normalizeCreditNumber, normalizeTo, toCsvHeaderKey } from "../utils/normalize.js";
import { isMexicanWaId } from "../utils/textPatterns.js";
import { isPlazoSemanas } from "./clienteCredito.mapper.js";

/**
 * Celda de teléfono → `WaId` en la forma que guardan Conversation, Credit y el piloto (52 + 10 dígitos); acepta
 * "521…", espacios o guiones. `null` si no da un teléfono mexicano.
 */
export function parseWaId(input: CsvCellInput): WaId | null {
  const normalized = normalizeTo({ waId: normalizeCreditNumber({ text: input.cell ?? "" }) });
  return isMexicanWaId({ text: normalized }) ? normalized : null;
}

/** La celda trae algo escrito (aunque no sea un teléfono válido); vacía o solo espacios no cuenta. */
function hasPhoneCell(input: CsvCellInput): boolean {
  return (input.cell ?? "").trim() !== "";
}

/**
 * Teléfono de la fila, resuelto una sola vez para las dos cargas (spec-16): `NumeroWhatsapp`, o `waId` si aquel viene
 * vacío. Sin ninguno, `null` (no es error). El que se usa inválido, o los dos presentes y distintos ya normalizados,
 * rechazan la fila completa con su motivo.
 */
export function resolveRowWaId(input: CreditPhoneCsvRow): RowWaIdOutcome {
  const hasNumero = hasPhoneCell({ cell: input.numeroWhatsapp });
  const hasWaId = hasPhoneCell({ cell: input.waId });
  if (!hasNumero && !hasWaId) return { ok: true, waId: null };

  const waId = parseWaId({ cell: hasNumero ? input.numeroWhatsapp : input.waId });
  if (!waId) return { ok: false, reason: hasNumero ? CREDIT_PHONE_REASONS.numeroWhatsappInvalid : CREDIT_PHONE_REASONS.waIdInvalid };
  if (hasNumero && hasWaId && parseWaId({ cell: input.waId }) !== waId) return { ok: false, reason: CREDIT_PHONE_REASONS.mismatch };
  return { ok: true, waId };
}

/**
 * Columna de cada posición del encabezado (sin importar acentos, mayúsculas, espacios, `_` ni `-`), o las columnas
 * obligatorias del catálogo que no vienen.
 */
export function readCsvHeader(input: CsvHeaderInput): CreditsCsvHeaderOutcome {
  const columns = input.headerRow.map((header) => CREDITS_CSV_COLUMN_BY_HEADER[toCsvHeaderKey({ text: header })] ?? null);
  const missing = CREDIT_REQUIRED_COLUMNS.filter((column) => !columns.includes(column));
  return missing.length > 0 ? { ok: false, missing } : { ok: true, columns };
}

/**
 * Si la fila trae columnas de más, la única coma permitida sin comillas es la de `plazos` ("4,8,12"): se juntan en
 * "4|8|12" solo si TODAS las celdas sobrantes son plazos válidos. Si no, se rechaza la fila completa. Las celdas
 * vacías de más tampoco se recortan: un nombre con coma y columnas del piloto vacías se vería igual.
 */
export function alignCsvRow(input: CsvRowCellsInput): CreditsCsvRowAlignment {
  const { columns, cells } = input;
  const extra = cells.length - columns.length;
  if (extra <= 0) return { ok: true, cells };

  const plazosIndex = columns.indexOf("plazos");
  const parts = plazosIndex >= 0 ? cells.slice(plazosIndex, plazosIndex + extra + 1) : [];
  const allArePlazos = parts.length === extra + 1 && parts.every((part) => isPlazoSemanas(Number(part.trim())));
  if (!allArePlazos) {
    return { ok: false, reason: `La fila tiene ${extra} columna(s) de más: revisa que ningún campo (ej. nombre) lleve comas` };
  }

  const plazos = parts.map((part) => part.trim()).join("|");
  return { ok: true, cells: [...cells.slice(0, plazosIndex), plazos, ...cells.slice(plazosIndex + extra + 1)] };
}

/** Una fila de celdas → objeto por columna conocida; las columnas desconocidas se ignoran. */
function toCsvRow(input: CsvRowCellsInput): CreditsCsvRow {
  const row: CreditsCsvRow = {};
  input.columns.forEach((column, index) => {
    if (column) row[column] = input.cells[index] ?? "";
  });
  return row;
}

/** Alinea todas las filas de datos; el índice (en errores y en `originalRowIndexes`) es el de la fila de datos del CSV. */
export function prepareCsvRows(input: PrepareCsvRowsInput): CreditsCsvPrepared {
  const prepared: CreditsCsvPrepared = { rows: [], originalRowIndexes: [], formatErrors: [] };
  input.dataRows.forEach((cells, fila) => {
    const aligned = alignCsvRow({ columns: input.columns, cells });
    if (!aligned.ok) {
      prepared.formatErrors.push({ fila, motivo: aligned.reason });
      return;
    }
    prepared.rows.push(toCsvRow({ columns: input.columns, cells: aligned.cells }));
    prepared.originalRowIndexes.push(fila);
  });
  return prepared;
}

/**
 * Lee el CSV completo: separa celdas, reconoce el encabezado y alinea las filas. Si está vacío o le faltan columnas
 * obligatorias, devuelve el mensaje que ve el panel.
 */
export function readCreditsCsv(input: TextInput): CreditsCsvReadOutcome {
  const [headerRow, ...dataRows] = parseCsv(input);
  if (!headerRow) return { ok: false, message: "El CSV está vacío" };

  const header = readCsvHeader({ headerRow });
  if (!header.ok) return { ok: false, message: `Encabezados faltantes: ${header.missing.join(", ")}` };
  return { ok: true, prepared: prepareCsvRows({ columns: header.columns, dataRows }) };
}

/**
 * El archivo subido (carga y vista previa): sin archivo, el mismo 400 de siempre ("file is required"); con archivo, se
 * lee como CSV (`readCreditsCsv`).
 */
export function readCreditsCsvFile(input: CreditsCsvFileInput): CreditsCsvReadOutcome {
  const { file } = input;
  if (!file || !Buffer.isBuffer(file.buffer)) return { ok: false, message: "file is required" };
  return readCreditsCsv({ text: file.buffer.toString("utf8") });
}

/**
 * Las cargas numeran sus errores por posición en las filas que recibieron; aquí se regresan a la fila real del CSV
 * y se suman las filas rechazadas por formato (que no llegaron a ninguna carga).
 */
export function adjustCsvSummary<TSummary extends CreditsCsvLoadSummary>(input: AdjustCsvSummaryInput<TSummary>): TSummary {
  const { summary, originalRowIndexes, formatErrors = [] } = input;
  const errores = summary.errores.map((error) => ({ ...error, fila: originalRowIndexes[error.fila] ?? error.fila }));
  return {
    ...summary,
    recibidos: summary.recibidos + formatErrors.length,
    omitidos: summary.omitidos + formatErrors.length,
    errores: [...formatErrors, ...errores].sort((a, b) => a.fila - b.fila)
  };
}

/** Respuesta de la carga: el resumen del catálogo (con las filas rechazadas por formato) más el del piloto. */
export function toCreditsCsvUploadSummary(input: CreditsCsvUploadSummaryInput): CreditsCsvUploadSummary {
  const { prepared } = input;
  return {
    ...adjustCsvSummary({
      summary: input.credits,
      originalRowIndexes: prepared.originalRowIndexes,
      formatErrors: prepared.formatErrors
    }),
    piloto: adjustCsvSummary({ summary: input.piloto, originalRowIndexes: prepared.originalRowIndexes })
  };
}
