// Listas de la cobertura configurable (spec-10): los tipos de círculo, en su orden de prioridad. Solo constantes; su
// type derivado vive en types/coverage.types.ts (§2, §4).

/**
 * Tipos de círculo de cobertura, de mayor a menor prioridad: si una ubicación cae en varios círculos, gana el primero
 * de esta lista (los huecos SIN_COBERTURA siempre ganan; spec-10, decisión 5).
 */
export const COVERAGE_KINDS_BY_PRIORITY = ["SIN_COBERTURA", "REVISAR_ASESOR", "CON_COBERTURA"] as const;

/** Qué se hizo en un cambio de la cobertura (registro de cambios, spec-10). */
export const COVERAGE_CHANGE_ACTIONS = ["CREATE", "UPDATE", "ACTIVATE", "DEACTIVATE"] as const;

/** Sobre qué se hizo un cambio de la cobertura: un estado, una ciudad o una zona (círculo). */
export const COVERAGE_ENTITIES = ["STATE", "CITY", "CIRCLE"] as const;

/** Llave del contador de estados activos (tope de 9, decisión 1 de WD). */
export const ACTIVE_STATES_COUNTER_KEY = "activeStates";

/** Prefijo de la llave del contador de ciudades activas de un estado (`activeCities:<stateId>`). */
export const ACTIVE_CITIES_COUNTER_PREFIX = "activeCities:";
