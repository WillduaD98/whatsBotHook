// Regla del día al cambiar la fecha de una cita desde el panel, una sola para las visitas de prospectos ("Reagendar",
// spec-45) y las citas de renovación (spec-55 E3c): no a un día que ya pasó en México (hoy sí vale) ni al mismo día que
// ya tiene. Pura: cada dominio la traduce a su propio código de error.
import type { DayChangeInput, DayChangeProblem } from "../types/date.types.js";
import { isBeforeTodayInMexico } from "../utils/fecha.js";

/** Qué impide mover la cita a `toDay` (primero, que ya pasó; luego, que es el mismo), o `null` si se puede. */
export function dayChangeProblemOf(input: DayChangeInput): DayChangeProblem | null {
  const { toDay, fromDay, now } = input;
  if (isBeforeTodayInMexico({ day: toDay, now })) return "PAST_DAY";
  if (fromDay === toDay) return "SAME_DAY";
  return null;
}
