// Schema de Zod de lo que manda el panel al enviar una plantilla del piloto (frontera, §17): el `waId` de la ruta y el
// body. `z.object` descarta cualquier otra clave (lista blanca, §23 API3). Que la plantilla sea del piloto y que estén
// el monto, la fecha o el beneficio que pide cada una son reglas nuestras y viven en pilotoTemplate.mapper.
import { z } from "zod";

/**
 * Body de "enviar plantilla": cada campo, si viene, es texto (un número, objeto o lista no pasa → 400, decisión de WD
 * 2026-12-05). Los que faltan se tratan como vacíos.
 */
const pilotoTemplateBodySchema = z.object({
  plantilla: z.string().optional(),
  monto: z.string().optional(),
  fecha: z.string().optional(),
  beneficio: z.string().optional()
});

/** La petición completa: el `waId` de la ruta (texto, si viene) y el body. */
export const pilotoTemplateRequestSchema = z.object({
  waId: z.string().optional(),
  body: pilotoTemplateBodySchema
});
