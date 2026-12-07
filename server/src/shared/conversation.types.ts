// Types de la conversación del bot que comparten varios dominios (escalera de mensajes, flujos, panel). Solo types
// (§2). La lista oficial de etapas e intenciones nace con el flujo nuevo de prospectos (tareas 3–5).

/**
 * Etapa de la conversación (`Conversation.stage`: `"start"`, `"ASESOR"`, las de cliente, renovación…). Valor libre:
 * así lo guarda hoy el modelo `Conversation`, sin lista cerrada (spec-08, decisión WD C2).
 */
export type ConversationStage = string;

/**
 * Última intención detectada en la conversación (`Conversation.lastIntent`: `"SALUDO"`, `"ASESOR"`…). Valor libre:
 * así lo guarda hoy el modelo `Conversation`, sin lista cerrada (spec-08, decisión WD C2).
 */
export type ConversationIntent = string;

/**
 * Estado de verificación de la conversación (`Conversation.verificationStatus`: `"NONE"`; los valores viejos en BD se
 * dejan, spec-12). Valor libre: el panel lo escribe sin validar (spec-08, rareza r5 → deuda).
 */
export type ConversationVerificationStatus = string;
