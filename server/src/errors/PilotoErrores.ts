// Errores del piloto de renovación (plantillas, citas y su estado, catálogo de niveles en el panel y la imagen de nivel
// del gancho, spec-55), con su texto y código HTTP.
import { CLIENT_NUMBER_REASONS, CREDIT_NUMBER_LABEL } from "../shared/credit.constants.js";
import type { DomainErrorStatus } from "../types/domainError.types.js";
import type { PilotoErrorCode, PilotoErrorInput } from "../types/piloto.types.js";
import { DomainError, INVALID_DATA_CODE, INVALID_DATA_MESSAGE, INVALID_DATA_STATUS } from "./DomainError.js";

/** Hueco del texto que se llena con el número de nivel (`levelNumber`, spec-55 E1). */
const LEVEL_NUMBER_SLOT = "{N}";

/**
 * Texto que ve el operador en el panel por cada error del piloto (dice qué corregir y dónde). Los del catálogo de
 * niveles, los de la imagen de nivel del gancho y los de cambiar el estado de una cita son los aprobados por WD
 * (spec-55 E1, E2 y E3a), igual que los de cambiar la fecha de una cita (spec-55 E3c) y los de capturar el crédito
 * nuevo al renovar (spec-55 E3b; aprobados por WD 2026-12-15).
 */
const PILOT_ERROR_MESSAGES: Readonly<Record<PilotoErrorCode, string>> = {
  [INVALID_DATA_CODE]: INVALID_DATA_MESSAGE,
  PLANTILLA_INVALIDA:
    "La plantilla no es del piloto (usa faltan_dos_dias_pago_racha, streak_alert, due_date_action o prox_credito_gancho)",
  CLIENTE_NO_EN_PILOTO: "Este número no está en el piloto: cárgalo en el CSV de Créditos con waId, limite y plazos",
  CREDITO_NO_ENCONTRADO: `El ${CREDIT_NUMBER_LABEL} de este cliente del piloto no existe en Créditos: cárgalo con nombre, CLABE y número de concepto`,
  MONTO_INVALIDO: "Escribe el monto del pago (ej. 750)",
  FALTA_FECHA: "Escribe la fecha de vencimiento (ej. vie 30 oct)",
  FALTA_BENEFICIO: "Escribe el beneficio que puede desbloquear (ej. un límite más alto en tu próximo crédito)",
  BENEFICIO_INVALIDO: "El beneficio va en una sola línea, sin espacios de más y de máximo 60 caracteres",
  RENOVACION_NO_AUTORIZADA: "Este cliente tiene límite 0 (renovación no autorizada): no se le puede mandar el gancho de renovación",
  FALTA_IMAGEN_NIVEL: `Falta la imagen del nivel ${LEVEL_NUMBER_SLOT}: súbela en 🔥 Piloto → Niveles del cliente antes de mandar el gancho.`,
  SUBIDA_IMAGEN_FALLO: "No se pudo subir la imagen a WhatsApp",
  STATUS_CITA_INVALIDO: "Estado de cita inválido.",
  CITA_NO_ENCONTRADA: "La cita ya no existe.",
  CREDITO_SIN_LIQUIDAR: "Este cliente todavía no termina de pagar su crédito actual; márcalo como Renovado cuando quede liquidado.",
  SIN_PERFIL_PILOTO: "Este cliente no tiene perfil del piloto; súbelo en el CSV antes de marcarlo como Renovado.",
  DIA_PASADO: "Elige un día de hoy en adelante.",
  MISMO_DIA: "Ya tiene la cita ese día.",
  CITA_YA_CAMBIO: "La cita cambió mientras la editabas. Recarga la lista.",
  CITA_CERRADA: "Esta cita ya está cerrada (Renovado o No renovó); no se le puede cambiar la fecha.",
  NUMERO_CREDITO_INVALIDO: CLIENT_NUMBER_REASONS.creditNumberInvalid,
  NUMERO_CREDITO_EXISTE: `Ese ${CREDIT_NUMBER_LABEL} ya existe`,
  DESEMBOLSO_FIN_DE_SEMANA: "La fecha de desembolso tiene que ser de lunes a viernes",
  PLAZO_NO_PERMITIDO: "Ese plazo no está entre los plazos del cliente. Cámbialos primero en Créditos.",
  MONTO_FUERA_DE_LIMITE: "El monto pasa del límite del cliente. Cámbialo primero en Créditos.",
  NIVEL_DUPLICADO: `Ya existe el nivel ${LEVEL_NUMBER_SLOT}.`,
  NIVEL_EN_USO: "Ese nivel lo tienen clientes: no se puede borrar, solo editar.",
  NIVEL_NO_ENCONTRADO: "Ese nivel ya no existe.",
  META_VARIABLES_NO_COINCIDEN:
    "Meta rechazó la plantilla: sus variables (encabezado o cuerpo) no coinciden con las que mandamos",
  META_PLANTILLA_NO_EXISTE: "Meta no encuentra la plantilla: revisa que el nombre sea exacto, que esté aprobada y el idioma (es_MX)",
  META_TEXTO_MUY_LARGO:
    "Meta rechazó la plantilla: con los datos del cliente el texto se pasa del límite (el encabezado admite 60 caracteres)",
  META_PLANTILLA_PAUSADA: "Meta pausó o deshabilitó esta plantilla: revisa su estado en el administrador de plantillas",
  META_RECHAZO: "Meta rechazó el envío"
};

