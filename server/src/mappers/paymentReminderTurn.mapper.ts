// Piezas puras del barrido de recordatorios de pago (spec-50 E3): a qué turno corresponde cada plantilla, en qué
// ventana sale, dónde va el momento respecto de cada ventana, a qué pagos les toca algo ahora, qué se puede hacer con
// lo preparado, qué hace el botón manual con un turno (E3 R1) y cómo se lee un envío que falló. Sin BD ni red.
import { MetaSendError } from "../errors/MetaErrores.js";
import { PilotoError } from "../errors/PilotoErrores.js";
import {
  PAYMENT_REMINDER_EVENING_END_MINUTE,
  PAYMENT_REMINDER_EVENING_START_MINUTE,
  PAYMENT_REMINDER_MORNING_END_MINUTE,
  PAYMENT_REMINDER_MORNING_START_MINUTE
} from "../shared/limits.constants.js";
import {
  PAYMENT_REMINDER_DUE_DAY_TURNS,
  PAYMENT_REMINDER_LATE_TURNS,
  PAYMENT_REMINDER_TURNS,
  PILOTO_PROFILE_MISSING_FIELD
} from "../shared/paymentReminderLog.constants.js";
import { PILOTO_META_REJECTION_CODES } from "../shared/pilotoTemplates.constants.js";
import type {
  ManualReminderAction,
  ManualReminderActionInput,
  ManualReminderKeyInput,
  MinuteOfDayValueInput,
  PaymentReminderLogKey,
  PaymentReminderTargetsInput,
  PaymentReminderTurn,
  PaymentReminderWindowInput,
  PaymentReminderWindow,
  PreparedReminderTurnInput,
  ReminderPlanTurnInput,
  ReminderSendFailure,
  ReminderSendFailureInput,
  ReminderTarget,
  ReminderTemplateKey,
  ReminderTemplateTurnInput,
  ReminderTurnInput,
  ReminderWindowMinutes,
  ReminderWindowPhase,
  ReminderWindowPhaseInput,
  SweepReadiness,
  SweepReadinessInput
} from "../types/paymentReminderLog.types.js";
import { amountDueOf } from "./creditPaymentAmount.mapper.js";
import { findMissingFields } from "./paymentReminder.mapper.js";
import { reminderPlanForDay } from "./paymentReminderPlan.mapper.js";
import { reminderPrefsOf } from "./reminderPrefs.mapper.js";
import { minuteOfDayInMexico, todayInMexico } from "../utils/fecha.js";

/**
 * El turno de cada plantilla (spec-50, sección 1). `due_date_action` es el de las 9:00; en la tarde pasa a `DIA_TARDE`
 * (`turnOfTemplate`). El gancho y los avisos genéricos "antes" y "hoy" no son recordatorios de la Cartera: sin turno.
 */
const TURN_BY_TEMPLATE: Record<ReminderTemplateKey, PaymentReminderTurn | null> = {
  faltan_dos_dias_pago_racha: "ANTES_2",
  streak_alert: "ANTES_1",
  due_date_action: "DIA_MANANA",
  prox_credito_gancho: null,
  antes: null,
  hoy: null,
  atraso: "ATRASO_1",
  atraso2: "ATRASO_2",
  atrasolargo: "MOROSO"
};

/** Minutos (hora de México) de cada ventana: abre incluido, cierra excluido (Bordes 1). */
const WINDOW_MINUTES: Record<PaymentReminderWindow, ReminderWindowMinutes> = {
  MANANA: { start: PAYMENT_REMINDER_MORNING_START_MINUTE, end: PAYMENT_REMINDER_MORNING_END_MINUTE },
  TARDE: { start: PAYMENT_REMINDER_EVENING_START_MINUTE, end: PAYMENT_REMINDER_EVENING_END_MINUTE }
};

