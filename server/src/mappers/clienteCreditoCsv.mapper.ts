// Convierte las columnas del piloto del CSV de créditos en perfiles ClienteCredito validados (puro, sin BD). Los
// motivos de rechazo son el texto que ve quien sube el CSV en el panel.
import type {
  ClienteCreditoCsvRow,
  ClienteCreditoOptionalOutcome,
  ClienteCreditoRequiredOutcome,
  ClienteCreditoRowOutcome,
  CsvCellInput,
  PilotRowsClassification,
  PilotRowsInput,
  PlazoSemanas,
  PlazosForLimitInput
} from "../types/clienteCredito.types.js";
import { CREDIT_MISSING_COLUMN_REASONS, CREDIT_PHONE_REASONS } from "../shared/credit.constants.js";
import { MAX_LOYALTY_LEVEL_NUMBER } from "../shared/limits.constants.js";
import { MIN_LOYALTY_LEVEL } from "../shared/loyaltyLevel.constants.js";
import { isCapturedLoyaltyLevel } from "../utils/loyaltyLevel.js";
import { parseMonto } from "../utils/money.js";
import { normalizeCreditNumber, splitListCell } from "../utils/normalize.js";
import { isUnsignedInteger } from "../utils/textPatterns.js";
import { isPlazoSemanas } from "./clienteCredito.mapper.js";
import { toClientNumberField } from "./credit.mapper.js";
import { resolveRowWaId } from "./creditsCsv.mapper.js";

/**
 * Columnas que hacen que una fila sea del piloto (además de su Credit). El teléfono solo ya no cuenta (spec-16): una
 * fila con teléfono y sin estas columnas es solo del catálogo. La racha tampoco: la calcula el sistema con los pagos
 * (spec-33); la columna se acepta y se ignora.
 */
const PILOTO_COLUMNS = ["limite", "plazos", "nivel", "renovaciones"] as const;

/** Una fila es del piloto si trae al menos una columna del piloto con valor; si no, solo se carga su Credit. */
export function hasPilotData(input: ClienteCreditoCsvRow): boolean {
  return PILOTO_COLUMNS.some((column) => (input[column] ?? "").trim() !== "");
}

/** "4|8|12" (también separados por ; , o espacio) → [4, 8, 12] sin repetidos; `null` si alguno no es un plazo permitido. */
function parsePlazos(input: CsvCellInput): PlazoSemanas[] | null {
  const plazos = splitListCell({ text: input.cell ?? "" }).map(Number);
  if (plazos.length === 0 || !plazos.every(isPlazoSemanas)) return null;
  return [...new Set(plazos)].sort((a, b) => a - b);
}

/** Con límite 0 (renovación no autorizada) los plazos pueden ir vacíos; con límite > 0 son obligatorios. */
function parsePlazosForLimit(input: PlazosForLimitInput): PlazoSemanas[] | null {
  if (input.limite === 0 && (input.cell ?? "").trim() === "") return [];
  return parsePlazos(input);
}

/** Entero ≥ 0; vacío → `undefined` (no se toca), texto no entero → `null` (inválido). */
function parseOptionalInteger(input: CsvCellInput): number | undefined | null {
  const trimmed = (input.cell ?? "").trim();
  if (trimmed === "") return undefined;
  return isUnsignedInteger({ text: trimmed }) ? Number(trimmed) : null;
}

/** Motivo del CSV para un nivel que no es un entero de 1 a 24 (texto aprobado por WD, spec-55 E1). */
const CSV_LEVEL_REASON = `nivel debe ser un entero de ${MIN_LOYALTY_LEVEL} a ${MAX_LOYALTY_LEVEL_NUMBER}`;

/**
 * Número de crédito, teléfono, límite y plazos: el primero inválido da el motivo del rechazo. Con el formato nuevo
 * (spec-56) lleva también el número de cliente en solo dígitos; su largo ya lo revisó la decisión de la fila.
 */
function parseRequiredFields(input: ClienteCreditoCsvRow): ClienteCreditoRequiredOutcome {
  const numeroCredito = normalizeCreditNumber({ text: input.numeroCredito ?? "" });
  if (!numeroCredito) return { ok: false, reason: CREDIT_MISSING_COLUMN_REASONS.numeroCredito };

  // El mismo teléfono que va al Credit de la fila (spec-16); el piloto sí lo exige.
  const phone = resolveRowWaId(input);
  if (!phone.ok) return { ok: false, reason: phone.reason };
  const { waId } = phone;
  if (!waId) return { ok: false, reason: CREDIT_PHONE_REASONS.waIdInvalid };

  // limite 0 es válido: significa renovación NO autorizada (el bot responde con el flujo de NO RENOVACIÓN).
  const limite = parseMonto(input.limite);
  if (limite === null) return { ok: false, reason: "limite debe ser un número mayor o igual a 0 (0 = sin renovación)" };

  const plazos = parsePlazosForLimit({ cell: input.plazos, limite });
  if (!plazos) return { ok: false, reason: "plazos inválidos (usa 4|8|12|16)" };

  return { ok: true, fields: { numeroCredito, ...toClientNumberField(input), waId, limite, plazos } };
}

/**
 * nivel y renovaciones: solo se incluyen si vinieron, para no pisar con defaults lo que ya hay en BD. La racha no se lee:
 * la calcula el sistema (spec-33) y un perfil nuevo empieza en 0.
 */
function parseOptionalFields(input: ClienteCreditoCsvRow): ClienteCreditoOptionalOutcome {
  const nivel = parseOptionalInteger({ cell: input.nivel });
  if (nivel === null || (nivel !== undefined && !isCapturedLoyaltyLevel({ value: nivel }))) return { ok: false, reason: CSV_LEVEL_REASON };

  const renovaciones = parseOptionalInteger({ cell: input.renovaciones });
  if (renovaciones === null) return { ok: false, reason: "renovaciones debe ser un entero mayor o igual a 0" };

  return {
    ok: true,
    fields: {
      ...(nivel !== undefined && { nivel }),
      ...(renovaciones !== undefined && { renovaciones })
    }
  };
}

/** Valida una fila del piloto: primero los campos obligatorios, luego los opcionales. */
export function parseClienteCreditoCsvRow(input: ClienteCreditoCsvRow): ClienteCreditoRowOutcome {
  const required = parseRequiredFields(input);
  if (!required.ok) return required;

  const optional = parseOptionalFields(input);
  if (!optional.ok) return optional;

  return { ok: true, input: { ...required.fields, ...optional.fields } };
}

/**
 * Separa las filas del piloto en perfiles válidos (con su fila original) y errores; las filas sin datos del piloto
 * se ignoran. `fila` es el índice de la fila de datos (igual que en Credit).
 */
export function classifyPilotRows(input: PilotRowsInput): PilotRowsClassification {
  const classification: PilotRowsClassification = { received: 0, profiles: [], rowIndexByOperation: [], errores: [] };

  input.rows.forEach((row, fila) => {
    if (!hasPilotData(row)) return;
    classification.received++;
    const parsed = parseClienteCreditoCsvRow(row);
    if (!parsed.ok) {
      classification.errores.push({ fila, motivo: parsed.reason });
      return;
    }
    classification.profiles.push(parsed.input);
    classification.rowIndexByOperation.push(fila);
  });

  return classification;
}
