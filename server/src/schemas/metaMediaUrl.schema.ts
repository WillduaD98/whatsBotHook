// Schema de Zod de la respuesta de Graph al pedir la URL de un media de WhatsApp (frontera, §17): de todo lo que
// responde Meta solo se lee `url`, la dirección temporal de descarga.
import { z } from "zod";

/** Respuesta de `GET /<mediaId>`: trae `url` como texto; los demás campos de Meta no se leen. */
export const metaMediaUrlResponseSchema = z.object({
  url: z.string()
});
