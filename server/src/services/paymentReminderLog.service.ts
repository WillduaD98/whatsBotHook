// Acceso a la bitácora de recordatorios de pago (spec-50 E3, sección 2 y P4 corregido): dejar un turno pendiente,
// reclamarlo de forma atómica (la clave única impide mandar dos veces), terminarlo, regresarlo a pendiente si el tope
// por hora no dejó llegar a Meta, pasar a "no sabemos si salió" lo reclamado hace mucho, cerrar una ventana, leer el
// estado de un turno y reclamar el envío manual antes de Meta (Bordes 7, E3 R1), mandar un turno reclamado y
// terminarlo, el día de arranque del barrido (R1) y leer "Recordatorios no enviados". Del gancho de renovación
// (spec-55 E2), además, su "una sola vez por crédito" (`hookOnceKey`). Sin datos personales. Lo llaman el barrido, la
// Cartera y el gancho manual.
import { sendFailureOf } from "../mappers/paymentReminderTurn.mapper.js";
import { PaymentReminderLog } from "../models/PaymentReminderLog.js";
import { PaymentReminderSettings } from "../models/PaymentReminderSettings.js";
import { PAYMENT_REMINDER_NOT_SENT_MAX_ROWS, PAYMENT_REMINDER_SENDING_STALE_MS } from "../shared/limits.constants.js";
import { PAYMENT_REMINDER_SETTINGS_KEY, RENEWAL_HOOK_TURN } from "../shared/paymentReminderLog.constants.js";
import type { CreditNumber } from "../types/creditNumber.types.js";
import type { CalendarDay, NowInput } from "../types/date.types.js";
import type {
  ClaimedReminderSendInput,
  ClaimedReminderSendOutcome,
  ClaimedSendRunInput,
  ClaimedSendRunOutcome,
  NotSentRemindersInput,
  PaymentReminderClaimInput,
  PaymentReminderLogLean,
  PaymentReminderLogRow,
  PaymentReminderLogStatus,
  PaymentReminderLogStatusLean,
  PaymentReminderSettingsLean,
  ReminderFinishInput,
  ReminderLogKeyInput,
  ReminderNotSentWriteInput,
  ReminderRowsInput,
  ReminderStaleInput,
  ReminderWindowCloseInput,
  RenewalHookOnceCreditsInput,
  RenewalHookOnceFields,
  RenewalHookOnceInput,
  RenewalHookOnceLean,
  UniqueRowWriteInput
} from "../types/paymentReminderLog.types.js";
import { momentBefore, nextBusinessDayInMexico } from "../utils/fecha.js";
import { createLogger } from "../utils/logger.js";
import { isDuplicateKeyError } from "../utils/mongoErrors.js";
import { toSafeErrorFields } from "../utils/safeError.js";
import { sendPreparedToMeta } from "./dueReminder.service.js";

const log = createLogger("payment-reminder-log");

/**
 * Corre una escritura con `upsert` sobre la clave única: si la fila ya existía en otro estado, el upsert choca con el
 * índice (11000) y no se escribe nada (`false`). Cualquier otro error sube (§9).
 */
async function writeUnlessTaken(input: UniqueRowWriteInput): Promise<boolean> {
  try {
    await input.write();
    return true;
  } catch (error) {
    if (isDuplicateKeyError({ error })) return false;
    throw error;
  }
}

/**
 * Deja el turno `PENDIENTE` con su motivo (sin teléfono, faltan datos o, en el gancho, falta la imagen del nivel): se
 * reintenta en la ventana y al cerrarla queda en el reporte. Si la fila ya está reclamada o terminada, no la toca.
 */
export async function markReminderPending(input: ReminderNotSentWriteInput): Promise<void> {
  const { key, reason, missingFields, level } = input;
  await writeUnlessTaken({
    write: () =>
      PaymentReminderLog.updateOne(
        { ...key, status: "PENDIENTE" },
        { $set: { reason, missingFields: [...missingFields], level: level ?? null }, $setOnInsert: { source: "AUTOMATICO" } },
        { upsert: true }
      )
  });
}

/**
 * Lo que aparta el "una sola vez por crédito" al reclamar el gancho (spec-55 E2): su `hookOnceKey`, cuyo índice único
 * hace fallar el reclamo (11000) si otra fila del crédito ya lo tiene. Los demás turnos no apartan nada.
 */
function hookOnceFieldsOf(input: ReminderLogKeyInput): RenewalHookOnceFields {
  return input.key.turn === RENEWAL_HOOK_TURN ? { hookOnceKey: input.key.numeroCredito } : {};
}

/**
 * Reclama el turno para mandarlo (`ENVIANDO`, con la hora): solo si no hay fila o sigue `PENDIENTE`. `true` si esta
 * pasada lo tomó; `false` si ya estaba reclamado o terminado, o si el gancho de ese crédito ya está apartado (nunca
 * sale dos veces).
 */
