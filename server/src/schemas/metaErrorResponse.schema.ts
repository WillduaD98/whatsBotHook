// Schema de Zod del body de error de Graph cuando Meta rechaza un envío (frontera, §17): de todo lo que responde Meta
// solo se lee el código, el mensaje y el detalle del error. Meta puede omitir cualquiera de ellos.
import { z } from "zod";

/**
 * Body de error de Graph (`{ error: { code, message, error_data: { details } } }`). Todo es opcional porque Meta no
 * siempre manda cada campo; un campo con otro tipo (p. ej. `code` como texto) no pasa. Los demás campos de Meta no se
 * leen.
 */
export const metaErrorResponseSchema = z.object({
  error: z
    .object({
      message: z.string().optional(),
      code: z.number().optional(),
      fbtrace_id: z.string().optional(),
      error_data: z.object({ details: z.string().optional() }).optional()
    })
    .optional()
});
