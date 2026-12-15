// Transformaciones puras del catálogo de créditos (sin BD): validación de filas a cargar (con su teléfono, spec-16),
// lectura de la paginación del panel, filtro de búsqueda, salida al panel (lean → DTO) y el crédito de cada teléfono.
import type { QueryFilter } from "mongoose";
import { CREDIT_MISSING_COLUMN_REASONS, CREDIT_REQUIRED_COLUMNS } from "../shared/credit.constants.js";
import { CREDIT_NUMBER_MAX_LENGTH, CREDIT_NUMBER_MIN_LENGTH } from "../shared/limits.constants.js";
import type { TextInput } from "../types/text.types.js";
import type {
  ClientNumberCsvRow,
  CreditDto,
  CreditLean,
  CreditListDto,
  CreditListInput,
  CreditListQueryInput,
  CreditContact,
  CreditContactLookupInput,
  CreditContactRowsInput,
  CreditCsvLoadRow,
  CreditNumberInput,
  CreditListResult,
  CreditRowOutcome,
  CreditRowsClassification,
  CreditUpsertFields,
  UpsertCreditsInput
} from "../types/credit.types.js";
import type { WaId } from "../types/whatsapp.types.js";
import { normalizeCreditNumber, normalizeTo } from "../utils/normalize.js";
import { readPageWindow } from "../utils/pagination.js";
import { escapeRegex } from "../utils/textPatterns.js";
import { readRowSchedule } from "./creditPaymentCsv.mapper.js";
import { resolveRowWaId } from "./creditsCsv.mapper.js";

/**
 * El número de crédito (ya en solo dígitos) tiene un largo válido: de `CREDIT_NUMBER_MIN_LENGTH` a
 * `CREDIT_NUMBER_MAX_LENGTH` dígitos (spec-21). Una sola regla para la Cartera y el bot; que exista lo decide la
 * búsqueda.
 */
export function isValidCreditNumber(input: CreditNumberInput): boolean {
  const { length } = input.numeroCredito;
  return length >= CREDIT_NUMBER_MIN_LENGTH && length <= CREDIT_NUMBER_MAX_LENGTH;
}

/**
 * El número de cliente de la fila para guardar (spec-56), en solo dígitos: solo si el archivo trae la columna (formato
 * nuevo); si no, nada, para no borrar el guardado. Lo usan el catálogo y el perfil del piloto.
 */
export function toClientNumberField(input: ClientNumberCsvRow): Pick<CreditUpsertFields, "numeroCliente"> {
  return input.numeroCliente === undefined ? {} : { numeroCliente: normalizeCreditNumber({ text: input.numeroCliente }) };
}

/**
 * Valida una fila a cargar: número de crédito a solo dígitos, demás campos recortados. Si falta alguno, devuelve el
 * motivo de la primera columna vacía (en el orden de `CREDIT_REQUIRED_COLUMNS`). Después, su teléfono (spec-16): si
 * no es válido o sus dos columnas no coinciden, se rechaza; si no trae, se carga sin `waId` (no borra el guardado).
 * Por último, su pago (spec-18): fecha y monto válidos, ninguno (sin cartera), o se rechaza con su motivo; y su avance
 * (spec-42), que sin fecha y monto no tiene dónde guardarse (P1: se rechaza). Con el formato nuevo (spec-56) lleva
 * también su número de cliente en solo dígitos; su largo ya lo revisó la decisión de la fila (`classifyClientNumberRows`).
 */
export function toCreditFields(input: CreditCsvLoadRow): CreditRowOutcome {
  const fields: CreditUpsertFields = {
    numeroCredito: normalizeCreditNumber({ text: input.numeroCredito ?? "" }),
    nombre: (input.nombre ?? "").trim(),
    clabe: (input.clabe ?? "").trim(),
    referencia: (input.referencia ?? "").trim(),
    ...toClientNumberField(input)
  };
  const missing = CREDIT_REQUIRED_COLUMNS.find((column) => fields[column] === "");
  if (missing) return { ok: false, reason: CREDIT_MISSING_COLUMN_REASONS[missing] };

  const phone = resolveRowWaId(input);
  if (!phone.ok) return { ok: false, reason: phone.reason };
  const schedule = readRowSchedule(input);
  if (!schedule.ok) return schedule;
  const withPhone = phone.waId ? { ...fields, waId: phone.waId } : fields;
  return { ok: true, fields: withPhone, payment: schedule.payment, progress: schedule.progress };
}

