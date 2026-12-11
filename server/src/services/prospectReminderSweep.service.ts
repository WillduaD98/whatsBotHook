// Barrido periódico de los recordatorios a prospectos atorados (spec-53): cada `REMINDER_SWEEP_EVERY_MINUTES` busca a
// los prospectos en "Calificando" que no han contestado, decide cuál recordatorio les toca (mapper puro), lo reclama
// de forma atómica y lo manda como texto libre desde el número al que escribió el cliente, guardado en su chat. Sin
// `setTimeout`: un reinicio no pierde ni repite recordatorios. Sin traslape: si una pasada sigue corriendo, la
// siguiente se salta. Un envío o una pasada que fallan solo se loguean, sin PII: nunca tumban el bot. Un rechazo de
// Meta que llega después (131047) queda en el estado del mensaje y no se reintenta.
import cron from "node-cron";
import { reminderText, selectReminderTargets } from "../mappers/prospectReminder.mapper.js";
import { canSendReminderAt } from "../mappers/prospectReminderSchedule.mapper.js";
import { REMINDER_SWEEP_EVERY_MINUTES } from "../shared/limits.constants.js";
import type { ProspectReminderKind, ReminderSendInput } from "../types/prospectReminder.types.js";
import { createLogger } from "../utils/logger.js";
import { toSafeErrorFields } from "../utils/safeError.js";
import { sendBotNoticeSafely } from "./botNotice.service.js";
import { claimProspectReminder, findReminderCandidates, readReminderExclusions } from "./prospectReminder.service.js";

const log = createLogger("prospect-reminder-sweep");

/** Expresión de node-cron (5 campos): cada `REMINDER_SWEEP_EVERY_MINUTES` minutos. */
const REMINDER_SWEEP_CRON_EXPRESSION = `*/${REMINDER_SWEEP_EVERY_MINUTES} * * * *`;

/** Evento de medición (spec-53): recordatorios enviados en una pasada. Campos fijos: `first` y `last` (conteos). */
const SENT_EVENT = "prospect_reminders_sent";

/** Hay una pasada corriendo: la siguiente se salta para no mandar dos veces ni encimar consultas. */
let running = false;

/**
 * Reclama y manda un recordatorio. Devuelve cuál salió, o `null`. Después del reclamo se revisa otra vez la ventana
 * (`24 h − margen`) y el horario: si ya no cabe, queda marcado y no sale. Se manda con `sendBotNoticeSafely`: si Meta
 * falla, el reclamo ya quedó (no se reintenta) y se loguea sin PII; un fallo de la BD al guardarlo en el chat sube a la
 * pasada (§9).
 */
async function sendReminder(input: ReminderSendInput): Promise<ProspectReminderKind | null> {
  const { target } = input;
  if (!(await claimProspectReminder({ target, now: new Date() }))) return null;
  if (!canSendReminderAt({ anchor: target.anchor, now: new Date() })) return null;
  const sent = await sendBotNoticeSafely({
    waId: target.waId,
    senderPhoneNumberId: target.phoneNumberId,
    text: reminderText({ kind: target.kind, step: target.step }),
    failureLog: "No se pudo mandar el recordatorio al prospecto"
  });
  return sent ? target.kind : null;
}

/** Una pasada: elige a quién le toca, manda y loguea cuántos de cada uno salieron (solo los conteos). */
async function sweepReminders(): Promise<void> {
  const now = new Date();
  const candidates = await findReminderCandidates({ now });
  if (candidates.length === 0) return;
  const exclusions = await readReminderExclusions({ waIds: candidates.map((candidate) => candidate.waId) });
  const targets = selectReminderTargets({ candidates, exclusions, now });
  const sent = await Promise.all(targets.map((target) => sendReminder({ target })));
  const first = sent.filter((kind) => kind === "FIRST").length;
  const last = sent.filter((kind) => kind === "LAST").length;
  if (first + last > 0) log.info(SENT_EVENT, { first, last });
}

/** Una pasada que no tumba nada y no se encima con otra: si falla, se loguea sin datos personales. */
async function sweepSafely(): Promise<void> {
  if (running) return;
  running = true;
  try {
    await sweepReminders();
  } catch (error: unknown) {
    log.error("Falló el barrido de recordatorios a prospectos", { error: toSafeErrorFields(error) });
  } finally {
    running = false;
  }
}

/**
 * Arranca el barrido: una primera pasada (si falla, solo se loguea y el server arranca igual) y luego cada
 * `REMINDER_SWEEP_EVERY_MINUTES` minutos.
 */
export async function startProspectReminderSweep(): Promise<void> {
  await sweepSafely();
  cron.schedule(REMINDER_SWEEP_CRON_EXPRESSION, sweepSafely);
}
