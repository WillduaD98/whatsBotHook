// Types del logger estructurado del server (spec-00 F6a, CLAUDE.md §22). Viven en shared/ porque los usan
// varios dominios (media, API, y después onboarding y el resto de la barrida de console.*).

/** Niveles de log, de menor a mayor severidad; fuente única de `LogLevel`. */
export const LOG_LEVELS = ["debug", "info", "warn", "error"] as const;

/** Severidad de una línea de log. `warn`/`error` van a stderr; `debug`/`info` a stdout. */
export type LogLevel = (typeof LOG_LEVELS)[number];

/**
 * Campos extra de una línea de log. Pueden traer cualquier valor: el logger los redacta
 * (claves sensibles, `Bearer`, teléfonos) y los vuelve serializables antes de escribir.
 */
export type LogFields = Record<string, unknown>;

/** Logger de un módulo: un método por nivel, cada llamada escribe una línea JSON. */
export type Logger = Record<LogLevel, (message: string, fields?: LogFields) => void>;

/**
 * Lo único que se loguea de un error: nombre, mensaje y, si existen, status HTTP y código.
 * Nunca `config`, headers, request ni URL (ahí viaja el token de Meta).
 */
export type SafeErrorFields = {
    name: string;
    message: string;
    status?: number;
    code?: string;
};
