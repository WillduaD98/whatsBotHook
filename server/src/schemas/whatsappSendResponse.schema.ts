// Schema de Zod de la respuesta de Graph al mandar un mensaje (frontera, §17): de todo lo que responde Meta solo se
// lee el id del mensaje enviado.
import { z } from "zod";

/** Largo máximo del id de un mensaje de WhatsApp (`wamid.…`). */
const MAX_WHATSAPP_MESSAGE_ID_LENGTH = 256;

/** Respuesta de un envío: al menos un mensaje con su id (`messages[0].id`). */
export const whatsappSendResponseSchema = z.object({
  messages: z
    .array(z.object({ id: z.string().min(1).max(MAX_WHATSAPP_MESSAGE_ID_LENGTH) }))
    .min(1)
    .max(10)
});
