// Types de las piezas comunes de los schemas de Zod (server/src/schemas/) y de cómo se registra un dato que no cumple
// su schema: los usan varios dominios, por eso viven en shared/ (§2). Solo types.
import type { z } from "zod";

/** Entrada de los constructores de schema de texto: el largo máximo que se acepta (tope, §17). */
export type TextSchemaInput = {
  maxLength: number;
};

/**
 * Lo único que se loguea de un problema de schema (spec-08, WD): el código de Zod (`invalid_type`, `too_big`…) y la
 * ruta del campo (`messages.0.id`). Nunca el `message` ni el valor recibido (§18, §22).
 */
export type SchemaIssueField = {
  code: string;
  path: string;
};

/** Entrada de `toSchemaIssueFields`: el error de un `safeParse` que no pasó. */
export type SchemaIssuesInput = {
  error: z.ZodError;
};
