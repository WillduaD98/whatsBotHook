// Citas de renovación: la cita a guardar → su documento de BD, las de BD → lo que muestra el panel (DTO de cita,
// spec-08), lectura del filtro `?status=` y de los cambios de estado y de fecha con Zod, qué efecto tiene el cambio de
// estado en el perfil del piloto (spec-55 E3a, con la captura del crédito nuevo en el body, E3b) y si una cita sigue
// sin confirmar (spec-55 E3c). Puro, sin BD. Las llaves de BD y del DTO son las de siempre.
import { PilotoError } from "../errors/PilotoErrores.js";
import {
  appointmentDateBodySchema,
  appointmentParamsSchema,
  appointmentStatusBodySchema,
  appointmentStatusQuerySchema
} from "../schemas/renovacionCita.schema.js";
import { MIN_LOYALTY_LEVEL } from "../shared/loyaltyLevel.constants.js";
import { UNCONFIRMED_RENEWAL_APPOINTMENT_STATUSES } from "../shared/renovacion.constants.js";
import type {
  AppointmentDateRequest,
  AppointmentStatusChangeInput,
  AppointmentStatusQueryInput,
  AppointmentStatusRequestInput,
  RenewalAppointmentRefInput,
  RenewalEffect,
  RenewalEffectInput,
  RenewalProfileChange,
  RenewalProfileEffect,
  RenewalAppointmentDocument,
  RenewalAppointmentDocumentInput,
  RenewalAppointmentDto,
  RenewalAppointmentDtoInput,
  RenewalAppointmentDtosInput,
  RenewalAppointmentStatus
} from "../types/renovacion.types.js";
import type {
  CaptureFitInput,
  RenewalCapture,
  StatusBodyErrorCode,
  StatusBodyIssuesInput
} from "../types/renewalCapture.types.js";

/**
 * Filtro `?status=` del panel: ausente o vacío = todas; un valor que no es un estado de cita es error del que llama
 * (PilotoError STATUS_CITA_INVALIDO → 400, igual que antes).
 */
export function toAppointmentStatusFilter(input: AppointmentStatusQueryInput): RenewalAppointmentStatus | undefined {
  const parsed = appointmentStatusQuerySchema.safeParse(input.value);
  if (!parsed.success) throw new PilotoError({ pilotoCode: "STATUS_CITA_INVALIDO" });
  return parsed.data || undefined;
}

/**
 * El cambio de estado que pide el panel: el id de la ruta (uno mal formado → 400 DATOS_INVALIDOS), el estado del body
 * (otra llave o un estado desconocido → 400 STATUS_CITA_INVALIDO) y, si viene, el crédito nuevo (spec-55 E3b): un
 * NumeroCredito de más de 10 caracteres → 400 NUMERO_CREDITO_INVALIDO (el texto aprobado); otro dato mal → 400
 * DATOS_INVALIDOS.
 */
export function toAppointmentStatusChange(input: AppointmentStatusRequestInput): AppointmentStatusChangeInput {
  const params = appointmentParamsSchema.safeParse(input.params);
  if (!params.success) throw new PilotoError({ pilotoCode: "DATOS_INVALIDOS" });
  const body = appointmentStatusBodySchema.safeParse(input.body);
  if (!body.success) throw new PilotoError({ pilotoCode: statusBodyErrorCode({ issues: body.error.issues }) });
  const { status, capture } = body.data;
  return { id: params.data.id, status, ...(capture && { capture }) };
}

/** El error de un body de cambio de estado que no pasó: por el NumeroCredito, por otro dato de la captura o por el estado. */
function statusBodyErrorCode(input: StatusBodyIssuesInput): StatusBodyErrorCode {
  const captureIssues = input.issues.filter((issue) => issue.path[0] === CAPTURE_KEY);
  if (captureIssues.some((issue) => issue.path[1] === CAPTURE_CREDIT_NUMBER_KEY)) return "NUMERO_CREDITO_INVALIDO";
  return captureIssues.length > 0 ? "DATOS_INVALIDOS" : "STATUS_CITA_INVALIDO";
}

/**
 * El día nuevo que pide el panel para una cita (spec-55 E3c): el id de la ruta y el body `{ day }` (uno mal formado,
 * otra llave o un día que no es `YYYY-MM-DD` → 400 DATOS_INVALIDOS).
 */
export function toAppointmentDateChange(input: AppointmentStatusRequestInput): AppointmentDateRequest {
  const params = appointmentParamsSchema.safeParse(input.params);
  const body = appointmentDateBodySchema.safeParse(input.body);
  if (!params.success || !body.success) throw new PilotoError({ pilotoCode: "DATOS_INVALIDOS" });
  return { id: params.data.id, day: body.data.day };
}

/** Llave del body del cambio de estado que trae el crédito nuevo, y la de su NumeroCredito (spec-55 E3b). */
const CAPTURE_KEY = "capture" satisfies keyof AppointmentStatusChangeInput;
const CAPTURE_CREDIT_NUMBER_KEY = "creditNumber" satisfies keyof RenewalCapture;

/**
 * Lo que le pasa al perfil con cada efecto de "Renovado", como expresiones de Mongo sobre sus valores actuales (con su
 * piso). Lo usan el cambio de estado (spec-55 E3a) y la captura del crédito nuevo (spec-55 E3b).
 */
export const PROFILE_CHANGE_BY_EFFECT: Readonly<Record<RenewalProfileEffect, RenewalProfileChange>> = {
  APPLY: { renovaciones: { $add: ["$renovaciones", 1] }, nivel: { $add: ["$nivel", 1] } },
  UNDO: {
    renovaciones: { $max: [0, { $subtract: ["$renovaciones", 1] }] },
    nivel: { $max: [MIN_LOYALTY_LEVEL, { $subtract: ["$nivel", 1] }] }
  }
};

/**
 * El crédito nuevo (`capture`) no va con este cambio de estado (spec-55 E3b): falta cuando la cita entra a "Renovado"
 * por primera vez, o sobra en cualquier otro cambio. Un "Renovado" repetido (doble clic) lo ignora, sin error nuevo.
 */
export function isCaptureMisplaced(input: CaptureFitInput): boolean {
  if (input.needsCapture) return !input.hasCapture;
  return input.hasCapture && !input.repeatsRenewed;
}

/**
 * Qué le toca al perfil según la marca de la cita antes y después del cambio (spec-55 E3a): se pone → `APPLY`, se
 * quita → `UNDO`, sigue igual → `NONE` (por eso un doble clic en "renovado" suma una sola vez).
 */
export function renewalEffectOf(input: RenewalEffectInput): RenewalEffect {
  if (input.isApplied === input.wasApplied) return "NONE";
  return input.isApplied ? "APPLY" : "UNDO";
}

/** Si la cita sigue sin confirmar (pendiente de confirmar o de fecha): el cliente aún le puede cambiar la fecha. */
export function isUnconfirmedAppointment(input: RenewalAppointmentRefInput): boolean {
  return UNCONFIRMED_RENEWAL_APPOINTMENT_STATUSES.some((status) => status === input.appointment.status);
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

/** La cita como la ve el panel; `nombre`, `fechaCita` y `capturedCreditNumber` solo si hay (WD, spec-08, spec-55 E3b-3). */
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
    ...(appointment.capturedCreditNumber != null ? { capturedCreditNumber: appointment.capturedCreditNumber } : {}),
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
