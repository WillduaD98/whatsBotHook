// Convierte las columnas del piloto del CSV de créditos en perfiles ClienteCredito validados (puro, sin BD). Los
// motivos de rechazo son el texto que ve quien sube el CSV en el panel.
import { isNivelConfianza, isPlazoSemanas } from "../shared/clienteCredito.constants.js";
import type { PlazoSemanas } from "../shared/clienteCredito.constants.js";
import type { WaId } from "../shared/whatsapp.types.js";
import type {
  ClienteCreditoCsvRow,
  ClienteCreditoOptionalOutcome,
  ClienteCreditoRequiredOutcome,
  ClienteCreditoRowOutcome,
  CsvCellInput,
  PilotRowsClassification,
  PilotRowsInput,
  PlazosForLimitInput
} from "../types/clienteCredito.types.js";
import { parseMonto } from "../utils/money.js";
import { normalizeCreditNumber, normalizeTo, splitListCell } from "../utils/normalize.js";
import { isMexicanWaId, isUnsignedInteger } from "../utils/textPatterns.js";

/** Columnas que hacen que una fila sea del piloto (además de su Credit). */
const PILOTO_COLUMNS = ["waId", "limite", "plazos", "nivel", "racha", "renovaciones"] as const;

/** Una fila es del piloto si trae al menos una columna del piloto con valor; si no, solo se carga su Credit. */
export function hasPilotData(input: ClienteCreditoCsvRow): boolean {
  return PILOTO_COLUMNS.some((column) => (input[column] ?? "").trim() !== "");
}

/** waId en la forma que guarda Conversation (52 + 10 dígitos); acepta "521…", espacios o guiones. `null` si no. */
function parseWaId(input: CsvCellInput): WaId | null {
  const normalized = normalizeTo(normalizeCreditNumber({ text: input.cell ?? "" }));
  return isMexicanWaId({ text: normalized }) ? normalized : null;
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

/** Número de crédito, waId, límite y plazos: el primero inválido da el motivo del rechazo. */
function parseRequiredFields(input: ClienteCreditoCsvRow): ClienteCreditoRequiredOutcome {
  const numeroCredito = normalizeCreditNumber({ text: input.numeroCredito ?? "" });
  if (!numeroCredito) return { ok: false, reason: "numeroCredito vacío o inválido" };

  const waId = parseWaId({ cell: input.waId });
  if (!waId) return { ok: false, reason: "waId inválido (usa 52 + 10 dígitos)" };

  // limite 0 es válido: significa renovación NO autorizada (el bot responde con el flujo de NO RENOVACIÓN).
  const limite = parseMonto(input.limite);
  if (limite === null) return { ok: false, reason: "limite debe ser un número mayor o igual a 0 (0 = sin renovación)" };

  const plazos = parsePlazosForLimit({ cell: input.plazos, limite });
  if (!plazos) return { ok: false, reason: "plazos inválidos (usa 4|8|12|16)" };

  return { ok: true, fields: { numeroCredito, waId, limite, plazos } };
}

/** nivel, racha y renovaciones: solo se incluyen si vinieron, para no pisar con defaults lo que ya hay en BD. */
function parseOptionalFields(input: ClienteCreditoCsvRow): ClienteCreditoOptionalOutcome {
  const nivel = parseOptionalInteger({ cell: input.nivel });
  if (nivel === null || (nivel !== undefined && !isNivelConfianza(nivel))) {
    return { ok: false, reason: "nivel debe ser 1, 2, 3 o 4" };
  }

  const racha = parseOptionalInteger({ cell: input.racha });
  if (racha === null) return { ok: false, reason: "racha debe ser un entero mayor o igual a 0" };

  const renovaciones = parseOptionalInteger({ cell: input.renovaciones });
  if (renovaciones === null) return { ok: false, reason: "renovaciones debe ser un entero mayor o igual a 0" };

  return {
    ok: true,
    fields: {
      ...(nivel !== undefined && { nivel }),
      ...(racha !== undefined && { racha }),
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
