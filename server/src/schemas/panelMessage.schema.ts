// Schemas de Zod de lo que manda el panel en el chat: el body del texto libre (spec-08) y la consulta de una página del
// historial (spec-49).
import { isValidObjectId } from "mongoose";
import { z } from "zod";
import { CHAT_PAGE_SIZE, MAX_CHAT_PAGE_SIZE } from "../shared/limits.constants.js";
import { MAX_WAID_LENGTH, textOrNumberSchema } from "./common.schema.js";

/**
 * Consulta de una página del chat (`?before=<id>&limit=`): `before` es el id del mensaje más viejo que ya tiene el
 * panel (sin él, la página más reciente) y `limit` de 1 a `MAX_CHAT_PAGE_SIZE` (sin él, `CHAT_PAGE_SIZE`). Otra llave,
 * un id mal formado o un número fuera de rango → 400.
 */
export const chatPageQuerySchema = z.strictObject({
  before: z
    .string()
    .refine((value) => isValidObjectId(value))
    .optional(),
  limit: z.coerce.number().int().min(1).max(MAX_CHAT_PAGE_SIZE).default(CHAT_PAGE_SIZE)
});

/** Largo máximo de un texto de WhatsApp (límite de Meta para el cuerpo de un mensaje). */
const MAX_WHATSAPP_TEXT_LENGTH = 4096;

/** Body del texto libre: `waId` y `text` obligatorios, no vacíos; un número se convierte a texto (borde WD). */
export const panelTextBodySchema = z.object({
  waId: textOrNumberSchema({ maxLength: MAX_WAID_LENGTH }).pipe(z.string().min(1)),
  text: textOrNumberSchema({ maxLength: MAX_WHATSAPP_TEXT_LENGTH }).pipe(z.string().min(1))
});
