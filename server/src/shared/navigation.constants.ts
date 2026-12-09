// Navegación del bot: ids de los botones "Menú" y "Tengo dudas", prefijo de los stages del menú de preguntas
// frecuentes, palabras clave de navegación ("retomar", "menú") y los textos y botones con que la escalera de un
// mensaje entrante guía al cliente (menú principal, siguiente paso, "usa los botones", "no te entendí"). Los ids los
// ponen varios dominios al mandar sus mensajes y los atiende la escalera; son contrato con Meta y con lo guardado.

/** Id del botón que regresa al menú principal (títulos "Menú" o "Menú Inicial"). */
export const NAV_MENU_BUTTON_ID = "NAV_MENU";

/** Id del botón que abre el menú de preguntas frecuentes (título "Tengo dudas 📌"). */
export const NAV_FAQ_BUTTON_ID = "NAV_FAQ";

/** Id del botón de preguntas frecuentes del menú principal y de los botones de siguiente paso (E23). */
export const MENU_FAQ_BUTTON_ID = "MENU_FAQ";

/** Prefijo de los stages del menú de preguntas frecuentes (`FAQ_MENU:1`, `FAQ_MENU:2`). */
export const FAQ_MENU_STAGE_PREFIX = "FAQ_MENU";

/** Botón "Menú" (regresa al menú principal): acompaña a "retomar" y a la respuesta de una intención. */
export const NAV_MENU_BUTTON = { id: NAV_MENU_BUTTON_ID, title: "Menú" } as const;

/** Cuerpo del menú principal. */
export const MAIN_MENU_BODY_TEXT = "Hola 👋 Soy el asistente de *TandaYa*.\n\n¿Qué necesitas el día de hoy?";

/** Botón "Tengo dudas 📌" del menú principal (abre el menú de preguntas frecuentes). */
export const MAIN_MENU_FAQ_BUTTON = { id: MENU_FAQ_BUTTON_ID, title: "Tengo dudas 📌" } as const;

/** Botón "Soy cliente" del menú principal: entra al flujo de cliente (E10). */
export const CLIENTE_SOY_BUTTON = { id: "CLIENTE_SOY", title: "👤 Soy cliente" } as const;

/** Pregunta que acompaña a los botones de siguiente paso, después de una respuesta informativa. */
export const NEXT_STEP_QUESTION_TEXT = "¿Qué quieres hacer ahora?";

/** Botones de siguiente paso después de la respuesta de una intención (E35): preguntas frecuentes o menú. */
export const INTENT_NEXT_STEP_BUTTONS = [{ id: MENU_FAQ_BUTTON_ID, title: "Preguntas 📌" }, NAV_MENU_BUTTON] as const;

/** Respuesta cuando el cliente escribe en vez de usar los botones (E25–E26), antes del menú principal. */
export const USE_MENU_BUTTONS_TEXT = "Para avanzar, usa los botones del menú.";

/** Respuesta a un texto sin intención reconocida (UNKNOWN) fuera de un flujo, antes del menú principal. */
export const UNKNOWN_INTENT_TEXT = "Ups, no te entendí del todo. Para ayudarte mejor, elige una opción aquí abajo 👇";

/** Palabra que, escrita por el cliente (ya en forma `exitCandidate`), retoma la conversación con el botón Menú (E16). */
export const RESUME_KEYWORD = "retomar";

/** Texto exacto (ya en forma `menuCandidate`: minúsculas y sin acentos) que pide el menú principal (E18). */
export const MENU_KEYWORD = "menu";

/** Atajo de una sola tecla (ya en forma `exitCandidate`) para regresar al menú principal (E17). */
export const RETURN_TO_MENU_SHORTCUT = "0";

/** Respuesta a "retomar" (E16), antes del botón Menú. */
export const RESUME_TEXT = "🙌 ¡Claro! Vamos a retomarlo.\n\nElige una opción:";

/** Texto que acompaña al botón Menú después de "retomar" (E16). */
export const RESUME_BUTTONS_BODY_TEXT = "Selecciona:";
