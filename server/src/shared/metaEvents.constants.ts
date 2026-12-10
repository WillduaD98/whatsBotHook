// Valores fijos de los eventos del Embudo a Meta (spec-17): los estados de la bandeja de salida (y cuáles nunca
// contaron en Meta, spec-29), el evento de C1 y los valores del canal de WhatsApp que pide la API de conversiones.
/**
 * Estados de un evento en la bandeja de salida: por mandar, mandado, falló sin reintento, vencido (más de 7 días) o
 * cancelado porque se bloqueó el contacto (spec-35).
 */
export const META_EVENT_STATUSES = ["PENDING", "SENT", "FAILED", "EXPIRED", "CANCELLED"] as const;

/** Estado de un evento por mandar: con el que se encola y el único que el worker reclama. */
export const META_EVENT_PENDING_STATUS = "PENDING" satisfies (typeof META_EVENT_STATUSES)[number];

/**
 * Estado de un evento que no se mandó porque el contacto está bloqueado (spec-35). No está entre los que nunca
 * contaron: un cancelado no se reactiva.
 */
export const META_EVENT_CANCELLED_STATUS = "CANCELLED" satisfies (typeof META_EVENT_STATUSES)[number];

/**
 * Estados de un evento que nunca llegó a contar en Meta (spec-29): rechazado o vencido. Solo estos se reactivan cuando
 * la persona vuelve a entrar a la etapa; `SENT` (Meta sí lo contó) y `PENDING` no se tocan.
 */
export const META_EVENT_NEVER_COUNTED_STATUSES = ["FAILED", "EXPIRED"] as const satisfies readonly (typeof META_EVENT_STATUSES)[number][];

/** Evento de "solicitud completa" (spec-17 C1). */
export const META_LEAD_SUBMITTED_EVENT = "LeadSubmitted";

/** `action_source` de los eventos que vienen de una conversación de mensajería. */
export const META_ACTION_SOURCE = "business_messaging";

/** `messaging_channel` del canal de WhatsApp. */
export const META_MESSAGING_CHANNEL = "whatsapp";

/** Origen de la Graph API de Meta, el único host al que salen los eventos (§24, salida permitida). */
export const META_GRAPH_BASE_URL = "https://graph.facebook.com";

/** Código guardado cuando la petición no llegó a responder (red caída o timeout). */
export const META_NETWORK_ERROR_CODE = "NETWORK";

/** Código guardado cuando Meta contesta 2xx con una forma que no se reconoce (o sin recibir el evento). */
export const META_INVALID_RESPONSE_CODE = "INVALID_RESPONSE";

/** Prefijo del código guardado cuando Meta responde error sin `error.code`: `HTTP_<estado>`. */
export const META_HTTP_ERROR_PREFIX = "HTTP_";

/** Explicación de los permisos que le faltan al token (código 10 y los de 200 a 299). */
export const META_PERMISSION_ERROR_MEANING = "Al token le falta un permiso";

/** Explicación de "demasiadas peticiones" (códigos 4, 17, 32 y 613). */
const META_RATE_LIMIT_MEANING = "Demasiadas peticiones a Meta; se reintenta solo";

/**
 * Explicación en español de cada código de error de Meta o nuestro (spec-17 C1b, tabla aprobada). La usan los logs y
 * la ficha del panel (por el DTO). Los rangos y los `HTTP_<n>` los resuelve `metaErrorMeaning`.
 */
export const META_ERROR_MEANINGS: Readonly<Record<string, string>> = {
  "190": "El token no es válido o expiró",
  "100": "Meta rechazó un dato del evento (parámetro inválido)",
  "10": META_PERMISSION_ERROR_MEANING,
  "4": META_RATE_LIMIT_MEANING,
  "17": META_RATE_LIMIT_MEANING,
  "32": META_RATE_LIMIT_MEANING,
  "613": META_RATE_LIMIT_MEANING,
  [META_NETWORK_ERROR_CODE]: "Meta no respondió (red o tiempo de espera)",
  [META_INVALID_RESPONSE_CODE]: "Meta respondió algo inesperado o no recibió el evento"
};

/** Códigos de Meta de permisos que le faltan al token: del 200 al 299 (ambos incluidos). */
export const META_PERMISSION_CODE_RANGE = { min: 200, max: 299 } as const;

/** Explicación de un `HTTP_5xx` sin código de Meta (sin número: el código va aparte). */
export const META_SERVER_FAILURE_MEANING = "Meta tuvo una falla de su lado; se reintenta solo";

/** Explicación de un `HTTP_4xx` sin código de Meta (sin número: el código va aparte). */
export const META_REQUEST_REJECTED_MEANING = "Meta rechazó la petición";

/** Explicación de un código numérico de Meta que no está en la tabla (sin número: el código va aparte). */
export const META_UNKNOWN_ERROR_MEANING = "Error de Meta sin explicación conocida";
