// Valores fijos del menú de preguntas frecuentes (FAQ): ids y títulos de sus botones, el texto del menú y la intención
// con que se guarda la conversación al mostrarlo. Los ids los manda faq.flow y vuelven en el mensaje del cliente
// cuando toca un botón; son contrato con Meta y con lo guardado en BD, no cambian.
import { ATTENTION_MENU_BUTTON } from "./attentionMessages.constants.js";
import { NAV_FAQ_BUTTON_ID, NAV_MENU_BUTTON_ID } from "./navigation.constants.js";

/** Id del botón "Requisitos ✅" (página 1): responde la intención REQUISITOS. */
export const FAQ_REQUIREMENTS_BUTTON_ID = "FAQ_REQ";

/** Id del botón "Montos 💰" (página 1): responde la intención MONTOS_PLAZOS. */
export const FAQ_AMOUNTS_BUTTON_ID = "FAQ_MONTOS";

/** Id del botón "Más ➜" (página 1): pasa a la página 2 del menú. */
export const FAQ_MORE_BUTTON_ID = "FAQ_MAS";

/** Id del botón "¿Cómo funciona?" (página 2): responde la intención EXPLICACION. */
export const FAQ_HOW_IT_WORKS_BUTTON_ID = "FAQ_FUNC";

/** Id del botón "¿Quiénes somos?" (página 2): responde la intención CONFIANZA. */
export const FAQ_ABOUT_US_BUTTON_ID = "FAQ_QUIEN";

/** Id del botón "⬅ Atrás" (página 2): regresa a la página 1 del menú. */
export const FAQ_BACK_BUTTON_ID = "FAQ_ATRAS";

/** Cuerpo del menú de preguntas frecuentes (las dos páginas). */
export const FAQ_MENU_BODY_TEXT = "*📌 Preguntas frecuentes*\n\nSobre que tema tienes dudas, elige:";

/** Botones de la página 1 del menú: Requisitos, Montos y Más. */
export const FAQ_MENU_FIRST_PAGE_BUTTONS = [
  { id: FAQ_REQUIREMENTS_BUTTON_ID, title: "Requisitos ✅" },
  { id: FAQ_AMOUNTS_BUTTON_ID, title: "Montos 💰" },
  { id: FAQ_MORE_BUTTON_ID, title: "Más ➜" }
] as const;

/** Botones de la página 2 del menú: ¿Cómo funciona?, ¿Quiénes somos? y Atrás. */
export const FAQ_MENU_SECOND_PAGE_BUTTONS = [
  { id: FAQ_HOW_IT_WORKS_BUTTON_ID, title: "¿Cómo funciona?" },
  { id: FAQ_ABOUT_US_BUTTON_ID, title: "¿Quiénes somos?" },
  { id: FAQ_BACK_BUTTON_ID, title: "⬅ Atrás" }
] as const;

/**
 * Botones que siguen a la respuesta de un tema: volver al menú de dudas, al menú inicial o pedir atención personalizada
 * (WD 2026-12-07, opción B: la opción fija de atención vive aquí; el menú principal no cambia).
 */
export const FAQ_AFTER_TOPIC_BUTTONS = [
  { id: NAV_FAQ_BUTTON_ID, title: "Tengo dudas 📌" },
  { id: NAV_MENU_BUTTON_ID, title: "Menú Inicial" },
  ATTENTION_MENU_BUTTON
] as const;

/** Última intención con que se guarda la conversación al mostrar el menú de preguntas frecuentes. */
export const FAQ_MENU_INTENT = "FAQ_MENU";
