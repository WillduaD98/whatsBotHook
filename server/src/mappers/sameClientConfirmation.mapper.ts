// Confirmaciones de "mismo cliente" del CSV de créditos (spec-60), puras y sin BD: lee el campo `confirmaciones` del
// multipart al Aplicar (JSON + Zod; cualquier forma mala, una fila que no existe o repetida → 400 DATOS_INVALIDOS sin
// aplicar nada), arma las filas "Para confirmar" de la vista previa con su pista del WhatsApp (solo informa) y saca las
// filas confirmadas que hay que asignar. El nombre y el WhatsApp salen solo en la vista previa (C7), nunca en logs.
import { CreditsError } from "../errors/CreditsErrores.js";
import { clientNumberConfirmationsSchema } from "../schemas/clientNumberConfirmation.schema.js";
import type {
  ClientNumberConfirmation,
  ClientNumberPreviewInput,
  ConfirmationsBodyInput,
  ConfirmedRows,
  ConfirmedRowsInput,
  NumberedRow,
  RowNumbers,
  SameClientCandidateDto,
  SameClientCandidatesInput
} from "../types/clientNumber.types.js";
import { parseJsonText } from "../utils/json.js";
import { readField } from "../utils/unknownReaders.js";
import { originalRowOf } from "./clientNumber.mapper.js";
import { resolveRowWaId } from "./creditsCsv.mapper.js";

/** Nombre del campo de texto del multipart con las confirmaciones (lo manda el panel al Aplicar). */
const CONFIRMATIONS_FIELD = "confirmaciones";

/** 400 `DATOS_INVALIDOS`: las confirmaciones no se pueden usar y no se aplica nada. */
function rejectConfirmations(): never {
  throw new CreditsError({ creditsCode: "DATOS_INVALIDOS" });
}

/**
 * Las confirmaciones del body: sin el campo, ninguna (como hasta hoy); con él, un texto JSON que cumple el schema
 * estricto. Otra forma → 400 `DATOS_INVALIDOS`.
 */
export function readClientNumberConfirmations(input: ConfirmationsBodyInput): ClientNumberConfirmation[] {
  const text = readField({ source: input.body, key: CONFIRMATIONS_FIELD });
  if (text === undefined) return [];
  if (typeof text !== "string") return rejectConfirmations();
  const json = parseJsonText({ text });
  const parsed = json.ok ? clientNumberConfirmationsSchema.safeParse(json.value) : null;
  return parsed?.success ? parsed.data : rejectConfirmations();
}

/**
 * Por posición en las filas preparadas, el par que WD confirmó. La `fila` es la fila real del CSV (la "Fila {n}" de la
 * vista previa): si no es una de las filas del archivo, o se repite, → 400 `DATOS_INVALIDOS`.
 */
export function toConfirmedRows(input: ConfirmedRowsInput): ConfirmedRows {
  const { prepared } = input;
  const indexByRow = new Map(prepared.rows.map((_row, index) => [originalRowOf({ prepared, index }), index]));
  const confirmed = new Map<number, RowNumbers>();
  for (const confirmation of input.confirmations) {
    const index = indexByRow.get(confirmation.fila);
    if (index === undefined || confirmed.has(index)) return rejectConfirmations();
    confirmed.set(index, { clientNumber: confirmation.numeroCliente, creditNumber: confirmation.numeroCredito });
  }
  return confirmed;
}

/**
 * Las filas "Para confirmar" de la vista previa, en el orden del archivo: su fila real, sus números, el nombre y el
 * WhatsApp guardados y los del CSV (con la misma regla de teléfono del CSV; inválido o vacío → `null`) y si los dos
 * WhatsApp coinciden (si falta cualquiera, no coinciden).
 */
export function toSameClientCandidates(input: SameClientCandidatesInput): SameClientCandidateDto[] {
  const { prepared, decisions } = input;
  const storedByNumber = new Map(input.stored.map((credit) => [credit.numeroCredito, credit]));
  return decisions.flatMap((decision) => {
    const row = prepared.rows[decision.index];
    if (decision.kind !== "CONFIRM" || !row) return [];
    const stored = storedByNumber.get(decision.creditNumber);
    const phone = resolveRowWaId(row);
    const waIdCsv = phone.ok ? phone.waId : null;
    const waIdGuardado = stored?.waId || null;
    return [{
      fila: originalRowOf({ prepared, index: decision.index }),
      numeroCredito: decision.creditNumber,
      numeroCliente: decision.clientNumber,
      nombreGuardado: stored?.nombre ?? "",
      waIdGuardado,
      nombreCsv: (row.nombre ?? "").trim(),
      waIdCsv,
      whatsappCoincide: waIdCsv !== null && waIdCsv === waIdGuardado
    }];
  });
}

/** Las filas confirmadas que hay que asignar (spec-60), con su posición, en el orden del archivo. */
export function toConfirmedAssignments(input: ClientNumberPreviewInput): NumberedRow[] {
  return input.decisions.flatMap((decision) =>
    decision.kind === "CONFIRMED" ? [{ index: decision.index, clientNumber: decision.clientNumber, creditNumber: decision.creditNumber }] : []
  );
}