export async function claimReminder(input: PaymentReminderClaimInput): Promise<boolean> {
  const { key, now } = input;
  return writeUnlessTaken({
    write: () =>
      PaymentReminderLog.updateOne(
        { ...key, status: "PENDIENTE" },
        {
          $set: { status: "ENVIANDO", claimedAt: now, reason: null, missingFields: [], level: null, ...hookOnceFieldsOf(input) },
          $setOnInsert: { source: "AUTOMATICO", metaReason: null }
        },
        { upsert: true }
      )
  });
}

/**
 * Regresa a `PENDIENTE` un turno reclamado que no llegó a Meta (el tope de 3 plantillas por hora, P4 corregido): se
 * reintenta en la ventana y, al cerrarla, queda `TOPE_PLANTILLAS` en el reporte. El gancho suelta su "una sola vez".
 */
export async function returnReminderToPending(input: ReminderNotSentWriteInput): Promise<void> {
  const { key, reason, missingFields } = input;
  await PaymentReminderLog.updateOne(
    { ...key, status: "ENVIANDO" },
    { $set: { status: "PENDIENTE", reason, missingFields: [...missingFields], claimedAt: null }, $unset: { hookOnceKey: 1 } }
  );
}

/**
 * Termina un turno reclamado: enviado, no enviado (con su motivo y el de Meta) u omitido (llegó comprobante). Un gancho
 * no enviado con un motivo que se reintenta suelta su "una sola vez" (spec-55 E2); enviado o incierto, lo conserva.
 */
export async function finishReminder(input: ReminderFinishInput): Promise<void> {
  const { key, status, reason, metaReason, level } = input;
  const releasesHook = status === "NO_ENVIADO" && reason !== "ENVIO_INCIERTO";
  await PaymentReminderLog.updateOne(
    { ...key, status: "ENVIANDO" },
    { $set: { status, reason, metaReason, level: level ?? null }, ...(releasesHook && { $unset: { hookOnceKey: 1 } }) }
  );
}

/**
 * Pasa a "no sabemos si salió" (`NO_ENVIADO/ENVIO_INCIERTO`) lo que lleva más de 10 min `ENVIANDO`: la pasada que lo
 * reclamó se cortó a media llamada. Nunca se reenvía solo (P4 corregido). Regresa cuántas filas cambió.
 */
export async function expireStaleSending(input: ReminderStaleInput): Promise<number> {
  const cutoff = momentBefore({ now: input.now, ms: PAYMENT_REMINDER_SENDING_STALE_MS });
  const result = await PaymentReminderLog.updateMany(
    { status: "ENVIANDO", claimedAt: { $lt: cutoff } },
    { $set: { status: "NO_ENVIADO", reason: "ENVIO_INCIERTO" } }
  );
  return result.modifiedCount;
}

/** Las filas de hoy de los turnos de una ventana (solo su clave y su estado). */
export async function readReminderRows(input: ReminderRowsInput): Promise<PaymentReminderLogRow[]> {
  return PaymentReminderLog.find(
    { day: input.day, turn: { $in: [...input.turns] } },
    { numeroCredito: 1, dueDay: 1, turn: 1, day: 1, status: 1 }
  ).lean<PaymentReminderLogRow[]>();
}

/**
 * Al cerrar una ventana, lo que quedó `PENDIENTE` pasa a `NO_ENVIADO` con el motivo que traía (sin teléfono, faltan
 * datos o el tope por hora, Bordes 6).
 */
export async function closeReminderWindow(input: ReminderWindowCloseInput): Promise<void> {
  await PaymentReminderLog.updateMany(
    { day: input.day, turn: { $in: [...input.turns] }, status: "PENDIENTE" },
    { $set: { status: "NO_ENVIADO" } }
  );
}

/** Anota un turno que se quedó sin mandar al cerrar la ventana (no tenía fila). Si ya existía, no la toca. */
export async function recordReminderNotSent(input: ReminderNotSentWriteInput): Promise<void> {
  const { key, reason, missingFields, level } = input;
  await writeUnlessTaken({
    write: () =>
      PaymentReminderLog.create({
        ...key,
        status: "NO_ENVIADO",
        reason,
        missingFields: [...missingFields],
        level: level ?? null,
        source: "AUTOMATICO"
      })
  });
}

/** El estado de la fila de un turno, o `null` si no hay fila (el botón manual lo lee antes del tope, E3 R1). */
export async function readReminderStatus(input: ReminderLogKeyInput): Promise<PaymentReminderLogStatus | null> {
  const row = await PaymentReminderLog.findOne(input.key, { status: 1 }).lean<PaymentReminderLogStatusLean>();
  return row ? row.status : null;
}

/**
 * Reclama para el botón manual "Recordatorio", ANTES de llamar a Meta (spec-50 E3 R1, F1), el turno de hoy con el mismo
 * reclamo atómico que el barrido (`ENVIANDO`, quién: `MANUAL`), para que el barrido no lo repita. Una fila pendiente, no
 * enviada u omitida sí se reclama; `false` si ya salió o se está mandando (perdió la carrera).
 */