/**
 * Separa las filas antes de escribir: las válidas (con su índice original, para ubicar después los errores de
 * `bulkWrite`) y las rechazadas con su motivo. `fila` es el índice en `input.rows`.
 */
export function classifyCreditRows(input: UpsertCreditsInput): CreditRowsClassification {
  const classification: CreditRowsClassification = { fields: [], rowIndexByOperation: [], errores: [], payments: [] };
  input.rows.forEach((row, index) => {
    const outcome = toCreditFields(row);
    if (!outcome.ok) {
      classification.errores.push({ fila: index, motivo: outcome.reason });
      return;
    }
    classification.fields.push(outcome.fields);
    classification.rowIndexByOperation.push(index);
    if (outcome.payment) {
      classification.payments.push({ ...outcome.payment, numeroCredito: outcome.fields.numeroCredito, fila: index, progress: outcome.progress });
    }
  });
  return classification;
}

/** Paginación y búsqueda del panel ya validadas: página ≥ 1, tamaño entre 1 y el tope, búsqueda recortada. */
export function toCreditListInput(input: CreditListQueryInput): CreditListInput {
  return { ...readPageWindow(input), search: String(input.search ?? "").trim() };
}

/**
 * Patrón de la búsqueda por número (de crédito o de cliente, spec-56 E1c): si trae dígitos se busca solo en sus
 * dígitos; si no, el texto tal cual como literal (escapado: `.` o `*` no son comodines, §24). Parcial: basta con que
 * aparezca. Lo comparten Créditos y la Cartera.
 */
export function creditNumberSearchPattern(input: TextInput): string {
  return escapeRegex({ text: normalizeCreditNumber(input) || input.text });
}

/** Filtro de la búsqueda de Créditos: el número de crédito o el de cliente con ese patrón. Sin búsqueda, sin filtro. */
export function toCreditSearchFilter(input: TextInput): QueryFilter<CreditLean> {
  if (!input.text) return {};
  const pattern = creditNumberSearchPattern(input);
  return { $or: [{ numeroCredito: { $regex: pattern } }, { numeroCliente: { $regex: pattern } }] };
}

/** Crédito para el panel: `_id` → `id` string y solo los campos que muestra la tabla. */
export function toCreditDto(input: CreditLean): CreditDto {
  return {
    id: input._id.toString(),
    numeroCredito: input.numeroCredito,
    numeroCliente: input.numeroCliente ?? null,
    nombre: input.nombre,
    clabe: input.clabe,
    referencia: input.referencia,
    activo: input.activo
  };
}

/** Página de créditos para el panel, con cada crédito ya como DTO. */
export function toCreditListDto(input: CreditListResult): CreditListDto {
  return {
    items: input.items.map((credit) => toCreditDto(credit)),
    total: input.total,
    page: input.page,
    pageSize: input.pageSize
  };
}

/** Las filas leídas por teléfono → su crédito para mostrar, por teléfono (ya en la forma 52 + 10 dígitos). */
export function toCreditContactsByWaId(input: CreditContactRowsInput): ReadonlyMap<WaId, CreditContact> {
  return new Map(
    input.rows.map((row) => [row._id, { creditName: row.creditName, creditNumber: row.creditNumber, clientNumber: row.clientNumber }])
  );
}

/** El crédito para mostrar de ese teléfono (se normaliza: "521…" encuentra al de "52…"); `null` si no tiene. */
export function creditContactOf(input: CreditContactLookupInput): CreditContact | null {
  return input.contacts.get(normalizeTo({ waId: input.waId })) ?? null;
}
