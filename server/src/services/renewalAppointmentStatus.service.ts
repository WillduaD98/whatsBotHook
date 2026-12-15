// Cambiar el estado de una cita de renovación desde el panel 🔥 Piloto (spec-55 E3a). Cualquier estado pasa a
// cualquiera; solo "renovado" tiene efecto: al entrar, +1 renovación y +1 nivel en el perfil del piloto de ese teléfono;
// al salir, −1 y −1 (nunca bajan del piso). La marca `renewalApplied` de la cita cambia en la MISMA escritura atómica
// que el estado (§12), así que un doble clic suma una sola vez. Sin transacción: si el perfil no está o su escritura
// falla al entrar, la cita regresa a su estado y marca anteriores (compensación). La primera entrada a "renovado"
// captura además el crédito nuevo, en una transacción (renewalCapture.service, spec-55 E3b). Logs sin PII: solo el id
// de la cita.
import { PilotoError } from "../errors/PilotoErrores.js";
import { isCaptureMisplaced, PROFILE_CHANGE_BY_EFFECT, renewalEffectOf } from "../mappers/renovacionCita.mapper.js";
import { ClienteCredito } from "../models/ClienteCredito.js";
import { CreditPayment } from "../models/CreditPayment.js";
import { RenewalAppointment } from "../models/RenovacionCita.js";
import { RENEWAL_APPOINTMENT_STATUS } from "../shared/renovacion.constants.js";
import type {
  AppointmentStatusChangeInput,
  CreditSettledLean,
  RenewalAppointmentDto,
  RenewalAppointmentLean,
  RenewalAppointmentRefInput,
  RenewalProfileChangeInput
} from "../types/renovacion.types.js";
import { createLogger } from "../utils/logger.js";
import { activeClienteFilter, clienteWaIdFilter } from "./clienteCredito.service.js";
import { captureRenewal } from "./renewalCapture.service.js";
import { findAppointmentOrThrow, toPanelAppointment } from "./renovacionCita.service.js";

const log = createLogger("renewalAppointmentStatus");

/**
 * Antes de marcar "renovado" (WD, spec-55 E3a): el crédito de la cita debe estar en la Cartera y liquidado (si no →
 * 409 CREDITO_SIN_LIQUIDAR, mismo texto en los dos casos) y el teléfono debe tener perfil del piloto ACTIVO (si no →
 * 409).
 */
async function requireRenewable(input: RenewalAppointmentRefInput): Promise<void> {
  const { appointment } = input;
  const [payment, hasProfile] = await Promise.all([
    CreditPayment.findOne({ numeroCredito: appointment.numeroCredito }).select("settledAt").lean<CreditSettledLean>(),
    ClienteCredito.exists(activeClienteFilter({ waId: appointment.waId }))
  ]);
  if (!payment?.settledAt) throw new PilotoError({ pilotoCode: "CREDITO_SIN_LIQUIDAR" });
  if (!hasProfile) throw new PilotoError({ pilotoCode: "SIN_PERFIL_PILOTO" });
}

/**
 * Cambia estado y marca en una sola escritura y devuelve la cita como estaba ANTES (de ahí sale el efecto). Si la cita
 * se borró en medio → 404.
 */
async function writeStatus(input: AppointmentStatusChangeInput): Promise<RenewalAppointmentLean> {
  const isApplied = input.status === RENEWAL_APPOINTMENT_STATUS.RENEWED;
  const before = await RenewalAppointment.findOneAndUpdate(
    { _id: input.id },
    { $set: { status: input.status, renewalApplied: isApplied } },
    { returnDocument: "before" }
  ).lean<RenewalAppointmentLean>();
  if (!before) throw new PilotoError({ pilotoCode: "CITA_NO_ENCONTRADA" });
  return before;
}

/** Regresa la cita a su estado y marca de antes, solo si sigue como la dejó este cambio ("renovado" con la marca). */
async function revertStatus(input: RenewalAppointmentRefInput): Promise<void> {
  const { appointment } = input;
  await RenewalAppointment.updateOne(
    { _id: appointment._id, status: RENEWAL_APPOINTMENT_STATUS.RENEWED, renewalApplied: true },
    { $set: { status: appointment.status, renewalApplied: appointment.renewalApplied === true } }
  );
}

