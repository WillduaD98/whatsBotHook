// Valores fijos de la atención con asesor que comparten varios flujos: el stage y la intención con que se guarda la
// conversación mientras la atiende una persona, y los pedazos de texto que la sacan al menú principal.

/** Stage de la conversación mientras la atiende un asesor humano (lo pone `enterAsesor`). */
export const ASESOR_STAGE = "ASESOR";

/** Intención con que se guarda la conversación al pasar a un asesor, y la de la respuesta de bienvenida. */
export const ASESOR_INTENT = "ASESOR";

/**
 * Pedazos que, contenidos en el texto del cliente (forma `exitCandidate`), lo sacan del modo asesor al menú principal:
 * "menú" y "regresar"/"regreso"… (basta con que el texto los contenga).
 */
export const ASESOR_MENU_TEXT_FRAGMENTS = ["menu", "regres"] as const;
