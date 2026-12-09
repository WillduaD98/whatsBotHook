// Schema de Zod de la respuesta de Graph al subir un archivo a WhatsApp (frontera, §17): de todo lo que responde Meta
// solo se lee `id`, el mediaId con que se manda después en una plantilla.
import { z } from "zod";

/** Respuesta de `POST /<phoneNumberId>/media`: trae `id` como texto; los demás campos de Meta no se leen. */
export const whatsappMediaUploadResponseSchema = z.object({
  id: z.string()
});