/** El turno de una plantilla en esa ventana: la del día del pago es `DIA_MANANA` o, en la tarde, `DIA_TARDE`. */
export function turnOfTemplate(input: ReminderTemplateTurnInput): PaymentReminderTurn | null {
  const turn = TURN_BY_TEMPLATE[input.templateKey];
  return turn === "DIA_MANANA" && input.window === "TARDE" ? "DIA_TARDE" : turn;
}

/** El turno del plan de hoy de un pago; día inhábil o "aún no toca" no tienen turno. */
export function turnOfPlan(input: ReminderPlanTurnInput): PaymentReminderTurn | null {
  const { plan, window } = input;
  if (plan.kind === "PILOTO") return turnOfTemplate({ templateKey: plan.template, window });
  if (plan.kind === "GENERIC") return turnOfTemplate({ templateKey: plan.reminderKind, window });
  return null;
}

/** El turno de un recordatorio ya preparado (el que mandó una persona, Bordes 7). */
export function turnOfPrepared(input: PreparedReminderTurnInput): PaymentReminderTurn | null {
  const { prepared, window } = input;
  const templateKey = prepared.kind === "PILOTO" ? prepared.message.template.name : prepared.message.kind;
  return turnOfTemplate({ templateKey, window });
}

/** La ventana en que sale un turno: solo el de las 18:00 del día del pago sale en la tarde. */
function windowOfTurn(input: ReminderTurnInput): PaymentReminderWindow {
  return input.turn === "DIA_TARDE" ? "TARDE" : "MANANA";
}

/** Los turnos que salen en esa ventana, en el orden del reporte. */
export function turnsOfWindow(input: PaymentReminderWindowInput): PaymentReminderTurn[] {
  return PAYMENT_REMINDER_TURNS.filter((turn) => windowOfTurn({ turn }) === input.window);
}

/**
 * La ventana a la que cuenta un envío manual según la hora (Bordes 7): antes de las 18:00 la mañana (el día del pago,
 * `DIA_MANANA`); desde las 18:00 la tarde (`DIA_TARDE`).
 */
export function windowAt(input: MinuteOfDayValueInput): PaymentReminderWindow {
  return input.minuteOfDay < PAYMENT_REMINDER_EVENING_START_MINUTE ? "MANANA" : "TARDE";
}

/** Dónde va ese minuto respecto de la ventana: 9:00 y 18:00 justas ya están abiertas; 12:00 y 20:00, cerradas. */
export function windowPhaseAt(input: ReminderWindowPhaseInput): ReminderWindowPhase {
  const { start, end } = WINDOW_MINUTES[input.window];
  if (input.minuteOfDay < start) return "ANTES";
  return input.minuteOfDay < end ? "ABIERTA" : "CERRADA";
}

/** El turno es de atraso: "Con acuerdo" lo apaga (Q5). */
function isLateTurn(input: ReminderTurnInput): boolean {
  return PAYMENT_REMINDER_LATE_TURNS.some((lateTurn) => lateTurn === input.turn);
}

/**
 * Los pagos a los que hoy les toca un turno de esa ventana, con la clave de su fila (spec-50, sección 1): sin liquidar,
 * con plan de hoy (día hábil y ya toca) y, si el crédito está "Con acuerdo", sin los de atraso (no van al reporte).
 */
export function selectReminderTargets(input: PaymentReminderTargetsInput): ReminderTarget[] {
  const { today, window } = input;
  return input.payments.flatMap((payment) => {
    if (payment.settledAt) return [];
    const turn = turnOfPlan({ plan: reminderPlanForDay({ dueDay: payment.dueDay, today }), window });
    if (!turn || windowOfTurn({ turn }) !== window) return [];
    if (isLateTurn({ turn }) && reminderPrefsOf({ payment }).withAgreement) return [];
    return [{ key: { numeroCredito: payment.numeroCredito, dueDay: payment.dueDay, turn, day: today }, payment }];
  });
}

/**
 * Qué se puede hacer con un pago ya preparado: sin teléfono o sin perfil del piloto ("racha"), y el aviso genérico con
 * datos vacíos, todavía no (se reintenta en la ventana y al cerrar va al reporte); ya cubierto, liquidado, el pago
 * cambió, aún no toca o día inhábil, nada (no va al reporte); si no, listo para mandar.
 */
