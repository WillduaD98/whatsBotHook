// Schema de Zod de lo que lee el limitador del body (spec-48, §17): antes de que el controlador lo valide, el doble
// clic de "Mover a…" lee un campo (la etapa) para su llave. Solo un texto; cualquier otra cosa cuenta como vacío.
import { z } from "zod";

/** El body como objeto de campos sueltos; si no es objeto, no hay campos. */
export const rateLimitBodySchema = z.record(z.string(), z.unknown()).catch({});

/** Un campo del body como texto para la llave; si no es texto, vacío. */
export const rateLimitBodyFieldSchema = z.string().catch("");
