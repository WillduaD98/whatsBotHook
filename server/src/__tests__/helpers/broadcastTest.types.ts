// Types de las respuestas HTTP en los tests (nacieron con los tests de broadcast, spec-00-F1 T8a/T8c; broadcast se
// borró en spec-08 y quedan los dos que usan los demás tests HTTP). Una sola fuente (CLAUDE.md §2). Solo types.

/** Respuesta HTTP leída como texto: status + cuerpo crudo. */
export type HttpText = { status: number; text: string };

/** Cuerpo de respuesta JSON de un endpoint (objeto plano). */
export type JsonBody = Record<string, unknown>;
