// Forma de la respuesta de la IA que elige un destino (spec-23, §17): la única puerta de su salida al dominio. El SDK
// la usa como salida estructurada (`zodOutputFormat`) y la valida al leerla; algo fuera de la lista no pasa.
import { z } from "zod";
import { AI_ROUTES } from "../shared/aiRoutes.constants.js";

/** Respuesta de la IA: un solo destino de la lista cerrada. */
export const aiRouteSchema = z.object({
  route: z.enum(AI_ROUTES)
});
