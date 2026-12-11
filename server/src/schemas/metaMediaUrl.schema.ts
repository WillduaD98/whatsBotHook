// Schema de Zod de la respuesta de Graph al pedir la URL de un media de WhatsApp (frontera, §17): de todo lo que
// responde Meta se leen `url`, la dirección temporal de descarga, y `file_size`, el peso que anuncia (spec-48).
import { z } from "zod";

/**
 * Respuesta de `GET /<mediaId>`: `url` como texto (obligatorio) y `file_size` en bytes. Si el peso falta o no es un
 * entero válido queda `null` y la descarga se corta por flujo (spec-48); no tumba la URL. Lo demás no se lee.
 */
export const metaMediaUrlResponseSchema = z.object({
  url: z.string(),
  file_size: z.number().int().nonnegative().nullable().catch(null)
});
