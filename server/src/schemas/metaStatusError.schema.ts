// Schema de Zod de un error de entrega del webhook de Meta (`statuses[].errors[]`, frontera §17; spec-40): de todo lo
// que manda Meta solo se leen el código, el título y el detalle. Si Meta cambia esa forma, el error no se lee (y el
// estatus "failed" se registra sin él), nunca se lee a medias.
import { z } from "zod";

/**
 * Un error de `statuses[].errors[]` (`{ code, title, error_data: { details } }`). `code` (entero) y `title` son
 * obligatorios: sin ellos el panel no tiene qué mostrar. El detalle es opcional. Los demás campos no se leen.
 */
export const metaStatusErrorSchema = z.object({
  code: z.number().int(),
  title: z.string(),
  error_data: z.object({ details: z.string().optional() }).optional()
});
