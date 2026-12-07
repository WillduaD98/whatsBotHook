// Schemas de Zod de lo que manda el panel al catálogo de palabras y frases de campaña (spec-06, spec-13): el body del
// alta, el body de activar/desactivar y el id de la ruta. `z.object` descarta cualquier otra clave del body (lista
// blanca, §23 API3). La regla de negocio (largo, reservadas) y los mensajes 400 viven en mappers/campaignKeyword.mapper.ts.
import { z } from "zod";

/** Body del alta: `keyword` obligatorio y de texto (su largo y forma los valida el mapper). */
export const campaignKeywordCreateBodySchema = z.object({
  keyword: z.string()
});

/** Body de activar/desactivar: `active` obligatorio y booleano. */
export const campaignKeywordActiveBodySchema = z.object({
  active: z.boolean()
});

/**
 * Id de la ruta (`/campaign-keywords/:id`): texto; si no llega como texto queda vacío, y el service lo trata como una
 * palabra que no existe (404).
 */
export const campaignKeywordIdSchema = z.string().catch("");
