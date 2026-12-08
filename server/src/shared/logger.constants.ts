// Valores del logger estructurado del server (spec-00 F6a, CLAUDE.md §22). Su type (`LogLevel`) vive en
// types/logger.types.ts.

/** Niveles de log, de menor a mayor severidad; fuente única de `LogLevel`. */
export const LOG_LEVELS = ["debug", "info", "warn", "error"] as const;
