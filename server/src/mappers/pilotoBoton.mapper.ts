// Reconoce qué hizo el cliente del piloto: qué botón tocó, si pidió renovar por texto o si su foto/PDF es
// un comprobante de pago (puro, sin BD).
import {
  PILOTO_HOOK_BUTTON,
  PILOTO_PAYMENT_BUTTONS,
  PILOTO_SEND_RECEIPT_BUTTON,
  PILOTO_STREAK_BUTTON
} from "../shared/pilotoTemplates.constants.js";
import { PROSPECT_STAGE } from "../shared/prospect.constants.js";
import type {
  AutomaticReceiptInput,
  PilotoPaymentButton,
  PilotoPaymentButtonKey,
  PilotoPaymentButtonKeyInput,
  PilotoPaymentButtonMessageInput,
  PlantillaBotonInput
} from "../types/piloto.types.js";
import type { RenewalEntry, RenewalEntryInput } from "../types/renovacion.types.js";
import { toSpacelessKey } from "../utils/normalize.js";
import { isFileMessageType } from "./messageType.mapper.js";

/** Texto que el cliente escribe para entrar a la renovación, en forma de clave sin espacios. */
const RENEWAL_TEXT_KEY = "renovar";

/** La clave es uno de los botones de `PILOTO_PAYMENT_BUTTONS` (narrowing real en vez de `as`). */
function isPilotoPaymentButtonKey(input: PilotoPaymentButtonKeyInput): input is PilotoPaymentButtonKey {
  return Object.prototype.hasOwnProperty.call(PILOTO_PAYMENT_BUTTONS, input.key);
}

/** Botón de pago por su texto sin acentos, emojis, mayúsculas ni espacios ("Ya pagué ✅" y "ya pague" → YA_PAGUE). */
const PAYMENT_BUTTON_BY_TEXT_KEY = new Map<string, PilotoPaymentButton>(
  Object.keys(PILOTO_PAYMENT_BUTTONS)
    .map((key) => ({ key }))
    .filter(isPilotoPaymentButtonKey)
    .map(({ key }) => [toSpacelessKey({ text: PILOTO_PAYMENT_BUTTONS[key] }), key])
);

/**
 * Botón de pago del piloto que tocó el cliente, o `null`. Los botones de plantilla (type "button") se reconocen por
 * su texto. Del bot solo cuenta "🧾 Mandar comprobante" (type "interactive", por su id), que equivale a "Ya pagué".
 */
export function pilotoPaymentButtonFromMessage(input: PilotoPaymentButtonMessageInput): PilotoPaymentButton | null {
  const { type, buttonText, interactiveBtnId } = input;
  if (type === "interactive") return interactiveBtnId === PILOTO_SEND_RECEIPT_BUTTON.id ? "YA_PAGUE" : null;
  if (type !== "button" || !buttonText) return null;
  return PAYMENT_BUTTON_BY_TEXT_KEY.get(toSpacelessKey({ text: buttonText })) ?? null;
}

/**
 * Una foto o PDF se toma como comprobante en automático, salvo en dos casos donde ya significa otra cosa:
 * en el flujo de prospectos son documentos de la solicitud (fotos del negocio, comprobante de domicilio; spec-12), y
 * con un comprobante en revisión se respeta el flujo actual ("sigue en revisión" + botón para reenviar) para no
 * duplicar comprobantes.
 */
export function isAutomaticReceipt(input: AutomaticReceiptInput): boolean {
  const isMedia = isFileMessageType({ type: input.type }) && Boolean(input.mediaUrl);
  return isMedia && input.stage !== PROSPECT_STAGE && input.stage !== input.pendingReceiptStage;
}

/** Texto del botón "¿Para qué sirve mi racha?" en forma de clave sin espacios. */
const STREAK_BUTTON_KEY = toSpacelessKey({ text: PILOTO_STREAK_BUTTON });

/** Botón "¿Para qué sirve mi racha?" de la plantilla del día −2 (solo como botón de plantilla, no texto escrito). */
export function isStreakButton(input: PlantillaBotonInput): boolean {
  const { type, buttonText } = input;
  return type === "button" && Boolean(buttonText) && toSpacelessKey({ text: buttonText ?? "" }) === STREAK_BUTTON_KEY;
}

/** Texto del botón del gancho ("Calcular mi próximo crédito") en forma de clave sin espacios. */
const HOOK_BUTTON_KEY = toSpacelessKey({ text: PILOTO_HOOK_BUTTON });

/** Entrada al flujo de renovación: botón del gancho (plantilla) o el cliente escribiendo solo "renovar". */
export function renewalEntryFromMessage(input: RenewalEntryInput): RenewalEntry | null {
  const { type, buttonText, text } = input;
  if (type === "button" && buttonText && toSpacelessKey({ text: buttonText }) === HOOK_BUTTON_KEY) return "TEMPLATE";
  if (type === "text" && toSpacelessKey({ text }) === RENEWAL_TEXT_KEY) return "TEXT";
  return null;
}
