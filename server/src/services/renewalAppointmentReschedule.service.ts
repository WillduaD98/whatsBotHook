// "Reagendar" una cita de renovación desde el panel 🔥 Piloto (spec-55 E3c): cambia el día de una cita abierta con la
// regla del día compartida con las visitas (spec-45): ni un día pasado ni el mismo. La escritura es condicional a que la
// cita siga como se leyó (mismo día y mismo estado, §12): si alguien la cambió en medio, 409 y no se toca. Solo una cita
// "pendiente de fecha" pasa a "cita confirmada", en la misma escritura. El historial se crea solo si el cambio ganó.
import { PilotoError } from "../errors/PilotoErrores.js";
import { panelActor } from "../mappers/changeActor.mapper.js";
import { dayChangeProblemOf } from "../mappers/dayChange.mapper.js";
import { RenewalAppointment } from "../models/RenovacionCita.js";
import { RenewalAppointmentDateChange } from "../models/RenewalAppointmentDateChange.js";
import { OPEN_RENEWAL_APPOINTMENT_STATUSES, RENEWAL_APPOINTMENT_STATUS } from "../shared/renovacion.constants.js";
import type { DayChangeInput, DayChangeProblem } from "../types/date.types.js";
import type { PilotoErrorCode } from "../types/piloto.types.js";
import type {
  AppointmentDateChangeInput,
  AppointmentDateWriteInput,
  RenewalAppointmentLean,
  RenewalAppointmentRefInput
} from "../types/renovacion.types.js";
import { findAppointmentOrThrow } from "./renovacionCita.service.js";

/** Código de error del piloto por cada problema de la regla del día compartida. */
const APPOINTMENT_DAY_PROBLEM_CODE: Readonly<Record<DayChangeProblem, PilotoErrorCode>> = {
  PAST_DAY: "DIA_PASADO",
  SAME_DAY: "MISMO_DIA"
};

/** La regla del día (`dayChangeProblemOf`) con los errores del piloto: día pasado → 400, el mismo día → 400. */
function requireAppointmentDayChange(input: DayChangeInput): void {
  const problem = dayChangeProblemOf(input);
  if (problem) throw new PilotoError({ pilotoCode: APPOINTMENT_DAY_PROBLEM_CODE[problem] });
}

/** Solo una cita abierta cambia de fecha; "Renovado" y "No renovó" están cerradas → 409 CITA_CERRADA. */
function requireOpenAppointment(input: RenewalAppointmentRefInput): void {
  const isOpen = OPEN_RENEWAL_APPOINTMENT_STATUSES.some((status) => status === input.appointment.status);
  if (!isOpen) throw new PilotoError({ pilotoCode: "CITA_CERRADA" });
}

/**
 * Pone el día nuevo solo si la cita sigue como se leyó (mismo día y mismo estado); "pendiente de fecha" pasa a "cita
 * confirmada" en la misma escritura. Si alguien la cambió en medio → 409 CITA_YA_CAMBIO.
 */
async function writeAppointmentDay(input: AppointmentDateWriteInput): Promise<RenewalAppointmentLean> {
  const { appointment, day } = input;
  const isPendingDate = appointment.status === RENEWAL_APPOINTMENT_STATUS.PENDING_DATE;
  const status = isPendingDate ? RENEWAL_APPOINTMENT_STATUS.CONFIRMED : appointment.status;
  const after = await RenewalAppointment.findOneAndUpdate(
    { _id: appointment._id, fechaCita: appointment.fechaCita ?? null, status: appointment.status },
    { $set: { fechaCita: day, status } },
    { returnDocument: "after" }
  ).lean<RenewalAppointmentLean>();
  if (!after) throw new PilotoError({ pilotoCode: "CITA_YA_CAMBIO" });
  return after;
}

/**
 * "Reagendar" (spec-55 E3c): día pasado → 400 (antes de leer nada); cita que no existe → 404; cerrada → 409; el mismo
 * día → 400; cambiada en medio → 409. Si gana, guarda el historial (quién, del token) y devuelve la cita como quedó.
 */
export async function rescheduleRenewalAppointment(input: AppointmentDateChangeInput): Promise<RenewalAppointmentLean> {
  const { id, day, actor, now } = input;
  requireAppointmentDayChange({ toDay: day, fromDay: null, now });
  const appointment = await findAppointmentOrThrow({ id });
  requireOpenAppointment({ appointment });
  requireAppointmentDayChange({ toDay: day, fromDay: appointment.fechaCita ?? null, now });
  const after = await writeAppointmentDay({ appointment, day });
  await RenewalAppointmentDateChange.create({
    appointmentId: appointment._id,
    waId: appointment.waId,
    fromDay: appointment.fechaCita ?? null,
    toDay: day,
    actor: panelActor({ username: actor }),
    at: now
  });
  return after;
}
