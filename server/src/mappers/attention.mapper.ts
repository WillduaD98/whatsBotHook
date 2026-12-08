// Reglas puras de la solicitud de atención personalizada (spec-14 A4a): las transiciones permitidas entre estados
// (§16 regla 9), con qué estado empieza, cuándo un mensaje la pide, qué nombre se acepta y el aviso del 3.er "no
// entendí" seguido. Sin BD ni envíos.
import { ATTENTION_MENU_BUTTON_ID } from "../shared/attention.constants.js";
import { UNKNOWN_ESCALATION_OPENING_TEXT } from "../shared/attentionMessages.constants.js";
import type { AttentionStatus } from "../shared/attention.types.js";
import { CLIENTE_CONTACT_HOURS } from "../shared/cliente.constants.js";
import { MAX_ATTENTION_NAME_LENGTH } from "../shared/limits.constants.js";
import type { TextInput } from "../shared/text.types.js";
import type {
  AttentionEntryInput,
  AttentionFirstStatusInput,
  AttentionTransitionInput,
  UnknownEscalationInput
} from "../types/attention.types.js";
import { isAttentionRequest } from "../utils/intentPatterns.js";

/**
 * Transiciones permitidas de cada estado: de un estado solo se pasa a los de su lista; cualquier otra es un error
 * nuestro. Empezar una solicitud (en `ASKING_NAME` o `ASKING_REASON`) no es transición: es reiniciar.
 */
const ATTENTION_TRANSITIONS: Readonly<Record<AttentionStatus, readonly AttentionStatus[]>> = {
  ASKING_NAME: ["ASKING_REASON"],
  ASKING_REASON: ["WRITING"],
  WRITING: ["QUEUED"],
  QUEUED: []
};

/** De `from` se puede pasar a `to` (§16 regla 9: transiciones explícitas). */
export function isAllowedAttentionTransition(input: AttentionTransitionInput): boolean {
  return ATTENTION_TRANSITIONS[input.from].includes(input.to);
}

/** Con qué estado empieza la solicitud: si ya tenemos el nombre, directo al motivo. */
export function firstAttentionStatus(input: AttentionFirstStatusInput): AttentionStatus {
  return input.knownName === null ? "ASKING_NAME" : "ASKING_REASON";
}

/** El mensaje pide atención personalizada: el botón "Atención personal" o la frase "atención personalizada". */
export function isAttentionEntry(input: AttentionEntryInput): boolean {
  return input.interactiveBtnId === ATTENTION_MENU_BUTTON_ID || isAttentionRequest({ text: input.text });
}

/** El nombre que escribió la persona, sin espacios de sobra; `null` si viene vacío o pasa del tope (se vuelve a pedir). */
export function readAttentionName(input: TextInput): string | null {
  const name = input.text.trim();
  return name.length > 0 && name.length <= MAX_ATTENTION_NAME_LENGTH ? name : null;
}

/**
 * Aviso del 3.er "no entendí" seguido (texto aprobado por WD): el teléfono de contacto con su horario y la opción de
 * pedir atención aquí mismo. Sin teléfono configurado se omite esa parte (como en spec-05).
 */
export function buildUnknownEscalationText(input: UnknownEscalationInput): string {
  const phone = input.contactTel.trim();
  if (!phone) return `${UNKNOWN_ESCALATION_OPENING_TEXT} Puedes pedir atención personalizada aquí mismo.`;
  return (
    `${UNKNOWN_ESCALATION_OPENING_TEXT} Puedes llamarnos al ${phone} ${CLIENTE_CONTACT_HOURS}, ` +
    "o pedir atención personalizada aquí mismo."
  );
}
