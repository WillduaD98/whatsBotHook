// Textos y botones de la solicitud de atención personalizada (spec-14 A4a), aprobados por WD: las preguntas de nombre y
// motivo, el "¿es todo?", la confirmación y el aviso del 3.er "no entendí" seguido.
import { ATTENTION_DONE_BUTTON_ID, ATTENTION_MENU_BUTTON_ID } from "./attention.constants.js";
import { CLIENTE_CONTACT_HOURS } from "./cliente.constants.js";
import { NAV_MENU_BUTTON } from "./navigation.constants.js";

/** Botón que pide atención personalizada (WD 2026-12-07: "Atención personal", 17 caracteres; Meta permite 20). */
export const ATTENTION_MENU_BUTTON = { id: ATTENTION_MENU_BUTTON_ID, title: "Atención personal" } as const;

/** Botón "Es todo ✅": el único que pasa la solicitud de "Escribiendo…" a "En espera". */
export const ATTENTION_DONE_BUTTON = { id: ATTENTION_DONE_BUTTON_ID, title: "Es todo ✅" } as const;

/** Pregunta del nombre (se salta si el teléfono tiene crédito o prospecto con nombre). */
export const ATTENTION_NAME_QUESTION_TEXT = "¿Cuál es tu nombre?";

/** Pregunta del motivo. */
export const ATTENTION_REASON_QUESTION_TEXT = "Cuéntanos en qué te podemos ayudar";

/** Se manda una sola vez, después del primer mensaje del motivo, con el botón "Es todo ✅". */
export const ATTENTION_ANYTHING_ELSE_TEXT = "¿Es todo o quieres agregar algo más?";

/** Confirmación al apretar "Es todo ✅": la solicitud queda en la cola y el bot se calla. */
export const ATTENTION_QUEUED_TEXT = `Listo ✅ Alguien del equipo te escribe por aquí ${CLIENTE_CONTACT_HOURS}.`;

/** Botones del aviso del 3.er "no entendí" seguido: pedir atención o regresar al menú. */
export const UNKNOWN_ESCALATION_BUTTONS = [ATTENTION_MENU_BUTTON, NAV_MENU_BUTTON] as const;

/** Inicio del aviso del 3.er "no entendí" seguido. */
export const UNKNOWN_ESCALATION_OPENING_TEXT = "Parece que no te estoy entendiendo 🙏";
