// Barrido automático de los recordatorios de pago (spec-50 E3): desde el día hábil siguiente a su primer arranque (R1,
// F2: el día del deploy no manda ni reporta), cada `PAYMENT_REMINDER_SWEEP_EVERY_MINUTES` recarga el calendario único,
// pasa a "no sabemos si salió" lo que se quedó a media llamada y, en día hábil, atiende la ventana abierta (9:00 a
// 12:00 o 18:00 a 20:00) o cierra una vez la que ya pasó. A cada pago le toca a lo más un turno por ventana; se prepara
// con el mismo núcleo del botón manual (`readDueReminder`) y todo lo que puede fallar antes de Meta pasa antes del
// reclamo. Un comprobante cancela el aviso de las 18:00 si llegó ese día y los de atraso mientras siga esperando
// validación (WD, 2026-12-24). Ya empezada la llamada a Meta, la fila nunca se vuelve a reclamar (P4 corregido). Sale
// desde el número por defecto, guardado en el chat, sin dejar la hora del equipo (Q1, Q2). En la ventana de la mañana,
// después de los recordatorios de pago, va el gancho de renovación (spec-55 E2, renewalHook.service), con el mismo
// reclamo, tope y reporte. Sin traslape: si una pasada sigue corriendo, la siguiente se salta; con una carga de
// créditos en curso también (spec-56 E1b-1). Una pasada que falla solo se loguea, sin datos personales: nunca tumba el
// bot.
import cron from "node-cron";
import { openTargets, sweepCountsOf, targetsWithoutRow } from "../mappers/paymentReminderLog.mapper.js";
import { isLateTurn, selectReminderTargets, sweepReadinessOf, turnsOfWindow, windowPhaseAt } from "../mappers/paymentReminderTurn.mapper.js";
import { PAYMENT_REMINDER_SWEEP_EVERY_MINUTES } from "../shared/limits.constants.js";
import { PAYMENT_REMINDER_WINDOWS, RENEWAL_HOOK_TURN } from "../shared/paymentReminderLog.constants.js";
import type { CalendarDay } from "../types/date.types.js";
import type {
  ClosedReminderWindows,
  ReminderTarget,
  ReminderProofCancelInput,
  ReminderWindowTargetsInput,
  SweepReadiness,
  SweepReadyTargetInput,
  SweepTargetInput,
  SweepTargetResult,
  SweepWindowInput
} from "../types/paymentReminderLog.types.js";
import { isBusinessDayInMexico, minuteOfDayInMexico, todayInMexico } from "../utils/fecha.js";
import { createLogger } from "../utils/logger.js";
import { toSafeErrorFields } from "../utils/safeError.js";
import { consumeClientTemplateOrLog } from "./clientTemplateLimit.service.js";
import { isCreditsUploadLockActive } from "./creditsUploadLock.service.js";
import { readDueReminder } from "./dueReminder.service.js";
import { loadCalendarOverrides } from "./nonWorkingDay.service.js";
import {
  claimReminder,
  closeReminderWindow,
  ensureRemindersActiveFrom,
  expireStaleSending,
  finishReminder,
  markReminderPending,
  readReminderRows,
  recordReminderNotSent,
  returnReminderToPending,
  sendClaimedReminder
} from "./paymentReminderLog.service.js";
import { hasProofInReview, hasProofToday, isBlockedContact, readUnsettledPayments } from "./paymentReminderTargets.service.js";
import { readHookReadiness, readHookTargets } from "./renewalHook.service.js";

const log = createLogger("payment-reminder-sweep");

/** Expresión de node-cron (5 campos): cada `PAYMENT_REMINDER_SWEEP_EVERY_MINUTES` minutos. */
const PAYMENT_REMINDER_SWEEP_CRON_EXPRESSION = `*/${PAYMENT_REMINDER_SWEEP_EVERY_MINUTES} * * * *`;

/** Evento de medición: cómo quedaron los pagos de una pasada. Campos fijos: solo conteos. */
const SWEEP_EVENT = "payment_reminders_sweep";

/** Hay una pasada corriendo: la siguiente se salta para no reclamar dos veces ni encimar consultas. */
let running = false;

/** Las ventanas de hoy que ya se cerraron (una sola instancia, B13): el cierre corre una vez por ventana y día. */
let closedToday: ClosedReminderWindows = { day: "", windows: [] };

/**
 * Día desde el que el barrido manda y reporta (spec-50 E3 R1, F2: el día del deploy no hace nada). Lo llena
 * `startPaymentReminderSweep`; mientras no arranca, ningún día lo alcanza.
 */
let activeFrom: CalendarDay = "9999-12-31";

