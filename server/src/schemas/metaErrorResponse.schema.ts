// Schema de Zod del body de error de Graph cuando Meta rechaza un envío (frontera, §17): de todo lo que responde Meta
// solo se lee el código, el subcódigo, el rastreo, el mensaje, el texto para el usuario y el detalle del error. Meta
// puede omitir cualquiera de ellos.
import { z } from "zod";

/**
 * Body de error de Graph (`{ error: { code, error_subcode, message, error_user_title, error_user_msg, error_data } }`).
 * Todo es opcional porque Meta no siempre manda cada campo; un campo con otro tipo (p. ej. `code` o `error_subcode`
 * como texto) no pasa. Los textos no llevan tope aquí: el mapper los recorta (spec-29). Los demás campos no se leen.
 */
export const metaErrorResponseSchema = z.object({
  error: z
    .object({
      message: z.string().optional(),
      code: z.number().optional(),
      error_subcode: z.number().optional(),
      error_user_title: z.string().optional(),
      error_user_msg: z.string().optional(),
      fbtrace_id: z.string().optional(),
      error_data: z.object({ details: z.string().optional() }).optional()
    })
    .optional()
});
