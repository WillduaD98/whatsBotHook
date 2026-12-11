// Intentos fallidos de verificación del flujo de cliente (spec-48): registrar uno y contar los de la ventana móvil de
// 24 h de un número de WhatsApp (el 52 y el 521 juntos, `waIdVariants`). Un acierto no reinicia la cuenta.
import { ClienteVerificationAttempt } from "../models/ClienteVerificationAttempt.js";
import { CLIENTE_VERIFICATION_WINDOW_MS } from "../shared/limits.constants.js";
import type { ClienteVerificationAttemptInput } from "../types/cliente.types.js";
import { waIdVariants } from "../utils/normalize.js";

/** Guarda un intento fallido de ese WhatsApp en ese momento. */
export async function recordFailedVerification(input: ClienteVerificationAttemptInput): Promise<void> {
  await ClienteVerificationAttempt.create({ waId: input.waId, at: input.now });
}

/** Cuántos intentos fallidos tiene ese WhatsApp en las 24 h anteriores a `now`. */
export async function countRecentFailedVerifications(input: ClienteVerificationAttemptInput): Promise<number> {
  const since = new Date(input.now.getTime() - CLIENTE_VERIFICATION_WINDOW_MS);
  return ClienteVerificationAttempt.countDocuments({ waId: { $in: waIdVariants({ waId: input.waId }) }, at: { $gt: since } });
}
