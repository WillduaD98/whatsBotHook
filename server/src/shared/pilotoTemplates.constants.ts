// Plantillas de Meta del piloto "droga del pago" y los textos de sus botones: una sola fuente para el endpoint, los
// mappers y sus types (los types derivados viven en types/piloto.types.ts; los topes, en shared/limits.constants.ts).
// Cada nombre y cada texto de botón debe ser idéntico al dado de alta en WhatsApp Manager.

/**
 * Plantillas del piloto, con el nombre exacto de Meta: faltan_dos_dias_pago_racha = día −2 (beneficios de la racha) ·
 * streak_alert = día −1 (recordatorio) · due_date_action = día 0 (paga hoy) · prox_credito_gancho = gancho de renovación.
 */
export const PILOTO_TEMPLATES = ["faltan_dos_dias_pago_racha", "streak_alert", "due_date_action", "prox_credito_gancho"] as const;

/** Botón de faltan_dos_dias_pago_racha (texto exacto de Meta): el bot le explica qué es y qué desbloquea su racha. */
export const PILOTO_STREAK_BUTTON = "¿Para qué sirve mi racha?";

/**
 * Textos de los botones de respuesta rápida de due_date_action, tal como se dieron de alta en Meta. En plantillas, el
 * webhook recibe el TEXTO del botón como payload (type "button"), por eso se reconocen por texto.
 */
export const PILOTO_PAYMENT_BUTTONS = {
  YA_PAGUE: "Ya pagué",
  DATOS_PAGO: "Pásame los datos de pago",
  AYUDA: "Necesito ayuda"
} as const;

/** La plantilla del gancho de renovación (spec-55): lleva la imagen del nivel del cliente y su bitácora propia. */
export const RENEWAL_HOOK_TEMPLATE = "prox_credito_gancho" as const;

/** Botón de prox_credito_gancho que abre el flujo de renovación (texto con acentos, como en Meta). */
export const PILOTO_HOOK_BUTTON = "Calcular mi próximo crédito";

/**
 * Formatos que Meta acepta en el encabezado de imagen de una plantilla (JPG y PNG), con la extensión con que se guarda
 * la imagen de cada nivel (el encabezado de su gancho, spec-55). Única fuente de los formatos: de sus llaves salen el
 * type `HookImageMimeType`, la validación de lo que sube el panel y el orden en que se busca la imagen vigente (primero JPG, después PNG). El tope de tamaño es
 * `MAX_HOOK_IMAGE_SIZE_BYTES` (shared/limits.constants.ts).
 */
export const HOOK_IMAGE_FORMATS = { "image/jpeg": "jpg", "image/png": "png" } as const;

/**
 * Botón interactivo que el bot manda unos segundos después de los datos de pago (Meta: título ≤ 20 caracteres). Al
 * tocarlo hace lo mismo que "Ya pagué": pide la foto o PDF del comprobante, con el crédito ligado por waId.
 */
export const PILOTO_SEND_RECEIPT_BUTTON = { id: "PILOTO_MANDAR_COMPROBANTE", title: "🧾 Mandar comprobante" } as const;

/**
 * Códigos de `PilotoError` que salen cuando Meta rechazó la plantilla (mapper metaTemplateError): con ellos el barrido
 * de recordatorios (spec-50 E3) sabe que Meta contestó que no, y no que se cortó la llamada.
 */
export const PILOTO_META_REJECTION_CODES = [
  "META_VARIABLES_NO_COINCIDEN",
  "META_PLANTILLA_NO_EXISTE",
  "META_TEXTO_MUY_LARGO",
  "META_PLANTILLA_PAUSADA",
  "META_RECHAZO"
] as const;
