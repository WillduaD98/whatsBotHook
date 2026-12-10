// Acceso a datos de las citas de renovación del piloto: guardar la que agenda el bot y listarlas para el panel.
import type { QueryFilter } from "mongoose";
import { Credit } from "../models/Credit.js";
import { RenewalAppointment } from "../models/RenovacionCita.js";
import { toRenewalAppointmentDocument, toRenewalAppointmentDtos } from "../mappers/renovacionCita.mapper.js";
import { MAX_RENEWAL_APPOINTMENTS_PANEL } from "../shared/limits.constants.js";
import type {
  CreditNameLean,
  RenewalAppointmentDto,
  RenewalAppointmentInput,
  RenewalAppointmentLean,
  RenewalAppointmentListInput
} from "../types/renovacion.types.js";

/**
 * Upsert atómico por (waId, status, fechaCita): si el webhook reintenta el mismo mensaje no se duplica la cita, y un
 * cliente tiene a lo más una cita pendiente por día (o una sola solicitud "otro día" abierta).
 */
export async function saveRenewalAppointment(input: RenewalAppointmentInput): Promise<void> {
  const document = toRenewalAppointmentDocument({ appointment: input });
  await RenewalAppointment.findOneAndUpdate(
    // `?? null`: el tipo del schema admite `undefined`, pero la cita siempre trae día o `null` (sin cambio en la búsqueda).
    { waId: document.waId, status: document.status, fechaCita: document.fechaCita ?? null },
    { $set: document },
    { upsert: true, setDefaultsOnInsert: true }
  );
}

/** Citas para el panel (más recientes primero, hasta el tope), con el nombre del cliente tomado de Créditos. */
export async function findRenewalAppointmentsForPanel(input: RenewalAppointmentListInput): Promise<RenewalAppointmentDto[]> {
  const filter: QueryFilter<RenewalAppointmentLean> = input.status ? { status: input.status } : {};
  const appointments = await RenewalAppointment.find(filter)
    .sort({ createdAt: -1 })
    .limit(MAX_RENEWAL_APPOINTMENTS_PANEL)
    .lean<RenewalAppointmentLean[]>();
  const creditNumbers = [...new Set(appointments.map((appointment) => appointment.numeroCredito))];
  const credits = await Credit.find({ numeroCredito: { $in: creditNumbers } })
    .select("numeroCredito nombre")
    .lean<CreditNameLean[]>();
  return toRenewalAppointmentDtos({ appointments, credits });
}
