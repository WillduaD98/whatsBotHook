// Schema de Zod del body del texto libre que el equipo manda desde el panel (spec-08).
import { z } from "zod";
import { MAX_WAID_LENGTH, textOrNumberSchema } from "./common.schema.js";

/** Largo máximo de un texto de WhatsApp (límite de Meta para el cuerpo de un mensaje). */
const MAX_WHATSAPP_TEXT_LENGTH = 4096;

/** Body del texto libre: `waId` y `text` obligatorios, no vacíos; un número se convierte a texto (borde WD). */
export const panelTextBodySchema = z.object({
  waId: textOrNumberSchema({ maxLength: MAX_WAID_LENGTH }).pipe(z.string().min(1)),
  text: textOrNumberSchema({ maxLength: MAX_WHATSAPP_TEXT_LENGTH }).pipe(z.string().min(1))
});
