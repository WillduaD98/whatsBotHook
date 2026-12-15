// Piezas de Zod que comparten los schemas de lo que entra desde el panel (spec-08, "Zod para validar lo que entra").
// Solo constructores de schema: la regla de negocio y los mensajes 400 viven en los mappers.
import { isValidObjectId } from "mongoose";
import { z } from "zod";
import type { TextSchemaInput } from "../types/schema.types.js";

/** Largo máximo de un waId (52 + 10 dígitos, con holgura para otros países). */
export const MAX_WAID_LENGTH = 32;

/** `waId` de una ruta del panel (`/chats/:waId/...`): texto sin espacios a los lados, no vacío. */
export const routeWaIdSchema = z.string().trim().min(1).max(MAX_WAID_LENGTH);

/** Id de un documento de Mongo que manda el panel (en la ruta o en la consulta): uno mal formado no pasa. */
export const objectIdStringSchema = z.string().refine((value) => isValidObjectId(value));

/**
 * Dato de texto que también puede llegar como número (borde WD, spec-08): un número se convierte a texto; cualquier
 * otra cosa (objeto, lista, `null`) o un texto más largo que `maxLength` no pasa.
 */
export function textOrNumberSchema(input: TextSchemaInput) {
  return z.union([z.string().max(input.maxLength), z.number()]).transform((value) => String(value));
}

/** Como `textOrNumberSchema`, sin espacios a los lados. */
export function trimmedTextOrNumberSchema(input: TextSchemaInput) {
  return textOrNumberSchema(input).pipe(z.string().trim());
}