/**
 * Código HTTP de cada error: dato que captura el operador (también un día pasado o el mismo día, un NumeroCredito
 * inválido o un desembolso en fin de semana) → 400, cliente, crédito, nivel o cita que no existe → 404, algo que hay
 * que arreglar antes (límite 0, falta la imagen del nivel, rechazo de Meta, nivel repetido o que tienen clientes,
 * crédito sin liquidar o sin perfil del piloto al marcar "Renovado", NumeroCredito nuevo que ya existe, cita cerrada
 * o que cambió mientras se editaba) → 409; WhatsApp no recibió la imagen → 502.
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
  FALTA_IMAGEN_NIVEL: 409,
  SUBIDA_IMAGEN_FALLO: 502,
  STATUS_CITA_INVALIDO: 400,
  CITA_NO_ENCONTRADA: 404,
  CREDITO_SIN_LIQUIDAR: 409,
  SIN_PERFIL_PILOTO: 409,
  DIA_PASADO: 400,
  MISMO_DIA: 400,
  CITA_YA_CAMBIO: 409,
  CITA_CERRADA: 409,
  NUMERO_CREDITO_INVALIDO: 400,
  NUMERO_CREDITO_EXISTE: 409,
  DESEMBOLSO_FIN_DE_SEMANA: 400,
  PLAZO_NO_PERMITIDO: 400,
  MONTO_FUERA_DE_LIMITE: 400,
  NIVEL_DUPLICADO: 409,
  NIVEL_EN_USO: 409,
  NIVEL_NO_ENCONTRADO: 404,
  META_VARIABLES_NO_COINCIDEN: 409,
  META_PLANTILLA_NO_EXISTE: 409,
  META_TEXTO_MUY_LARGO: 409,
  META_PLANTILLA_PAUSADA: 409,
  META_RECHAZO: 409
};

/**
 * Error del piloto con mensaje seguro. Si Meta rechazó la plantilla, el mensaje lleva además lo que respondió Meta
 * (código y descripción) para que el operador sepa qué corregir; si es de un nivel, su número llena el `{N}`.
 */
export class PilotoError extends DomainError {
  /** Qué desenlace de error fue; también viaja como `code`. */
  readonly pilotoCode: PilotoErrorCode;

  /** El nivel del que habla el error, si es de un nivel (el barrido lo guarda en la fila del gancho, spec-55 E2). */
  readonly levelNumber: number | undefined;

  constructor(input: PilotoErrorInput) {
    const { pilotoCode, metaDetail, levelNumber } = input;
    const template = PILOT_ERROR_MESSAGES[pilotoCode];
    const message = levelNumber === undefined ? template : template.replace(LEVEL_NUMBER_SLOT, String(levelNumber));
    super({
      message: metaDetail ? `${message} — Meta: ${metaDetail}` : message,
      status: PILOT_ERROR_STATUS[pilotoCode],
      code: pilotoCode
    });
    this.pilotoCode = pilotoCode;
    this.levelNumber = levelNumber;
  }
}