/**
 * Prepara lo de un pago: el recordatorio con el núcleo del botón manual o, en el turno del gancho, el gancho de su
 * crédito (spec-55 E2), y dice qué se puede hacer con él.
 */
async function preparedReadiness(input: SweepTargetInput): Promise<SweepReadiness> {
  const { key, payment } = input.target;
  if (key.turn === RENEWAL_HOOK_TURN) return readHookReadiness(input);
  const outcome = await readDueReminder({ numeroCredito: key.numeroCredito, dueDay: key.dueDay, now: input.now });
  return sweepReadinessOf({ outcome, payment });
}

/** Lo preparado de un pago (`preparedReadiness`); si el número del cliente está bloqueado, nada (no va al reporte). */
async function readinessOfTarget(input: SweepTargetInput): Promise<SweepReadiness> {
  const readiness = await preparedReadiness(input);
  if (readiness.kind === "SKIP" || !readiness.waId) return readiness;
  return (await isBlockedContact({ waId: readiness.waId })) ? { kind: "SKIP" } : readiness;
}

/**
 * Un comprobante cancela este turno: a las 18:00 del día del pago, uno que llegó hoy (Q3); en un atraso, uno que sigue
 * esperando validación, llegue cuando llegue (WD, 2026-12-24: no se le manda "atrasado" a quien ya mandó su
 * comprobante y espera que lo revisen). Los demás turnos no se cancelan.
 */
async function isCancelledByProof(input: ReminderProofCancelInput): Promise<boolean> {
  const { key, waId, now } = input;
  const owner = { numeroCredito: key.numeroCredito, waId };
  if (key.turn === "DIA_TARDE") return hasProofToday({ ...owner, now });
  if (isLateTurn({ turn: key.turn })) return hasProofInReview(owner);
  return false;
}

/**
 * Manda un recordatorio listo: reclama la fila (si ya estaba tomada, nada); si un comprobante lo cancela
 * (`isCancelledByProof`), queda omitido; si el cliente ya tiene 3 plantillas en la hora, regresa a pendiente sin
 * llegar a Meta. Ya en Meta: enviado, o no enviado con el motivo (`sendClaimedReminder`), sin reintento.
 */
async function sendReadyTarget(input: SweepReadyTargetInput): Promise<SweepTargetResult> {
  const { target, now, prepared } = input;
  const { key } = target;
  const { waId } = prepared.message;
  if (!(await claimReminder({ key, now }))) return "SKIPPED";
  if (await isCancelledByProof({ key, waId, now: new Date() })) {
    await finishReminder({ key, status: "OMITIDO", reason: null, metaReason: null });
    return "OMITTED";
  }
  if (!consumeClientTemplateOrLog({ waId }).allowed) {
    await returnReminderToPending({ key, reason: "TOPE_PLANTILLAS", missingFields: [] });
    return "PENDING";
  }
  const sent = await sendClaimedReminder({ key, prepared, sentBy: "SWEEP" });
  return sent.kind === "SENT" ? "SENT" : "FAILED";
}

/** Atiende un pago en la ventana abierta: nada, pendiente con su motivo (se reintenta) o a mandar. */
async function sendTarget(input: SweepTargetInput): Promise<SweepTargetResult> {
  const readiness = await readinessOfTarget(input);
  if (readiness.kind === "SKIP") return "SKIPPED";
  if (readiness.kind === "NOT_READY") {
    const { reason, missingFields, level } = readiness;
    await markReminderPending({ key: input.target.key, reason, missingFields, level });
    return "PENDING";
  }
  return sendReadyTarget({ ...input, prepared: readiness.prepared });
}

/**
 * Anota como no enviado el turno de un pago que se quedó sin fila al cerrar la ventana: con su motivo si no estaba
 * listo, o "no salió a tiempo" si sí. Sin nada si no tocaba, si el número está bloqueado (`readinessOfTarget`) o si
 * un comprobante canceló el turno (`isCancelledByProof`).
 */
async function closeTarget(input: SweepTargetInput): Promise<void> {
  const { key } = input.target;
  const readiness = await readinessOfTarget(input);
  if (readiness.kind === "SKIP") return;
  if (readiness.kind === "NOT_READY") {
    await recordReminderNotSent({ key, reason: readiness.reason, missingFields: readiness.missingFields, level: readiness.level });
    return;
  }
  const { waId } = readiness;
  if (await isCancelledByProof({ key, waId, now: input.now })) return;
  await recordReminderNotSent({ key, reason: "FUERA_DE_VENTANA", missingFields: [] });
}

/**
 * A qué pagos les toca un turno de esa ventana y, si es la del gancho (la mañana), después de ellos, los créditos a
 * los que hoy les toca el gancho de renovación (spec-55 E2: primero los recordatorios de pago).
 */