export async function claimManualReminder(input: PaymentReminderClaimInput): Promise<boolean> {
  const { key, now } = input;
  return writeUnlessTaken({
    write: () =>
      PaymentReminderLog.updateOne(
        { ...key, status: { $nin: ["ENVIADO", "ENVIANDO"] } },
        {
          $set: {
            status: "ENVIANDO",
            claimedAt: now,
            reason: null,
            missingFields: [],
            metaReason: null,
            level: null,
            source: "MANUAL",
            ...hookOnceFieldsOf(input)
          }
        },
        { upsert: true }
      )
  });
}

/**
 * Corre el envío de un turno ya reclamado (`ENVIANDO`) y lo termina (P4 corregido): `ENVIADO`, o `NO_ENVIADO` con
 * `META_RECHAZO` (código y título de Meta), con un motivo del gancho que se reintenta (spec-55 E2) o `ENVIO_INCIERTO`
 * (timeout, red, BD: se loguea sin datos personales). Nunca se vuelve a reclamar. Si falla, regresa el error original.
 */
export async function runClaimedSend<T>(input: ClaimedSendRunInput<T>): Promise<ClaimedSendRunOutcome<T>> {
  const { key, send } = input;
  let value: T;
  try {
    value = await send();
  } catch (error: unknown) {
    const failure = sendFailureOf({ error });
    if (failure.reason === "ENVIO_INCIERTO") log.error("Envío de recordatorio incierto", { error: toSafeErrorFields(error) });
    await finishReminder({ key, status: "NO_ENVIADO", ...failure });
    return { kind: "FAILED", error, failure };
  }
  await finishReminder({ key, status: "ENVIADO", reason: null, metaReason: null });
  return { kind: "SENT", value };
}

/**
 * Manda a Meta un recordatorio preparado cuyo turno ya está reclamado y lo termina (`runClaimedSend`). Si falla,
 * regresa el error original para que el botón manual lo responda igual que antes; el barrido solo lo cuenta.
 */
export async function sendClaimedReminder(input: ClaimedReminderSendInput): Promise<ClaimedReminderSendOutcome> {
  const { key, prepared, sentBy } = input;
  const outcome = await runClaimedSend({ key, send: () => sendPreparedToMeta({ prepared, sentBy }) });
  return outcome.kind === "SENT" ? { kind: "SENT" } : outcome;
}

/**
 * El estado de la fila que tiene apartado el gancho de ese crédito (reclamado, enviado o incierto, spec-55 E2), o
 * `null` si ninguna lo tiene.
 */
export async function readHookOnceStatus(input: RenewalHookOnceInput): Promise<PaymentReminderLogStatus | null> {
  const row = await PaymentReminderLog.findOne({ hookOnceKey: input.numeroCredito }, { status: 1 }).lean<PaymentReminderLogStatusLean>();
  return row ? row.status : null;
}

/** De esos créditos, los que ya tienen su gancho apartado (reclamado, enviado o incierto, spec-55 E2). */
export async function readHookOnceCredits(input: RenewalHookOnceCreditsInput): Promise<Set<CreditNumber>> {
  const held = await PaymentReminderLog.find(
    { hookOnceKey: { $in: [...input.creditNumbers] } },
    { hookOnceKey: 1 }
  ).lean<RenewalHookOnceLean[]>();
  return new Set(held.map((row) => row.hookOnceKey));
}

/**
 * El día desde el que el barrido manda y reporta (spec-50 E3 R1, F2): si no existe, se guarda el siguiente día hábil
 * (el día del deploy no manda ni reporta nada); si ya existe, nunca se sobrescribe.
 */
export async function ensureRemindersActiveFrom(input: NowInput): Promise<CalendarDay> {
  const settings = await PaymentReminderSettings.findOneAndUpdate(
    { key: PAYMENT_REMINDER_SETTINGS_KEY },
    { $setOnInsert: { activeFrom: nextBusinessDayInMexico(input) } },
    { upsert: true, returnDocument: "after" }
  ).lean<PaymentReminderSettingsLean>();
  if (!settings) throw new Error("No se pudo leer el arranque de los recordatorios de pago");
  return settings.activeFrom;
}

/** Los recordatorios que quedaron sin mandar ese día (estado final `NO_ENVIADO`), hasta el tope de la lectura. */
export async function readNotSentReminders(input: NotSentRemindersInput): Promise<PaymentReminderLogLean[]> {
  return PaymentReminderLog.find({ day: input.day, status: "NO_ENVIADO" })
    .sort({ updatedAt: 1 })
    .limit(PAYMENT_REMINDER_NOT_SENT_MAX_ROWS)
    .lean<PaymentReminderLogLean[]>();
}
