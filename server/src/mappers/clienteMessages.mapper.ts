// Mensajes del flujo de cliente que se arman con datos (puro, sin envío): aviso de intento fallido, tope de intentos
// y datos de pago. Los textos fijos viven en shared/cliente.constants.ts. El nombre del titular ya no se muestra
// nunca (spec-48).
import { BOT_CLIENT_NUMBER_WORDS, CLIENTE_CONTACT_HOURS, PAYMENT_DATA_INSTRUCTION_TEXT } from "../shared/cliente.constants.js";
import { CLIENTE_CONTACT_FROM_ATTEMPT, MAX_CLIENTE_VERIFICATION_ATTEMPTS } from "../shared/limits.constants.js";
import type { ClienteAttemptMessageInput, ClienteContactInput, ClientePaymentData } from "../types/cliente.types.js";

/** " o comunícate al <tel>" desde el intento indicado, si hay teléfono de contacto; si no, nada. */
function contactSuffix(input: ClienteAttemptMessageInput): string {
  const phone = input.contactTel.trim();
  return input.attempts >= CLIENTE_CONTACT_FROM_ATTEMPT && phone ? ` o comunícate al ${phone}` : "";
}

/**
 * Aviso de intento fallido: el mismo cuando el número no existe y cuando es de otro teléfono (spec-48), para no
 * revelar que el crédito existe.
 */
export function buildNotFoundMessage(input: ClienteAttemptMessageInput): string {
  return `No encontramos ese número, verifícalo${contactSuffix(input)}.`;
}

/**
 * Tope de intentos (rareza #6, texto aprobado por WD; "número de cliente" aprobado por WD 2026-12-15, spec-56 E2): se
 * da el teléfono de contacto y su horario si existe.
 */
export function buildMaxAttemptsMessage(input: ClienteContactInput): string {
  const phone = input.contactTel.trim();
  const base = `No pudimos encontrar tu ${BOT_CLIENT_NUMBER_WORDS} después de ${MAX_CLIENTE_VERIFICATION_ATTEMPTS} intentos.`;
  return phone ? `${base} Comunícate al ${phone} ${CLIENTE_CONTACT_HOURS} y con gusto te ayudamos.` : base;
}

/** CLABE, referencia e instrucción, en mensajes separados para que se puedan copiar fácilmente. */
export function buildPaymentDataMessages(input: ClientePaymentData): string[] {
  return [
    `Cuenta CLABE a depositar: ${input.clabe}`,
    `Número de referencia (concepto): ${input.referencia}`,
    PAYMENT_DATA_INSTRUCTION_TEXT
  ];
}
