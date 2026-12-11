// Errores del panel "Solicitudes por confirmar" (spec-12) y de "Reagendar" (spec-45): culpa de quien llama, con el
// texto aprobado y su código HTTP, y el de C2 que no salió (502) cuando la confirmación ya se deshizo. El errorHandler
// central los convierte en la respuesta.
import type { DomainErrorStatus } from "../types/domainError.types.js";
import type { ProspectPanelErrorCode, ProspectPanelErrorInput } from "../types/prospectPanel.types.js";
import { DomainError, INVALID_DATA_CODE, INVALID_DATA_MESSAGE, INVALID_DATA_STATUS } from "./DomainError.js";

/**
 * Texto de cada error. Los de día pasado, 24 horas, ya atendida y "no encontrada" son literales de spec-12, y los de
 * "Reagendar" (mismo día, la cita ya cambió) de spec-45, aprobados por WD; datos inválidos es el genérico.
 */
const PROSPECT_PANEL_ERROR_MESSAGES: Readonly<Record<ProspectPanelErrorCode, string>> = {
  [INVALID_DATA_CODE]: INVALID_DATA_MESSAGE,
  DIA_PASADO: "Elige un día de hoy en adelante.",
  SOLICITUD_NO_ENCONTRADA: "No encontramos esa solicitud.",
  YA_ATENDIDA: "Esta solicitud ya fue atendida.",
  VENTANA_CERRADA: "Pasaron 24 horas desde su último mensaje; WhatsApp no deja escribirle.",
  MISMO_DIA: "Ya tiene la visita ese día.",
  CITA_YA_CAMBIO: "La cita cambió mientras la editabas. Recarga la ficha."
};

/**
 * Código HTTP de cada error: forma, día pasado o el mismo día → 400, inexistente → 404, ya atendida, fuera de las
 * 24 h o la cita ya cambió → 409.
 */
const PROSPECT_PANEL_ERROR_STATUS: Readonly<Record<ProspectPanelErrorCode, DomainErrorStatus>> = {
  [INVALID_DATA_CODE]: INVALID_DATA_STATUS,
  DIA_PASADO: 400,
  SOLICITUD_NO_ENCONTRADA: 404,
  YA_ATENDIDA: 409,
  VENTANA_CERRADA: 409,
  MISMO_DIA: 400,
  CITA_YA_CAMBIO: 409
};

/** Error del panel de solicitudes: mensaje seguro (sin datos del prospecto) y su código de dominio. */
export class ProspectPanelError extends DomainError {
  /** Qué desenlace de error fue; también viaja como `code`. */
  readonly prospectPanelCode: ProspectPanelErrorCode;

  constructor(input: ProspectPanelErrorInput) {
    const { prospectPanelCode } = input;
    super({
      message: PROSPECT_PANEL_ERROR_MESSAGES[prospectPanelCode],
      status: PROSPECT_PANEL_ERROR_STATUS[prospectPanelCode],
      code: prospectPanelCode
    });
    this.prospectPanelCode = prospectPanelCode;
  }
}

/** Código con que el panel reconoce que C2 no salió y la solicitud sigue pendiente. */
export const PROSPECT_NOTIFY_FAILED_CODE = "PROSPECT_NOTIFY_FAILED";

/** Texto aprobado por WD cuando C2 no salió y la confirmación ya se deshizo. */
const PROSPECT_NOTIFY_FAILED_MESSAGE =
  "No pudimos avisarle al cliente por WhatsApp. La solicitud sigue pendiente; intenta confirmar de nuevo.";

/**
 * C2 no salió y la confirmación ya se deshizo (la solicitud volvió a POR_CONFIRMAR): 502 con el texto para reintentar.
 * Solo se lanza si la reversa funcionó; el error de Meta se loguea antes (sin PII), aquí no viaja. No recibe nada:
 * texto, status y código son siempre los mismos (WD 2026-12-05, "Opcion A").
 */
export class ProspectNotifyFailedError extends DomainError {
  constructor() {
    super({ message: PROSPECT_NOTIFY_FAILED_MESSAGE, status: 502, code: PROSPECT_NOTIFY_FAILED_CODE });
  }
}
