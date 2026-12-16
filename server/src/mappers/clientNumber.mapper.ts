// Decisión de cada fila del CSV con el formato nuevo (spec-56, "Bordes de E1"), pura y sin BD: la comparten la vista
// previa y la aplicación. Primero la fila sola (sus columnas de siempre y sus dos números), luego el archivo contra sí
// mismo (repetidos y cadenas: se rechaza todo el grupo) y al final contra lo guardado (cambia de número, "mismo
// cliente" por confirmar (spec-60), se actualiza, es nueva, o su número de crédito ya es de otro cliente). También arma
// el resumen de la vista previa y, para la aplicación (E1b), los cambios de número y las filas que siguen a la carga de
// siempre.
import { CLIENT_NUMBER_REASONS, NEW_FORMAT_REQUIRED_MESSAGE } from "../shared/credit.constants.js";
import { CLIENT_NUMBER_MAX_LENGTH, CLIENT_NUMBER_MIN_LENGTH } from "../shared/limits.constants.js";
import type {
  AcceptedCsvInput,
  ClientNumberClassifyInput,
  ClientNumberInput,
  ClientNumberPreviewCounts,
  ClientNumberPreviewInput,
  ClientNumberRowDecision,
  CreditNumberMigrationInput,
  ExistingNumbers,
  ExistingNumbersInput,
  FileConflictsInput,
  NumberCountInput,
  OriginalRowInput,
  RowAgainstDbInput,
  RowDbOutcome,
  RowDecisionInput,
  RowNumbersOutcome,
  UnassignedRowsInput,
  UpdatedRowsCountInput
} from "../types/clientNumber.types.js";
import type {
  CreditsCsvFileInput,
  CreditsCsvLoadInput,
  CreditsCsvPrepared,
  CreditsCsvReadOutcome,
  CreditsCsvRow
} from "../types/creditsCsv.types.js";
import { normalizeCreditNumber } from "../utils/normalize.js";
import { isUnsettledCredit } from "./clientNumberTranslation.mapper.js";
import { isValidCreditNumber, toCreditFields } from "./credit.mapper.js";
import { readCreditsCsvFile } from "./creditsCsv.mapper.js";

/** El número de cliente (ya en solo dígitos) tiene de `CLIENT_NUMBER_MIN_LENGTH` a `CLIENT_NUMBER_MAX_LENGTH` dígitos. */
export function isValidClientNumber(input: ClientNumberInput): boolean {
  const { length } = input.numeroCliente;
  return length >= CLIENT_NUMBER_MIN_LENGTH && length <= CLIENT_NUMBER_MAX_LENGTH;
}

/** El archivo es del formato nuevo: trae la columna "Número de cliente" (cada fila tiene esa llave, aunque vacía). */
export function isNewFormatCsv(input: CreditsCsvLoadInput): boolean {
  return input.rows.some((row) => row.numeroCliente !== undefined);
}

/**
 * El archivo de la vista previa: se lee como el de la carga de siempre (`readCreditsCsvFile`), pero sin la columna
 * "Número de cliente" no hay vista previa.
 */
export function readNewFormatCsvFile(input: CreditsCsvFileInput): CreditsCsvReadOutcome {
  const csv = readCreditsCsvFile(input);
  if (!csv.ok) return csv;
  return isNewFormatCsv({ rows: csv.prepared.rows }) ? csv : { ok: false, message: NEW_FORMAT_REQUIRED_MESSAGE };
}

/**
 * La fila sola: primero sus columnas de siempre (`toCreditFields`: obligatorias, teléfono, pago y avance), luego sus
 * dos números en solo dígitos (`normalizeCreditNumber`, la misma regla para los dos) y de 4 a 10 dígitos.
 */
function readRowNumbers(input: CreditsCsvRow): RowNumbersOutcome {
  const fields = toCreditFields(input);
  if (!fields.ok) return { ok: false, reason: fields.reason };
  const clientNumber = normalizeCreditNumber({ text: input.numeroCliente ?? "" });
  if (!isValidClientNumber({ numeroCliente: clientNumber })) return { ok: false, reason: CLIENT_NUMBER_REASONS.clientNumberInvalid };
  const creditNumber = fields.fields.numeroCredito;
  if (!isValidCreditNumber({ numeroCredito: creditNumber })) return { ok: false, reason: CLIENT_NUMBER_REASONS.creditNumberInvalid };
  return { ok: true, clientNumber, creditNumber };
}

