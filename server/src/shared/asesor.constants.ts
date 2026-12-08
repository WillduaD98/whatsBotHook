// Valores fijos de la cola de atención con el equipo (stage ASESOR) que comparten varios flujos: el stage con que se
// guarda la conversación mientras la atiende una persona y los pedazos de texto que, ya en espera, la sacan al menú
// principal. La solicitud que la mete a la cola vive en shared/attention.constants.ts (spec-14 A4a).

/** Stage de la conversación en la cola de atención (lo pone el flujo de atención con el primer mensaje del motivo). */
export const ASESOR_STAGE = "ASESOR";

/**
 * Pedazos que, contenidos en el texto del cliente (forma `exitCandidate`), lo sacan de la cola al menú principal
 * cuando ya está en espera: "menú" y "regresar"/"regreso"… (basta con que el texto los contenga).
 */
export const ASESOR_MENU_TEXT_FRAGMENTS = ["menu", "regres"] as const;
