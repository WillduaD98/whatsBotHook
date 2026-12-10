// Errores del tablero del embudo de crédito (spec-14 tarea A): culpa de quien llama, con su texto y su código HTTP. El
// errorHandler central los convierte en la respuesta. Sin datos de la persona en el mensaje.
import type { DomainErrorStatus } from "../types/domainError.types.js";
import type { FunnelErrorCode, FunnelErrorInput } from "../types/funnel.types.js";
import { DomainError, INVALID_DATA_CODE, INVALID_DATA_MESSAGE, INVALID_DATA_STATUS } from "./DomainError.js";

/**
 * Texto de cada error. Datos inválidos es el genérico de DomainError; los demás los aprobó WD (spec-14, 2026-12-07:
 * "okay, estoy de acuerdo, apruebo"; el de la conversación, en A5: "Textos: aprueba todos, incluido 'No encontramos
 * esa conversación. Recarga el tablero.'"; el de la cita, en spec-31).
 */
const FUNNEL_ERROR_MESSAGES: Readonly<Record<FunnelErrorCode, string>> = {
  [INVALID_DATA_CODE]: INVALID_DATA_MESSAGE,
  PERSONA_NO_ENCONTRADA: "No encontramos a esa persona en el embudo.",
  CONVERSACION_NO_ENCONTRADA: "No encontramos esa conversación. Recarga el tablero.",
  MOVIMIENTO_NO_PERMITIDO: "Ese cambio de etapa no está permitido.",
  ETAPA_YA_CAMBIO: "Alguien más ya cambió la etapa de esta persona. Recarga el tablero.",
  ATENCION_YA_CERRADA: "Esta conversación ya no está en atención personalizada. Recarga el tablero.",
  CITA_SOLO_CONFIRMANDO: "Para agendar la cita usa 'Confirmar cita' y elige el día.",
  CONTACTO_BLOQUEADO: "Este contacto está bloqueado. Desbloquéalo antes de moverlo.",
  CONTACTO_YA_BLOQUEADO: "Este contacto ya está bloqueado. Recarga la ficha.",
  CONTACTO_NO_BLOQUEADO: "Este contacto ya no está bloqueado. Recarga la ficha."
};

/**
 * Código HTTP de cada error: forma o movimiento no permitido → 400, persona o conversación inexistente → 404, la etapa
 * ya no es la que vio el panel, la conversación ya no está en atención personalizada, la cita se agenda solo
 * confirmándola (spec-31), o el contacto está bloqueado (o ya no lo está) al moverlo, bloquearlo o desbloquearlo
 * (spec-35) → 409.
 */
const FUNNEL_ERROR_STATUS: Readonly<Record<FunnelErrorCode, DomainErrorStatus>> = {
  [INVALID_DATA_CODE]: INVALID_DATA_STATUS,
  PERSONA_NO_ENCONTRADA: 404,
  CONVERSACION_NO_ENCONTRADA: 404,
  MOVIMIENTO_NO_PERMITIDO: 400,
  ETAPA_YA_CAMBIO: 409,
  ATENCION_YA_CERRADA: 409,
  CITA_SOLO_CONFIRMANDO: 409,
  CONTACTO_BLOQUEADO: 409,
  CONTACTO_YA_BLOQUEADO: 409,
  CONTACTO_NO_BLOQUEADO: 409
};

/** Error del tablero del embudo: mensaje seguro y su código de dominio. */
export class FunnelError extends DomainError {
  /** Qué desenlace de error fue; también viaja como `code`. */
  readonly funnelCode: FunnelErrorCode;

  constructor(input: FunnelErrorInput) {
    const { funnelCode } = input;
    super({ message: FUNNEL_ERROR_MESSAGES[funnelCode], status: FUNNEL_ERROR_STATUS[funnelCode], code: funnelCode });
    this.funnelCode = funnelCode;
  }
}