/**
 * Aplica el efecto al perfil del teléfono (waId normalizado, mismo filtro del piloto) en una sola escritura; dice si
 * encontró el perfil (`matchedCount`). Sumar exige el perfil activo; deshacer va sobre el perfil aunque esté inactivo,
 * para no dejar el +1 pegado si lo desactivaron en medio (spec-55 E3a).
 */
async function changeRenewalProfile(input: RenewalProfileChangeInput): Promise<boolean> {
  const lookup = { waId: input.waId };
  const filter = input.effect === "APPLY" ? activeClienteFilter(lookup) : clienteWaIdFilter(lookup);
  const result = await ClienteCredito.updateOne(filter, [{ $set: PROFILE_CHANGE_BY_EFFECT[input.effect] }], { updatePipeline: true });
  return result.matchedCount > 0;
}

/**
 * Entrar a "renovado": +1/+1. Si el perfil no aparece (`matchedCount` 0) → se revierte la cita y 409 SIN_PERFIL_PILOTO;
 * si la escritura falla → se revierte y sube la falla tal cual (500).
 */
async function applyRenewal(input: RenewalAppointmentRefInput): Promise<void> {
  const { appointment } = input;
  try {
    const found = await changeRenewalProfile({ waId: appointment.waId, effect: "APPLY" });
    if (found) return;
  } catch (error: unknown) {
    await revertStatus(input);
    throw error;
  }
  await revertStatus(input);
  throw new PilotoError({ pilotoCode: "SIN_PERFIL_PILOTO" });
}

/**
 * Salir de "renovado": −1/−1 con piso, aunque el perfil esté inactivo. Sin ningún perfil de ese teléfono, el estado
 * nuevo se queda, sin nada que deshacer, y se avisa en el log.
 */
async function undoRenewal(input: RenewalAppointmentRefInput): Promise<void> {
  const { appointment } = input;
  const found = await changeRenewalProfile({ waId: appointment.waId, effect: "UNDO" });
  if (found) return;
  log.warn("Se quitó Renovado a una cita sin perfil del piloto; no había nada que deshacer", {
    appointmentId: appointment._id.toString()
  });
}

/**
 * PATCH de la cita (spec-55 E3a): la lee (404) y, si va a entrar a "renovado", revisa crédito liquidado y perfil (409).
 * La primera vez que entra (sin crédito capturado) exige el crédito nuevo y lo captura todo en una transacción
 * (spec-55 E3b); si no, cambia estado y perfil como siempre. `capture` donde no toca → 400 DATOS_INVALIDOS, salvo en
 * un "Renovado" repetido, que no hace nada (doble clic). Responde la cita como la ve el panel.
 */
export async function changeAppointmentStatus(input: AppointmentStatusChangeInput): Promise<RenewalAppointmentDto> {
  const current = await findAppointmentOrThrow(input);
  const isRenewed = input.status === RENEWAL_APPOINTMENT_STATUS.RENEWED;
  const entersRenewed = isRenewed && current.renewalApplied !== true;
  if (entersRenewed) await requireRenewable({ appointment: current });
  const needsCapture = entersRenewed && !current.capturedCreditNumber;
  const hasCapture = input.capture !== undefined;
  if (isCaptureMisplaced({ needsCapture, hasCapture, repeatsRenewed: isRenewed && !entersRenewed })) {
    throw new PilotoError({ pilotoCode: "DATOS_INVALIDOS" });
  }
  if (needsCapture && input.capture) {
    return toPanelAppointment({ appointment: await captureRenewal({ appointment: current, capture: input.capture }) });
  }
  return changeStatusAndProfile(input);
}

/** El cambio de siempre (spec-55 E3a): estado y marca juntos, y el efecto en el perfil (+1/+1 al entrar, −1/−1 al salir). */
async function changeStatusAndProfile(input: AppointmentStatusChangeInput): Promise<RenewalAppointmentDto> {
  const before = await writeStatus(input);
  const isApplied = input.status === RENEWAL_APPOINTMENT_STATUS.RENEWED;
  const effect = renewalEffectOf({ wasApplied: before.renewalApplied === true, isApplied });
  if (effect === "APPLY") await applyRenewal({ appointment: before });
  if (effect === "UNDO") await undoRenewal({ appointment: before });
  return toPanelAppointment({ appointment: { ...before, status: input.status, renewalApplied: isApplied } });
}
