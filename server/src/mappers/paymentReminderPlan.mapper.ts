// Plan del recordatorio de pago (spec-50): qué plantilla toca según los días hábiles respecto del pago, contados en los
// dos sentidos con el calendario único (utils/fecha.ts). Lo usan el botón manual "Recordatorio" de la Cartera y, en
// spec-50 E3, el barrido automático, para que los dos elijan lo mismo. Puro: sin BD ni red.
import {
  PORTFOLIO_PILOTO_REMINDER_DAYS_BEFORE,
  PORTFOLIO_REMINDER_LONG_LATE_DAYS,
  PORTFOLIO_REMINDER_TWO_DAYS_LATE
} from "../shared/limits.constants.js";
import { PILOTO_REMINDER_TEMPLATES_BY_DAYS_LEFT } from "../shared/portfolio.constants.js";
import type { PaymentReminderKind } from "../types/paymentReminder.types.js";
import type { PortfolioReminderPlan, ReminderDayOffsetInput, ReminderKindInput } from "../types/portfolio.types.js";
import { countBusinessDaysAfter, countBusinessDaysBefore, isBusinessDayInMexico } from "../utils/fecha.js";

/**
 * Los días hábiles de hoy respecto del pago (spec-50, Bordes 4 y 8): negativo = faltan, 0 = el día del pago, positivo =
 * atraso. Pago el viernes: miércoles −2, jueves −1, viernes 0 (también después de las 20:00), lunes 1, martes 2,
 * miércoles 3. Si `dueDay` se volvió inhábil, −1 y −2 se cuentan desde él y el atraso empieza el siguiente hábil.
 * Solo tiene sentido con hoy hábil (en un día inhábil no aplica nada: ver `reminderPlanForDay`). Los conteos se cortan
 * donde ya no cambia la plantilla.
 */
export function reminderBusinessDayOffset(input: ReminderDayOffsetInput): number {
  const { dueDay, today } = input;
  if (today === dueDay) return 0;
  if (today > dueDay) return countBusinessDaysAfter({ from: dueDay, to: today, limit: PORTFOLIO_REMINDER_LONG_LATE_DAYS });
  return -countBusinessDaysBefore({ from: today, to: dueDay, limit: PORTFOLIO_PILOTO_REMINDER_DAYS_BEFORE + 1 });
}

/**
 * El plan del recordatorio de hoy para un pago (spec-50): si hoy no es día hábil (fin de semana, festivo o día
 * agregado), `DIA_INHABIL` sin plantilla (WD: "NADA APLICA si no es dia habil oficial"); si no, el que toca por los días
 * hábiles respecto del pago (`portfolioReminderPlanFor`). Lo usan el renglón de la Cartera y el envío.
 */
export function reminderPlanForDay(input: ReminderDayOffsetInput): PortfolioReminderPlan {
  if (!isBusinessDayInMexico({ day: input.today })) return { kind: "DIA_INHABIL" };
  return portfolioReminderPlanFor({ lateDays: reminderBusinessDayOffset(input) });
}

/**
 * Plantilla del aviso genérico según los días de atraso (spec-18): al corriente (días negativos) → `antes` (Arquitecto,
 * "Bordes de Tests"); vence hoy → `hoy`; 1 día → `atraso`; 2 → `atraso2`; 3 o más → `atrasolargo`.
 */
export function reminderKindFor(input: ReminderKindInput): PaymentReminderKind {
  if (input.lateDays < 0) return "antes";
  if (input.lateDays === 0) return "hoy";
  if (input.lateDays >= PORTFOLIO_REMINDER_LONG_LATE_DAYS) return "atrasolargo";
  if (input.lateDays >= PORTFOLIO_REMINDER_TWO_DAYS_LATE) return "atraso2";
  return "atraso";
}

/**
 * Qué hace "Recordatorio" según los días hábiles respecto del pago (spec-27, spec-50; ver `reminderBusinessDayOffset`):
 * faltan más de 2 → aún no toca; de −2 al día de pago → la plantilla del piloto que toca; 1 día de atraso o más → el
 * aviso genérico (`reminderKindFor`).
 */
export function portfolioReminderPlanFor(input: ReminderKindInput): PortfolioReminderPlan {
  if (input.lateDays > 0) return { kind: "GENERIC", reminderKind: reminderKindFor(input) };
  const daysLeft = -input.lateDays;
  const template = PILOTO_REMINDER_TEMPLATES_BY_DAYS_LEFT.find((_, position) => position === daysLeft);
  if (daysLeft > PORTFOLIO_PILOTO_REMINDER_DAYS_BEFORE || !template) return { kind: "NOT_YET" };
  return { kind: "PILOTO", template };
}