/** Cuántas veces aparece cada número. */
function countOf(input: NumberCountInput): ReadonlyMap<string, number> {
  const counts = new Map<string, number>();
  for (const value of input.values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return counts;
}

/**
 * El archivo contra sí mismo: un número de cliente o de crédito repetido rechaza a todas sus filas (no se sabe cuál
 * es la buena), y una cadena (el número de crédito de una fila es el número de cliente de otra) rechaza a las dos.
 * Devuelve el motivo de cada fila rechazada, por su posición.
 */
export function findFileConflicts(input: FileConflictsInput): ReadonlyMap<number, string> {
  const conflicts = findRepeatedNumbers(input);
  for (const index of findChainedRows(input)) {
    if (!conflicts.has(index)) conflicts.set(index, CLIENT_NUMBER_REASONS.chained);
  }
  return conflicts;
}

/** Filas con su número de cliente o su número de crédito repetido en el archivo, con el motivo de cada una. */
function findRepeatedNumbers(input: FileConflictsInput): Map<number, string> {
  const clientCounts = countOf({ values: input.rows.map((row) => row.clientNumber) });
  const creditCounts = countOf({ values: input.rows.map((row) => row.creditNumber) });
  const repeated = new Map<number, string>();
  for (const row of input.rows) {
    if ((clientCounts.get(row.clientNumber) ?? 0) > 1) repeated.set(row.index, CLIENT_NUMBER_REASONS.clientNumberRepeated);
    else if ((creditCounts.get(row.creditNumber) ?? 0) > 1) repeated.set(row.index, CLIENT_NUMBER_REASONS.creditNumberRepeated);
  }
  return repeated;
}

/** Posiciones de las filas en cadena: el número de crédito de una es el número de cliente de otra (salen las dos). */
function findChainedRows(input: FileConflictsInput): ReadonlySet<number> {
  const indexByClientNumber = new Map(input.rows.map((row) => [row.clientNumber, row.index]));
  const chained = new Set<number>();
  for (const row of input.rows) {
    const otherIndex = row.creditNumber === row.clientNumber ? undefined : indexByClientNumber.get(row.creditNumber);
    if (otherIndex === undefined) continue;
    chained.add(row.index);
    chained.add(otherIndex);
  }
  return chained;
}

/**
 * Lo guardado en búsqueda rápida: el número de cliente de cada crédito (`null` si aún no tiene), los que están en uso,
 * los números que solo tienen cartera, sin su crédito (spec-56 E1b R2), y los números de cliente con un crédito vigente
 * (activo y sin liquidar, la misma regla de E1c/E2; spec-55 E3b, protección 2).
 */
export function toExistingNumbers(input: ExistingNumbersInput): ExistingNumbers {
  const clientNumberByCredit = new Map(input.credits.map((credit) => [credit.numeroCredito, credit.numeroCliente || null]));
  const clientNumbersInUse = new Set(input.credits.flatMap((credit) => (credit.numeroCliente ? [credit.numeroCliente] : [])));
  const paymentNumbers = input.payments.map((payment) => payment.numeroCredito);
  const orphanPaymentNumbers = new Set(paymentNumbers.filter((number) => !clientNumberByCredit.has(number)));
  const current = input.credits.filter((credit) => credit.activo && isUnsettledCredit({ credit, settledNumbers: input.settledNumbers }));
  const clientNumbersWithCurrentCredit = new Set(current.flatMap((credit) => (credit.numeroCliente ? [credit.numeroCliente] : [])));
  return { clientNumberByCredit, clientNumbersInUse, orphanPaymentNumbers, clientNumbersWithCurrentCredit };
}

/**
 * Al cambiar de número, cn no puede existir en ningún lado: ni como número de crédito (de cualquier crédito), ni como
 * número de cliente, ni en una cartera sin su crédito. Con cn = cv no hay número nuevo que revisar. La reusa la captura
 * del crédito nuevo al renovar (spec-55 E3b).
 */
export function isNewNumberTaken(input: RowAgainstDbInput): boolean {
  const { clientNumber, creditNumber, existing } = input;
  if (creditNumber === clientNumber) return false;
  return (
    existing.clientNumberByCredit.has(creditNumber) ||
    existing.clientNumbersInUse.has(creditNumber) ||
    existing.orphanPaymentNumbers.has(creditNumber)
  );
}

/**
 * Fuera del cambio de número, cn ya es de otro cliente: es el número de crédito de alguien con otro número de cliente
 * (o sin él), es el número de cliente de alguien más, o lo ocupa una cartera sin su crédito.
 */
function isTakenByOther(input: RowAgainstDbInput): boolean {
  const { clientNumber, creditNumber, existing } = input;
  const owner = existing.clientNumberByCredit.get(creditNumber);
  if (owner !== undefined && owner !== clientNumber) return true;
  if (existing.orphanPaymentNumbers.has(creditNumber)) return true;
  return creditNumber !== clientNumber && existing.clientNumbersInUse.has(creditNumber);
}

/**
 * "Mismo cliente" por confirmar (spec-60, las cinco condiciones del Revisor): cn ya existe como crédito sin número de
 * cliente (activo o no), cn ≠ el número de cliente de la fila, ese número de cliente no está en uso como número de
 * cliente ni es el número de crédito de nadie, y cn no es una cartera sin su crédito.
 */
function isSameClientCandidate(input: RowAgainstDbInput): boolean {
  const { clientNumber, creditNumber, existing } = input;
  return (
    existing.clientNumberByCredit.get(creditNumber) === null &&
    creditNumber !== clientNumber &&
    !existing.clientNumbersInUse.has(clientNumber) &&
    !existing.clientNumberByCredit.has(clientNumber) &&
    !existing.orphanPaymentNumbers.has(creditNumber)
  );
}

/**
 * La fila contra BD, en este orden: si el crédito de hoy (cv) existe sin número de cliente, cambia de número (MIGRATE;
 * con cn = cv solo recibe su número de cliente); si cn ya existe sin número de cliente y el número de cliente de la
 * fila no está en ningún lado, WD confirma si es el mismo cliente (spec-60); si cn ya es de otro cliente, se rechaza;
 * si cn ya es de ese mismo cliente, se actualiza; si no, es nuevo, salvo que su número de cliente ya tenga un crédito
 * vigente (spec-55 E3b, protección 2: un NumeroCredito mal tecleado al capturar una renovación no deja dos créditos
 * vigentes del mismo cliente; el caso de spec-60 nunca llega aquí, porque su número de cliente no está en uso).
 */
function decideAgainstDb(input: RowAgainstDbInput): RowDbOutcome {
  const { clientNumber, creditNumber, existing } = input;
  const isCurrentCredit = existing.clientNumberByCredit.get(clientNumber) === null;
  if (isCurrentCredit) return isNewNumberTaken(input) ? "TAKEN" : "MIGRATE";
  if (isSameClientCandidate(input)) return "CONFIRM_SAME_CLIENT";
  if (isTakenByOther(input)) return "TAKEN";
  if (existing.clientNumberByCredit.has(creditNumber)) return "UPDATE";
  return existing.clientNumbersWithCurrentCredit.has(clientNumber) ? "HAS_CURRENT_CREDIT" : "NEW";
}

/** Motivo de rechazo de cada desenlace contra BD que rechaza la fila. */
const DB_REJECT_REASONS = {
  TAKEN: CLIENT_NUMBER_REASONS.creditNumberTaken,
  HAS_CURRENT_CREDIT: CLIENT_NUMBER_REASONS.clientNumberHasCurrentCredit
} as const;

/**
 * La decisión de una fila con números válidos según BD. Al Aplicar (`confirmed` presente, spec-60): una fila de
 * "mismo cliente" confirmada con su mismo par → `CONFIRMED`; sin confirmar, o una confirmación sobre una fila que ya no
 * es de "mismo cliente" o con otro par → se rechaza con el texto de hoy. En la vista previa (sin `confirmed`) la de
 * "mismo cliente" queda `CONFIRM`.
 */
function toRowDecision(input: RowDecisionInput): ClientNumberRowDecision {
  const { index, outcome, confirmed, clientNumber, creditNumber } = input;
  const taken = { kind: "REJECT", index, reason: CLIENT_NUMBER_REASONS.creditNumberTaken } as const;
  if (outcome === "TAKEN" || outcome === "HAS_CURRENT_CREDIT") return { kind: "REJECT", index, reason: DB_REJECT_REASONS[outcome] };
  const confirmation = confirmed?.get(index);
  if (outcome !== "CONFIRM_SAME_CLIENT") return confirmation ? taken : { kind: outcome, index, clientNumber, creditNumber };
  if (!confirmed) return { kind: "CONFIRM", index, clientNumber, creditNumber };
  const samePair = confirmation?.clientNumber === clientNumber && confirmation.creditNumber === creditNumber;
  return samePair ? { kind: "CONFIRMED", index, clientNumber, creditNumber } : taken;
}

/**
 * La decisión de cada fila del formato nuevo, en el orden del archivo (`index` = posición en las filas preparadas).
 * Una confirmación sobre una fila rechazada antes de BD (números inválidos o conflicto en el archivo) no cambia nada:
 * la fila sigue rechazada con su motivo.
 */
export function classifyClientNumberRows(input: ClientNumberClassifyInput): ClientNumberRowDecision[] {
  const read = input.rows.map((row, index) => ({ index, outcome: readRowNumbers(row) }));
  const numbered = read.flatMap(({ index, outcome }) => (outcome.ok ? [{ index, ...outcome }] : []));
  const conflicts = findFileConflicts({ rows: numbered });
  return read.map(({ index, outcome }): ClientNumberRowDecision => {
    if (!outcome.ok) return { kind: "REJECT", index, reason: outcome.reason };
    const conflict = conflicts.get(index);
    if (conflict) return { kind: "REJECT", index, reason: conflict };
    const { clientNumber, creditNumber } = outcome;
    const dbOutcome = decideAgainstDb({ clientNumber, creditNumber, existing: input.existing });
    return toRowDecision({ index, outcome: dbOutcome, confirmed: input.confirmed, clientNumber, creditNumber });
  });
}

/**
 * Resumen de la vista previa: cuántas filas, las rechazadas con su motivo (`fila` = posición en las filas preparadas;
 * el llamador la regresa a la fila real del CSV) y cuántas cambian de número, son nuevas, se actualizan o esperan la
 * confirmación de "mismo cliente" (spec-60: cuentan en `recibidos` y en `porConfirmar`, en ningún otro).
 */
export function toClientNumberPreview(input: ClientNumberPreviewInput): ClientNumberPreviewCounts {
  const { decisions } = input;
  const counts = countOf({ values: decisions.map((decision) => decision.kind) });
  const errores = decisions.flatMap((decision) => (decision.kind === "REJECT" ? [{ fila: decision.index, motivo: decision.reason }] : []));
  return {
    recibidos: decisions.length,
    omitidos: errores.length,
    errores,
    migrados: counts.get("MIGRATE") ?? 0,
    nuevos: counts.get("NEW") ?? 0,
    actualizados: counts.get("UPDATE") ?? 0,
    porConfirmar: counts.get("CONFIRM") ?? 0
  };
}

/** Los cambios de número que hay que aplicar (spec-56 E1b): uno por fila MIGRATE, de cv a cn, en el orden del archivo. */
export function toCreditNumberMigrations(input: ClientNumberPreviewInput): CreditNumberMigrationInput[] {
  return input.decisions.flatMap((decision) =>
    decision.kind === "MIGRATE" ? [{ from: decision.clientNumber, to: decision.creditNumber, clientNumber: decision.clientNumber }] : []
  );
}

/**
 * La fila real del CSV de una fila del archivo alineado (la misma con que salen sus errores, y la "Fila {n}" que
 * confirma WD, spec-60).
 */
export function originalRowOf(input: OriginalRowInput): number {
  return input.prepared.originalRowIndexes[input.index] ?? input.index;
}

/**
 * "Se actualizaron" del formato nuevo (spec-56, por decisiones): las filas UPDATE y las de "mismo cliente" confirmadas
 * (spec-60) que no salieron en los errores. No se resta nada, así que nunca da negativo; las MIGRATE van en
 * `migrados` y las NEW en `insertados`.
 */
export function countUpdatedRows(input: UpdatedRowsCountInput): number {
  const failedRows = new Set(input.errores.map((error) => error.fila));
  return input.decisions.filter(
    (decision) =>
      (decision.kind === "UPDATE" || decision.kind === "CONFIRMED") &&
      !failedRows.has(originalRowOf({ prepared: input.prepared, index: decision.index }))
  ).length;
}

/**
 * Las filas confirmadas cuya asignación del número de cliente no coincidió con la BD (el crédito ya cambió, spec-60
 * B6) pasan a rechazadas con el texto de hoy: salen en el resumen como rechazadas, nunca como aplicadas.
 */
export function rejectUnassignedRows(input: UnassignedRowsInput): ClientNumberRowDecision[] {
  return input.decisions.map((decision) =>
    input.unassigned.has(decision.index) ? { kind: "REJECT", index: decision.index, reason: CLIENT_NUMBER_REASONS.creditNumberTaken } : decision
  );
}

/**
 * El CSV que sigue a la carga de siempre después de los cambios de número: solo las filas no rechazadas (con su fila
 * original), y las rechazadas se suman a los errores de formato con su fila real del CSV y su motivo.
 */
export function toAcceptedCsv(input: AcceptedCsvInput): CreditsCsvPrepared {
  const { prepared, decisions } = input;
  const accepted: CreditsCsvPrepared = { rows: [], originalRowIndexes: [], formatErrors: [...prepared.formatErrors] };
  for (const decision of decisions) {
    const fila = originalRowOf({ prepared, index: decision.index });
    const row = prepared.rows[decision.index];
    if (decision.kind === "REJECT") accepted.formatErrors.push({ fila, motivo: decision.reason });
    else if (row) {
      accepted.rows.push(row);
      accepted.originalRowIndexes.push(fila);
    }
  }
  return accepted;
}