async function windowTargets(input: ReminderWindowTargetsInput): Promise<ReminderTarget[]> {
  const { payments, rows, today, window, now } = input;
  const paymentTargets = selectReminderTargets({ payments, today, window });
  if (!turnsOfWindow({ window }).includes(RENEWAL_HOOK_TURN)) return paymentTargets;
  return [...paymentTargets, ...(await readHookTargets({ payments, rows, today, now }))];
}

/** La ventana abierta: atiende uno por uno los pagos que todavía no tienen su turno reclamado o terminado. */
async function sendWindow(input: SweepWindowInput): Promise<void> {
  const { today, window } = input;
  const [payments, rows] = await Promise.all([
    readUnsettledPayments({ day: today }),
    readReminderRows({ day: today, turns: turnsOfWindow({ window }) })
  ]);
  const targets = openTargets({ targets: await windowTargets({ ...input, payments, rows }), rows });
  const results: SweepTargetResult[] = [];
  for (const target of targets) results.push(await sendTarget({ target, now: new Date() }));
  const counts = sweepCountsOf({ results });
  if (counts.sent + counts.pending + counts.omitted + counts.failed > 0) log.info(SWEEP_EVENT, { window, ...counts });
}

/**
 * Cierra una ventana que ya pasó, una vez al día (Bordes 1 y 6): lo pendiente queda no enviado con su motivo y a los
 * pagos sin fila se les anota por qué no salió. Si el server estuvo caído, no se rellenan días pasados.
 */
async function closeWindowOnce(input: SweepWindowInput): Promise<void> {
  const { today, window } = input;
  if (closedToday.day === today && closedToday.windows.includes(window)) return;
  const turns = turnsOfWindow({ window });
  await closeReminderWindow({ day: today, turns });
  const [payments, rows] = await Promise.all([readUnsettledPayments({ day: today }), readReminderRows({ day: today, turns })]);
  const targets = targetsWithoutRow({ targets: await windowTargets({ ...input, payments, rows }), rows });
  for (const target of targets) await closeTarget({ target, now: input.now });
  closedToday = { day: today, windows: closedToday.day === today ? [...closedToday.windows, window] : [window] };
}

/**
 * Una pasada: antes del día de arranque (`activeFrom`, E3 R1) no hace nada; si no, recarga el calendario, vence lo
 * atorado y, en día hábil, atiende o cierra cada ventana.
 */
async function sweepPaymentReminders(): Promise<void> {
  const now = new Date();
  const today = todayInMexico({ now });
  if (today < activeFrom) return;
  await loadCalendarOverrides();
  const expired = await expireStaleSending({ now });
  if (expired > 0) log.warn("Recordatorios que quedaron a media llamada", { expired });
  if (!isBusinessDayInMexico({ day: today })) return;
  const minuteOfDay = minuteOfDayInMexico({ moment: now });
  for (const window of PAYMENT_REMINDER_WINDOWS) {
    const phase = windowPhaseAt({ window, minuteOfDay });
    if (phase === "ABIERTA") await sendWindow({ today, window, now });
    if (phase === "CERRADA") await closeWindowOnce({ today, window, now });
  }
}

/**
 * Hay una pasada corriendo (spec-56 E1b-1): la carga de créditos espera a que termine antes de cambiar números. Se
 * prende antes de revisar la marca, así una pasada que empezó justo antes de la toma también se espera.
 */
export function isPaymentReminderSweepRunning(): boolean {
  return running;
}

/**
 * Una pasada que no tumba nada y no se encima con otra: si falla, se loguea sin datos personales. Con una carga de
 * créditos en curso (marca vigente) salta el ciclo completo, gancho incluido (spec-56 E1b-1).
 */
async function sweepSafely(): Promise<void> {
  if (running) return;
  running = true;
  try {
    if (await isCreditsUploadLockActive({ now: new Date() })) return;
    await sweepPaymentReminders();
  } catch (error: unknown) {
    log.error("Falló el barrido de recordatorios de pago", { error: toSafeErrorFields(error) });
  } finally {
    running = false;
  }
}

/**
 * Lee (o, en el primer arranque, guarda) el día desde el que manda el barrido y lo programa cada
 * `PAYMENT_REMINDER_SWEEP_EVERY_MINUTES` minutos. Sin primera pasada: no frena el arranque y la ventana abierta se
 * atiende en el siguiente tic. Si no se puede leer el día de arranque, el error sube y el server no arranca.
 */
export async function startPaymentReminderSweep(): Promise<void> {
  activeFrom = await ensureRemindersActiveFrom({ now: new Date() });
  cron.schedule(PAYMENT_REMINDER_SWEEP_CRON_EXPRESSION, sweepSafely);
}