export function sweepReadinessOf(input: SweepReadinessInput): SweepReadiness {
  const { outcome } = input;
  if (outcome.kind === "BLOCKED") {
    const { waId } = outcome;
    if (outcome.code === "SIN_TELEFONO") return { kind: "NOT_READY", reason: "SIN_TELEFONO", missingFields: [], waId: null };
    if (outcome.code === "SIN_DATOS_PILOTO") {
      return { kind: "NOT_READY", reason: "FALTAN_DATOS", missingFields: [PILOTO_PROFILE_MISSING_FIELD], waId };
    }
    return { kind: "SKIP" };
  }
  if (amountDueOf({ cycle: input.payment }) <= 0) return { kind: "SKIP" };
  const { prepared } = outcome;
  const { waId } = prepared.message;
  if (prepared.kind === "PILOTO") return { kind: "READY", prepared, waId };
  const missingFields = findMissingFields({ kind: prepared.message.kind, fields: prepared.message.fields });
  if (missingFields.length > 0) return { kind: "NOT_READY", reason: "FALTAN_DATOS", missingFields, waId };
  return { kind: "READY", prepared, waId };
}

/**
 * La fila de hoy del recordatorio que va a mandar una persona (Bordes 7): el turno que usa esa plantilla (el día del
 * pago, antes de las 18:00 el de la mañana y desde las 18:00 el de la tarde). `null` si la plantilla no es de un turno.
 */
export function manualReminderKey(input: ManualReminderKeyInput): PaymentReminderLogKey | null {
  const { numeroCredito, prepared, dueDay, now } = input;
  const turn = turnOfPrepared({ prepared, window: windowAt({ minuteOfDay: minuteOfDayInMexico({ moment: now }) }) });
  return turn ? { numeroCredito, dueDay, turn, day: todayInMexico({ now }) } : null;
}

/**
 * Qué hace el botón manual con el turno según su fila de hoy (WD, E3 R1 "Reenvío manual"). Día del pago: ya enviado →
 * se reenvía sin fila; mandándose → 409 "se está mandando". Los demás turnos: enviado o mandándose → 409 "ya se mandó
 * hoy". Sin fila, pendiente, no enviado u omitido → se reclama. También da el 409 de un reclamo que perdió la carrera.
 */
export function manualReminderActionOf(input: ManualReminderActionInput): ManualReminderAction {
  const { turn, status } = input;
  const dueDay = PAYMENT_REMINDER_DUE_DAY_TURNS.some((dueDayTurn) => dueDayTurn === turn);
  if (status === "ENVIANDO") return { kind: "BLOCKED", code: dueDay ? "RECORDATORIO_SALIENDO" : "RECORDATORIO_YA_ENVIADO" };
  if (status === "ENVIADO") return dueDay ? { kind: "RESEND" } : { kind: "BLOCKED", code: "RECORDATORIO_YA_ENVIADO" };
  return { kind: "CLAIM" };
}

/**
 * Cómo quedó un envío que ya empezó con Meta (P4 corregido): si Meta lo rechazó, `META_RECHAZO` con su código y título
 * (o el texto del error del piloto, que ya los trae); cualquier otra falla (timeout, red, BD) es "no sabemos si salió".
 * Nunca se vuelve a mandar.
 */
export function sendFailureOf(input: ReminderSendFailureInput): ReminderSendFailure {
  const { error } = input;
  if (error instanceof MetaSendError) {
    return { reason: "META_RECHAZO", metaReason: `${error.metaCode}: ${error.metaTitle}` };
  }
  if (error instanceof PilotoError && PILOTO_META_REJECTION_CODES.some((code) => code === error.pilotoCode)) {
    return { reason: "META_RECHAZO", metaReason: error.message };
  }
  return { reason: "ENVIO_INCIERTO", metaReason: null };
}
