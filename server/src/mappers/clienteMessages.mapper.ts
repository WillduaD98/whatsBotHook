// Mensajes del flujo de cliente que se arman con datos (puro, sin envío): nombre a confirmar, avisos de intento
// fallido, tope de intentos y datos de pago. Los textos fijos viven en shared/cliente.constants.ts.
import { CLIENTE_CONTACT_HOURS, PAYMENT_DATA_INSTRUCTION_TEXT } from "../shared/cliente.constants.js";
import { CLIENTE_CONTACT_FROM_ATTEMPT, MAX_CLIENTE_VERIFICATION_ATTEMPTS } from "../shared/limits.constants.js";
import type { TextInput } from "../shared/text.types.js";
import type { ClienteAttemptMessageInput, ClienteContactInput, ClientePaymentData } from "../types/cliente.types.js";
import { splitWords } from "../utils/normalize.js";

/** Nombre que se muestra al confirmar identidad: "primer nombre + inicial" ("ana maría ruiz" → "ana M."). */
export function formatClienteDisplayName(input: TextInput): string {
  const [first, second] = splitWords(input);
  if (!first) return "";
  return second ? `${first} ${second.charAt(0).toUpperCase()}.` : first;
}

/** Pregunta de confirmación de identidad con el nombre ya formateado. */
export function buildConfirmNameQuestion(input: TextInput): string {
  return `¿Tu nombre es ${input.text}?`;
}

/** " o comunícate al <tel>" desde el intento indicado, si hay teléfono de contacto; si no, nada. */
function contactSuffix(input: ClienteAttemptMessageInput): string {
  const phone = input.contactTel.trim();
  return input.attempts >= CLIENTE_CONTACT_FROM_ATTEMPT && phone ? ` o comunícate al ${phone}` : "";
}

/** Aviso de número de crédito no encontrado. */
export function buildNotFoundMessage(input: ClienteAttemptMessageInput): string {
  return `No encontramos ese número, verifícalo${contactSuffix(input)}.`;
}

/** Aviso de nombre rechazado por el cliente. */
export function buildMismatchMessage(input: ClienteAttemptMessageInput): string {
  return `Ese número no corresponde, verifícalo${contactSuffix(input)}.`;
}

/** Tope de intentos (rareza #6, texto aprobado por WD): se da el teléfono de contacto y su horario si existe. */
export function buildMaxAttemptsMessage(input: ClienteContactInput): string {
  const phone = input.contactTel.trim();
  const base = `No pudimos encontrar tu número de crédito después de ${MAX_CLIENTE_VERIFICATION_ATTEMPTS} intentos.`;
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
