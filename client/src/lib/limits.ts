// Límites numéricos del panel en un solo lugar (CLAUDE.md §4): cada uno con su nombre y para qué sirve. Se creó con
// spec-10 (cobertura configurable); los que hoy viven en otros archivos se mueven aquí en su tarea propia (deuda de
// spec-09). Deben coincidir con server/src/shared/limits.constants.ts.

/**
 * En las tarjetas del embudo (spec-30), el aviso gris "Nosotros · sin respuesta del cliente" sale solo cuando nuestro
 * último mensaje tiene más de este tiempo: 24 h.
 */
export const FUNNEL_US_LAST_MESSAGE_NOTICE_AFTER_MS = 24 * 60 * 60 * 1000;

/**
 * Días sin actividad para que se borre a un prospecto que nunca fue cliente (spec-34), para el texto del aviso del
 * Embudo. Igual que `PROSPECT_PURGE_INACTIVE_MS` del servidor.
 */
export const PROSPECT_PURGE_INACTIVE_DAYS = 30;

/** Con cuántos días de anticipación avisa el Embudo (spec-34). Igual que `PROSPECT_PURGE_NOTICE_MS` del servidor. */
export const PROSPECT_PURGE_NOTICE_DAYS = 7;

/** Radio mínimo de una zona de cobertura, en metros. */
export const COVERAGE_MIN_RADIUS_METERS = 100;

/** Radio máximo de una zona de cobertura, en metros (una ciudad completa cabe en 30 km). */
export const COVERAGE_MAX_RADIUS_METERS = 30_000;

/** Largo máximo del nombre de un estado, una ciudad o una zona. */
export const MAX_COVERAGE_NAME_LENGTH = 60;

/** Estados activos a la vez (la lista de WhatsApp acepta 10 opciones y una es "Otro estado"). */
export const MAX_ACTIVE_COVERAGE_STATES = 9;

/** Ciudades activas por estado (la lista de WhatsApp acepta 10 opciones y una es "Otra ciudad"). */
export const MAX_ACTIVE_COVERAGE_CITIES_PER_STATE = 9;

/** Días hacia atrás que muestra la pantalla de Estadísticas al abrirse (de hace 30 días a hoy). */
export const STATS_DEFAULT_RANGE_DAYS = 30;

/**
 * Ventana de WhatsApp para escribirle a un prospecto sin plantilla: 24 horas desde su último mensaje. Igual que
 * `WHATSAPP_FREE_TEXT_WINDOW_MS` del servidor (que es quien decide; aquí solo se muestra cuánto queda).
 */
export const WHATSAPP_FREE_TEXT_WINDOW_MS = 24 * 60 * 60 * 1000;

/** Cada cuánto se actualiza "cuánto le queda" en la pantalla de solicitudes (un minuto). */
export const PROSPECT_COUNTDOWN_REFRESH_MS = 60 * 1000;

/**
 * Largo máximo del nombre de archivo de la media privada para pedirla a `/api/media` (más largo → se trata como no
 * privada). Espejo de `MAX_MEDIA_FILENAME_LENGTH` de `server/src/utils/mediaPath.ts`: si cambia allá, se cambia aquí.
 */
export const MAX_MEDIA_FILENAME_LENGTH = 200;

/** Letras o números mínimos de una palabra o frase de campaña (sin contar espacios ni signos). Igual que el servidor. */
export const CAMPAIGN_KEYWORD_MIN_LENGTH = 3;

/**
 * Largo máximo de una palabra o frase de campaña, tal como se escribe (espacios y signos incluidos): tope del campo del
 * alta. Igual que el servidor, que es quien decide.
 */
export const CAMPAIGN_KEYWORD_MAX_LENGTH = 120;

/**
 * Píxeles que hay que mover el puntero sobre una tarjeta del embudo para que empiece a arrastrarse (spec-14): menos
 * que eso es un clic (abrir la ficha o "Mover a…"), no un arrastre.
 */
export const FUNNEL_DRAG_ACTIVATION_DISTANCE_PX = 8;

/** Cuántas iniciales lleva el avatar de "Detalles del contacto" (spec-14 A5b): las de las dos primeras palabras. */
export const FUNNEL_AVATAR_INITIALS = 2;

