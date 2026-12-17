// Valores fijos del flujo de cliente (menú de cliente, verificación por número de crédito y comprobantes): stages,
// botones, propósitos y textos fijos. Solo valores: sus types viven en types/cliente.types.ts, los mensajes que se
// arman con datos en mappers/clienteMessages.mapper.ts y los topes de intentos en shared/limits.constants.ts. Los
// valores (stages guardados en BD, ids de botón y textos) no cambian aunque los nombres estén en inglés.
import type { MenuButton } from "../types/whatsapp.types.js";
import { APPLY_MENU_BUTTON } from "./prospectMessages.constants.js";

/** Stages del flujo de cliente, tal como se guardan en `Conversation.stage`. */
export const CLIENTE_STAGES = {
  MENU: "CLIENTE:menu",
  WAITING_CREDIT_NUMBER: "CLIENTE:espera_num_credito",
  WAITING_RECEIPT: "CLIENTE:espera_comprobante",
  /** Comprobante recibido y en revisión: se queda aquí hasta que un asesor lo revise o el cliente lo reenvíe. */
  RECEIPT_PENDING: "CLIENTE:comprobante_pendiente"
} as const;

/** Prefijo de los stages del flujo de cliente: la escalera le pasa al flujo todo stage que empiece así. */
export const CLIENTE_STAGE_PREFIX = "CLIENTE:";

/** Llave de `Conversation.slots` donde el flujo de cliente guarda su estado. */
export const CLIENTE_SLOT_KEY = "cliente";

/**
 * Para qué se verifica el número de crédito: "Datos para pagar" o "Ya pagué". Se separan al verificar. Los
 * valores se guardan en `slots.cliente.purpose`.
 */
export const CLIENTE_PURPOSES = {
  PAYMENT_DATA: "datos_pago",
  RECEIPT: "comprobante"
} as const;

/** Ids de los botones que manda el flujo de cliente. */
export const CLIENTE_BUTTON_IDS = {
  PAYMENT_DATA: "CLIENTE_DATOS_PAGO",
  RECEIPT: "CLIENTE_COMPROBANTE",
  MAIN_MENU: "CLIENTE_MENU_PRINCIPAL",
  RESEND_RECEIPT: "CLIENTE_REENVIAR_COMPROBANTE"
} as const;

/** Botón "💳 Datos para pagar" del menú de cliente. */
const PAYMENT_DATA_BUTTON: MenuButton = { id: CLIENTE_BUTTON_IDS.PAYMENT_DATA, title: "💳 Datos para pagar" };

/** Botón "🧾 Ya pagué" del menú de cliente. */
const RECEIPT_BUTTON: MenuButton = { id: CLIENTE_BUTTON_IDS.RECEIPT, title: "🧾 Ya pagué" };

/** Botón "↩️ Menú principal" del menú de cliente. */
const MAIN_MENU_BUTTON: MenuButton = { id: CLIENTE_BUTTON_IDS.MAIN_MENU, title: "↩️ Menú principal" };

/** Texto del menú de cliente. */
export const CLIENTE_MENU_BODY_TEXT = "👤 *Menú de cliente*\n\n¿Qué necesitas?";

/** Botones del menú de cliente, en el orden en que se muestran. */
export const CLIENTE_MENU_BUTTONS: MenuButton[] = [PAYMENT_DATA_BUTTON, RECEIPT_BUTTON, MAIN_MENU_BUTTON];

/**
 * Botón para descartar el comprobante en revisión y mandar otro. WhatsApp limita el título de un botón a 20
 * caracteres; "Reenviar comprobante" tiene justo 20.
 */
export const CLIENTE_RESEND_RECEIPT_BUTTON: MenuButton = {
  id: CLIENTE_BUTTON_IDS.RESEND_RECEIPT,
  title: "Reenviar comprobante"
};

/** Botones que acompañan a "comprobante recibido" y "sigue en revisión": solo "Reenviar comprobante". */
export const CLIENTE_RESEND_RECEIPT_BUTTONS: MenuButton[] = [CLIENTE_RESEND_RECEIPT_BUTTON];

/** Horario de atención del teléfono de contacto (spec-05, texto de #6 aprobado por WD). */
export const CLIENTE_CONTACT_HOURS = "de lunes a viernes de 8:30 a.m. a 5:30 p.m.";

/**
 * Cómo el bot le nombra al cliente su número de cliente, separado y en minúsculas (spec-56 E2; aprobado por WD
 * 2026-12-15). Es propia del bot: el panel usa "NumeroCliente".
 */
export const BOT_CLIENT_NUMBER_WORDS = "número de cliente";

/** Pregunta del número (spec-56 E2; aprobado por WD 2026-12-15): se acepta el de cliente o el de crédito. */
export const ASK_CREDIT_NUMBER_TEXT = `Escribe tu ${BOT_CLIENT_NUMBER_WORDS}`;

/** Pide la foto o el PDF del comprobante. */
export const ASK_RECEIPT_TEXT = "Envíame la foto o el PDF de tu comprobante de pago.";

/** La foto o el documento no se pudo descargar (rareza #10). */
export const MEDIA_NOT_RECEIVED_TEXT = "No pudimos recibir tu foto, intenta de nuevo";

/** Comprobante guardado y en revisión. */
export const RECEIPT_RECEIVED_TEXT = "✅ Recibimos tu comprobante. En breve lo validaremos.";

/** Ya hay un comprobante en revisión. */
export const RECEIPT_IN_REVIEW_TEXT = "⏳ Tu comprobante sigue en revisión. En breve lo validaremos.";

/** Instrucción que sigue a la CLABE y el número de concepto. */
export const PAYMENT_DATA_INSTRUCTION_TEXT =
  "📋 Copia la CLABE y el número de concepto para tu transferencia. Con estos tú puedes realizar tu transferencia.";

/**
 * Aviso a un cliente del piloto sin crédito ligado a su WhatsApp (rareza #17; texto aprobado por WD en spec-52, ya sin
 * decir cuántos dígitos tiene un número de crédito; "número de cliente" aprobado por WD 2026-12-15, spec-56 E2). Los
 * nombres de los botones salen de los del menú de cliente, que se manda enseguida, para que no se desalineen.
 */
export const CLIENTE_NO_ACTIVE_CREDIT_TEXT =
  `No encontramos un crédito ligado a este número de WhatsApp. Si ya eres cliente, toca ${PAYMENT_DATA_BUTTON.title} o ` +
  `${RECEIPT_BUTTON.title} y escribe tu ${BOT_CLIENT_NUMBER_WORDS}. Si no eres cliente, toca ${MAIN_MENU_BUTTON.title}.`;

/**
 * Su WhatsApp está registrado pero no tiene ningún crédito sin liquidar (spec-56 E2, caso 1 de WD): se le ofrece
 * solicitar un crédito en vez de pedirle el número. Sirve para liquidado y para dado de baja (aprobado por WD
 * 2026-12-15).
 */
export const CLIENTE_ALL_SETTLED_TEXT = "No tienes un crédito activo con nosotros. ¿Te gustaría solicitar uno?";

/** Botones de ese aviso: "Quiero un crédito" (lo atiende la entrada a prospectos, E27) y "↩️ Menú principal". */
export const CLIENTE_ALL_SETTLED_BUTTONS: MenuButton[] = [APPLY_MENU_BUTTON, MAIN_MENU_BUTTON];

/** Última intención que se guarda al entrar al flujo de cliente. */
export const CLIENTE_INTENT = "CLIENTE";
