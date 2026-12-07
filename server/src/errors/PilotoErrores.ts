// Errores del piloto de renovación (plantillas, imagen del gancho y citas en el panel), con su texto y código HTTP.
import type { DomainErrorStatus } from "../shared/domainError.types.js";
import type { PilotoErrorCode, PilotoErrorInput } from "../types/piloto.types.js";
import { DomainError, INVALID_DATA_CODE, INVALID_DATA_MESSAGE, INVALID_DATA_STATUS } from "./DomainError.js";

/** Texto que ve el operador en el panel por cada error del piloto (dice qué corregir y dónde). */
const PILOT_ERROR_MESSAGES: Readonly<Record<PilotoErrorCode, string>> = {
  [INVALID_DATA_CODE]: INVALID_DATA_MESSAGE,
  PLANTILLA_INVALIDA:
    "La plantilla no es del piloto (usa faltan_dos_dias_pago_racha, streak_alert, due_date_action o prox_credito_gancho)",
  CLIENTE_NO_EN_PILOTO: "Este número no está en el piloto: cárgalo en el CSV de Créditos con waId, limite y plazos",
  CREDITO_NO_ENCONTRADO: "El numeroCredito de este cliente del piloto no existe en Créditos: cárgalo con nombre, CLABE y referencia",
  MONTO_INVALIDO: "Escribe el monto del pago (ej. 750)",
  FALTA_FECHA: "Escribe la fecha de vencimiento (ej. vie 30 oct)",
  FALTA_BENEFICIO: "Escribe el beneficio que puede desbloquear (ej. un límite más alto en tu próximo crédito)",
  BENEFICIO_INVALIDO: "El beneficio va en una sola línea, sin espacios de más y de máximo 60 caracteres",
  RENOVACION_NO_AUTORIZADA: "Este cliente tiene límite 0 (renovación no autorizada): no se le puede mandar el gancho de renovación",
  FALTA_IMAGEN_GANCHO: "Falta la imagen del gancho: súbela en el panel 🔥 Piloto antes de mandar prox_credito_gancho",
  IMAGEN_GANCHO_INVALIDA: "Selecciona una imagen JPG o PNG (máx. 5 MB) para el gancho",
  STATUS_CITA_INVALIDO: "Estado de cita inválido (usa pendiente_confirmacion o pendiente_fecha)",
  META_VARIABLES_NO_COINCIDEN:
    "Meta rechazó la plantilla: sus variables (encabezado o cuerpo) no coinciden con las que mandamos",
  META_PLANTILLA_NO_EXISTE: "Meta no encuentra la plantilla: revisa que el nombre sea exacto, que esté aprobada y el idioma (es_MX)",
  META_TEXTO_MUY_LARGO:
    "Meta rechazó la plantilla: con los datos del cliente el texto se pasa del límite (el encabezado admite 60 caracteres)",
  META_PLANTILLA_PAUSADA: "Meta pausó o deshabilitó esta plantilla: revisa su estado en el administrador de plantillas",
  META_RECHAZO: "Meta rechazó el envío"
};

/**
 * Código HTTP de cada error: dato que captura el operador → 400, cliente o crédito que no existe → 404, algo que hay
 * que arreglar antes de mandar (límite 0, falta la imagen, rechazo de Meta) → 409.
 */
const PILOT_ERROR_STATUS: Readonly<Record<PilotoErrorCode, DomainErrorStatus>> = {
  [INVALID_DATA_CODE]: INVALID_DATA_STATUS,
  PLANTILLA_INVALIDA: 400,
  CLIENTE_NO_EN_PILOTO: 404,
  CREDITO_NO_ENCONTRADO: 404,
  MONTO_INVALIDO: 400,
  FALTA_FECHA: 400,
  FALTA_BENEFICIO: 400,
  BENEFICIO_INVALIDO: 400,
  RENOVACION_NO_AUTORIZADA: 409,
  FALTA_IMAGEN_GANCHO: 409,
  IMAGEN_GANCHO_INVALIDA: 400,
  STATUS_CITA_INVALIDO: 400,
  META_VARIABLES_NO_COINCIDEN: 409,
  META_PLANTILLA_NO_EXISTE: 409,
  META_TEXTO_MUY_LARGO: 409,
  META_PLANTILLA_PAUSADA: 409,
  META_RECHAZO: 409
};

/**
 * Error del piloto con mensaje seguro. Si Meta rechazó la plantilla, el mensaje lleva además lo que respondió Meta
 * (código y descripción) para que el operador sepa qué corregir.
 */
export class PilotoError extends DomainError {
  /** Qué desenlace de error fue; también viaja como `code`. */
  readonly pilotoCode: PilotoErrorCode;

  constructor(input: PilotoErrorInput) {
    const { pilotoCode, metaDetail } = input;
    const message = PILOT_ERROR_MESSAGES[pilotoCode];
    super({
      message: metaDetail ? `${message} — Meta: ${metaDetail}` : message,
      status: PILOT_ERROR_STATUS[pilotoCode],
      code: pilotoCode
    });
    this.pilotoCode = pilotoCode;
  }
}
