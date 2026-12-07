// Citas de renovación: la cita a guardar → su documento de BD, las de BD → lo que muestra el panel (DTO de cita,
// spec-08) y lectura del filtro `?status=` con Zod. Puro, sin BD. Las llaves de BD y del DTO son las de siempre.
import { PilotoError } from "../errors/PilotoErrores.js";
import { appointmentStatusQuerySchema } from "../schemas/renovacionCita.schema.js";
import type {
  AppointmentStatusQueryInput,
  RenewalAppointmentDocument,
  RenewalAppointmentDocumentInput,
  RenewalAppointmentDto,
  RenewalAppointmentDtoInput,
  RenewalAppointmentDtosInput,
  RenewalAppointmentStatus
} from "../types/renovacion.types.js";

/**
 * Filtro `?status=` del panel: ausente o vacío = todas; un valor que no es un estado de cita es error del que llama
 * (PilotoError STATUS_CITA_INVALIDO → 400, igual que antes).
 */
export function toAppointmentStatusFilter(input: AppointmentStatusQueryInput): RenewalAppointmentStatus | undefined {
  const parsed = appointmentStatusQuerySchema.safeParse(input.value);
  if (!parsed.success) throw new PilotoError({ pilotoCode: "STATUS_CITA_INVALIDO" });
  return parsed.data || undefined;
}

/** La cita a guardar con las llaves de BD del modelo RenovacionCita. */
export function toRenewalAppointmentDocument(input: RenewalAppointmentDocumentInput): RenewalAppointmentDocument {
  const { appointment } = input;
  return {
    waId: appointment.waId,
    numeroCredito: appointment.creditNumber,
    monto: appointment.amount,
    plazoSemanas: appointment.termWeeks,
    tasaSemanal: appointment.weeklyRate,
    cuotaSemanal: appointment.weeklyPayment,
    fechaCita: appointment.appointmentDate,
    status: appointment.status
  };
}

/** La cita como la ve el panel; `nombre` y `fechaCita` solo si hay (WD, spec-08). */
export function toRenewalAppointmentDto(input: RenewalAppointmentDtoInput): RenewalAppointmentDto {
  const { appointment, clientName } = input;
  return {
    id: appointment._id.toString(),
    waId: appointment.waId,
    numeroCredito: appointment.numeroCredito,
    ...(clientName != null ? { nombre: clientName } : {}),
    monto: appointment.monto,
    plazoSemanas: appointment.plazoSemanas,
    cuotaSemanal: appointment.cuotaSemanal,
    ...(appointment.fechaCita != null ? { fechaCita: appointment.fechaCita } : {}),
    status: appointment.status,
    createdAt: appointment.createdAt.toISOString()
  };
}

/** Une cada cita con el nombre de su crédito (si su número de crédito ya no está en Créditos, va sin nombre). */
export function toRenewalAppointmentDtos(input: RenewalAppointmentDtosInput): RenewalAppointmentDto[] {
  const nameByCreditNumber = new Map(input.credits.map((credit) => [credit.numeroCredito, credit.nombre]));
  return input.appointments.map((appointment) =>
    toRenewalAppointmentDto({ appointment, clientName: nameByCreditNumber.get(appointment.numeroCredito) })
  );
}
