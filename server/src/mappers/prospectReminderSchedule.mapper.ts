// Cuentas puras del horario de los recordatorios a prospectos atorados (spec-53): cuándo toca cada uno según el último
// mensaje del cliente (el reloj), el horario silencioso de 9 p.m. a 8 a.m. en hora de México, la ventana de 24 h menos
// el margen y cuál toca ahora. Sin BD ni red: se prueban con fechas fijas.
import {
  REMINDER_FIRST_AFTER_MS,
  REMINDER_LAST_AFTER_MS,
  REMINDER_LATE_FALLBACK_TIME,
  REMINDER_MIN_GAP_MS,
  REMINDER_QUIET_END_TIME,
  REMINDER_QUIET_START_TIME,
  REMINDER_WINDOW_MARGIN_MS,
  WHATSAPP_FREE_TEXT_WINDOW_MS
} from "../shared/limits.constants.js";
import type { MomentInput } from "../types/date.types.js";
import type {
  LastReminderDueInput,
  NextReminderInput,
  ProspectReminderKind,
  ReminderAnchorInput,
  ReminderMarkInput,
  ReminderWindowInput
} from "../types/prospectReminder.types.js";
import { atMinuteOfDayInMexico, minuteOfDayInMexico } from "../utils/fecha.js";

/** El momento cae en el horario silencioso: de las 9 p.m. (incluida) a las 8 a.m. (sin incluir), hora de México. */
export function isQuietTime(input: MomentInput): boolean {
  const minute = minuteOfDayInMexico(input);
  return minute >= REMINDER_QUIET_START_TIME || minute < REMINDER_QUIET_END_TIME;
}

/** La marca es del mismo reloj: el recordatorio ya salió para este último mensaje (una de otro mensaje no cuenta). */
export function isMarkFor(input: ReminderMarkInput): boolean {
  return input.mark?.getTime() === input.anchor.getTime();
}

/** Cuándo toca el primero: 3 h después del reloj; si cae de noche, a las 8 a.m. que sigue. */
export function firstReminderDueAt(input: ReminderAnchorInput): Date {
  const due = new Date(input.anchor.getTime() + REMINDER_FIRST_AFTER_MS);
  if (!isQuietTime({ moment: due })) return due;
  const dayOffset = minuteOfDayInMexico({ moment: due }) >= REMINDER_QUIET_START_TIME ? 1 : 0;
  return atMinuteOfDayInMexico({ moment: due, dayOffset, minuteOfDay: REMINDER_QUIET_END_TIME });
}

/**
 * 23 h después del reloj; si cae de noche o de 8:30 a 9 p.m., se adelanta a las 8:30 p.m. de esa noche (la de antes
 * de la madrugada). La media hora de 8:30 a 9 también se adelanta: si no, un barrido atrasado la mandaría a la noche
 * y ya no saldría.
 */
function lastReminderBaseAt(input: ReminderAnchorInput): Date {
  const due = new Date(input.anchor.getTime() + REMINDER_LAST_AFTER_MS);
  const minute = minuteOfDayInMexico({ moment: due });
  if (!isQuietTime({ moment: due }) && minute < REMINDER_LATE_FALLBACK_TIME) return due;
  const dayOffset = minute >= REMINDER_LATE_FALLBACK_TIME ? 0 : -1;
  return atMinuteOfDayInMexico({ moment: due, dayOffset, minuteOfDay: REMINDER_LATE_FALLBACK_TIME });
}

/**
 * Cuándo toca el último: el de la regla de la noche o, si el primero salió tarde (barrido atrasado o caída), 3 h
 * después de que salió (P1), lo que sea más tarde. Si eso ya no cabe, `nextReminder` lo omite.
 */
export function lastReminderDueAt(input: LastReminderDueInput): Date {
  const base = lastReminderBaseAt(input);
  if (!input.firstSentAt) return base;
  const afterFirst = input.firstSentAt.getTime() + REMINDER_MIN_GAP_MS;
  return afterFirst > base.getTime() ? new Date(afterFirst) : base;
}

/** Se puede mandar en ese momento: antes de `reloj + 24 h − margen` y fuera del horario silencioso. */
export function canSendReminderAt(input: ReminderWindowInput): boolean {
  const closesAt = input.anchor.getTime() + WHATSAPP_FREE_TEXT_WINDOW_MS - REMINDER_WINDOW_MARGIN_MS;
  return input.now.getTime() < closesAt && !isQuietTime({ moment: input.now });
}

/**
 * Cuál recordatorio toca ahora para este reloj, o `null`. Nada si no se puede mandar ahora o si el último ya salió. Si
 * ya es hora del último, sale solo el último (nunca dos juntos), siempre que su hora quepa en la ventana y no sea de
 * noche; si no cabe, se omite. Si no, el primero, si ya es su hora y no ha salido. La hora exacta cuenta (≥).
 */
export function nextReminder(input: NextReminderInput): ProspectReminderKind | null {
  const { anchor, now, marks } = input;
  if (!canSendReminderAt({ anchor, now }) || isMarkFor({ mark: marks.lastReminderFor, anchor })) return null;
  const firstSent = isMarkFor({ mark: marks.firstReminderFor, anchor });
  const lastDue = lastReminderDueAt({ anchor, firstSentAt: firstSent ? (marks.firstReminderSentAt ?? null) : null });
  if (now.getTime() >= lastDue.getTime()) return canSendReminderAt({ anchor, now: lastDue }) ? "LAST" : null;
  return !firstSent && now.getTime() >= firstReminderDueAt({ anchor }).getTime() ? "FIRST" : null;
}
