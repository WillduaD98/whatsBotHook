// Límites numéricos del panel en un solo lugar (CLAUDE.md §4): cada uno con su nombre y para qué sirve. Se creó con
// spec-10 (cobertura configurable); los que hoy viven en otros archivos se mueven aquí en su tarea propia (deuda de
// spec-09). Deben coincidir con server/src/shared/limits.constants.ts.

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
 * `PROSPECT_CONFIRM_WINDOW_MS` del servidor (que es quien decide; aquí solo se muestra cuánto queda).
 */
export const PROSPECT_CONFIRM_WINDOW_MS = 24 * 60 * 60 * 1000;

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
