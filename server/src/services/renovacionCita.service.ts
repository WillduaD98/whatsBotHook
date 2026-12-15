// Acceso a datos de las citas de renovación del piloto: guardar la que agenda el bot, listarlas para el panel, armar
// una sola como la ve el panel (con el nombre de su cliente) o leerla por id (404), y la cita abierta del cliente y su cambio de fecha desde
// el bot (spec-55 E3c). El cambio de estado y el de fecha desde el panel viven en sus propios services.
import type { QueryFilter } from "mongoose";
import { PilotoError } from "../errors/PilotoErrores.js";
import { Credit } from "../models/Credit.js";
import { RenewalAppointment } from "../models/RenovacionCita.js";
import { toRenewalAppointmentDocument, toRenewalAppointmentDto, toRenewalAppointmentDtos } from "../mappers/renovacionCita.mapper.js";
import { MAX_RENEWAL_APPOINTMENTS_PANEL } from "../shared/limits.constants.js";
import { OPEN_RENEWAL_APPOINTMENT_STATUSES, UNCONFIRMED_RENEWAL_APPOINTMENT_STATUSES } from "../shared/renovacion.constants.js";
import { waIdVariants } from "../utils/normalize.js";
import type {
  ClientAppointmentLookupInput,
  ClientAppointmentRescheduleInput,
  CreditNameLean,
  RenewalAppointmentDto,
  RenewalAppointmentIdInput,
  RenewalAppointmentInput,
  RenewalAppointmentLean,
  RenewalAppointmentListInput,
  RenewalAppointmentRefInput,
  RenewalAppointmentsInput,
  RenewalAppointmentWaIdInput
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
  return toRenewalAppointmentDtos({ appointments, credits: await readCreditNames({ appointments }) });
}

/** El nombre de cada crédito de las citas, tomado de Créditos (una sola consulta). */
async function readCreditNames(input: RenewalAppointmentsInput): Promise<CreditNameLean[]> {
  const creditNumbers = [...new Set(input.appointments.map((appointment) => appointment.numeroCredito))];
  return Credit.find({ numeroCredito: { $in: creditNumbers } })
    .select("numeroCredito nombre")
    .lean<CreditNameLean[]>();
}

/** La cita como está ahora, para el panel; si ya no existe → 404 CITA_NO_ENCONTRADA. */
export async function findAppointmentOrThrow(input: RenewalAppointmentIdInput): Promise<RenewalAppointmentLean> {
  const appointment = await RenewalAppointment.findById(input.id).lean<RenewalAppointmentLean>();
  if (!appointment) throw new PilotoError({ pilotoCode: "CITA_NO_ENCONTRADA" });
  return appointment;
}

/**
 * La cita abierta más reciente del cliente (spec-55 E3c: pendiente, confirmada o por confirmar renovación), buscando
 * su teléfono en todas sus variantes ("521…" y "52…"); `null` si no tiene (o solo cerradas).
 */
export async function findOpenRenewalAppointment(input: RenewalAppointmentWaIdInput): Promise<RenewalAppointmentLean | null> {
  return RenewalAppointment.findOne({
    waId: { $in: waIdVariants({ waId: input.waId }) },
    status: { $in: OPEN_RENEWAL_APPOINTMENT_STATUSES }
  })
    .sort({ createdAt: -1 })
    .lean<RenewalAppointmentLean>();
}

/** El filtro de la cita del slot: ese id, de ese teléfono (en sus variantes) y todavía sin confirmar. */
function unconfirmedAppointmentFilter(input: ClientAppointmentLookupInput): QueryFilter<RenewalAppointmentLean> {
  return {
    _id: input.id,
    waId: { $in: waIdVariants({ waId: input.waId }) },
    status: { $in: UNCONFIRMED_RENEWAL_APPOINTMENT_STATUSES }
  };
}

/** La cita del slot si sigue siendo de ese teléfono y sin confirmar (nunca se confía en el id guardado); si no, `null`. */
export async function findUnconfirmedAppointment(input: ClientAppointmentLookupInput): Promise<RenewalAppointmentLean | null> {
  return RenewalAppointment.findOne(unconfirmedAppointmentFilter(input)).lean<RenewalAppointmentLean>();
}

/**
 * El cliente le cambia la fecha a SU cita desde el bot (spec-55 E3c): escritura condicional a que siga sin confirmar
 * (si un asesor la confirmó en medio, no cambia nada y devuelve `null`). Monto, plazo, tasa y cuota no se tocan.
 */
export async function rescheduleAppointmentByClient(input: ClientAppointmentRescheduleInput): Promise<RenewalAppointmentLean | null> {
  return RenewalAppointment.findOneAndUpdate(
    unconfirmedAppointmentFilter(input),
    { $set: { status: input.status, fechaCita: input.appointmentDate } },
    { returnDocument: "after" }
  ).lean<RenewalAppointmentLean>();
}

/** Una cita como la ve el panel, con el nombre de su cliente (spec-55 E3a: la respuesta del cambio de estado). */
export async function toPanelAppointment(input: RenewalAppointmentRefInput): Promise<RenewalAppointmentDto> {
  const { appointment } = input;
  const credits = await readCreditNames({ appointments: [appointment] });
  const clientName = credits.find((credit) => credit.numeroCredito === appointment.numeroCredito)?.nombre;
  return toRenewalAppointmentDto({ appointment, clientName });
}