/** Sin actividad durante este tiempo (15 min), la sesión del panel se cierra. */
export const IDLE_TIMEOUT_MS = 15 * 60 * 1000;

/**
 * Pase lo que pase, la sesión del panel se cierra a la 1 h de haber entrado: lo mismo que dura el token en el servidor
 * (`PANEL_SESSION_TTL_SECONDS`, spec-49, WD: "una hora lo uses o no lo uses").
 */
export const ABSOLUTE_SESSION_TIMEOUT_MS = 60 * 60 * 1000;

/** Cada cuánto se revisa si la sesión del panel venció. */
export const SESSION_CHECK_INTERVAL_MS = 10_000;

/** La última actividad se guarda como mucho una vez en este lapso (no en cada movimiento del mouse). */
export const ACTIVITY_WRITE_THROTTLE_MS = 5_000;

/**
 * Tope del "Monto autorizado" al pasar a Crédito colocado (spec-46), en pesos enteros. Espejo de `PLACED_AMOUNT_MAX`
 * de `server/src/shared/limits.constants.ts`: si cambia allá, se cambia aquí.
 */
export const PLACED_AMOUNT_MAX = 500000;

/** Mensajes sin responder que se listan en la ficha, los más nuevos (spec-14 A6c, "Después escribió"). */
export const MAX_PENDING_MESSAGES_SHOWN = 5;

/**
 * Largo máximo de la nota interna al bloquear o desbloquear un contacto (spec-35). Espejo de
 * `CONTACT_BLOCK_NOTE_MAX_LENGTH` de `server/src/shared/limits.constants.ts`: si cambia allá, se cambia aquí.
 */
export const CONTACT_BLOCK_NOTE_MAX_LENGTH = 500;

/**
 * Días hacia atrás del aviso de morosos detectados por el sistema (spec-35). Espejo de `AUTO_BLOCK_NOTICE_WINDOW_MS`
 * de `server/src/shared/limits.constants.ts` (7 días): si cambia allá, se cambia aquí.
 */
export const AUTO_BLOCK_NOTICE_DAYS = 7;

/**
 * Mensajes por página del chat (spec-49, como WhatsApp): abre con los últimos 50 y al subir trae los 50 anteriores.
 * Espejo de `CHAT_PAGE_SIZE` de `server/src/shared/limits.constants.ts`.
 */
export const CHAT_PAGE_SIZE = 50;

/**
 * Conversaciones que lista el detalle de Estadísticas (las más recientes, spec-49), para el aviso de recorte. Espejo de
 * `MAX_STATS_ITEMS` de `server/src/shared/limits.constants.ts`.
 */
export const MAX_STATS_ITEMS = 500;

/** A esta distancia del borde de arriba del chat (px) se piden los mensajes anteriores. */
export const CHAT_LOAD_OLDER_THRESHOLD_PX = 80;

/** A esta distancia del final (px) o menos se considera que el asesor está abajo: un mensaje nuevo baja la vista. */
export const CHAT_AT_BOTTOM_THRESHOLD_PX = 120;

/**
 * Número más alto de nivel que se puede dar de alta en el catálogo (spec-55 E1, WD: 24). Espejo de
 * `MAX_LOYALTY_LEVEL_NUMBER` de `server/src/shared/limits.constants.ts`: si cambia allá, se cambia aquí.
 */
export const MAX_LOYALTY_LEVEL_NUMBER = 24;

/** Largo máximo del nombre de un nivel. Espejo de `MAX_LOYALTY_LEVEL_NAME_LENGTH` del servidor. */
export const MAX_LOYALTY_LEVEL_NAME_LENGTH = 40;

/** Largo máximo de la recompensa de un nivel. Espejo de `MAX_LOYALTY_LEVEL_REWARD_LENGTH` del servidor. */
export const MAX_LOYALTY_LEVEL_REWARD_LENGTH = 200;

/**
 * Espera (ms) después del último cambio en "Capturar crédito nuevo" antes de pedir la cuota y el primer pago al
 * servidor (spec-55 E3b-3): una cotización al terminar de escribir, nunca una por tecla. Cuida el contador
 * `RENEWAL_QUOTE` del servidor.
 */
export const RENEWAL_QUOTE_DEBOUNCE_MS = 500;
