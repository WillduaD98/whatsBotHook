// Schemas de Zod de lo que manda el servidor del catálogo de niveles (spec-55 E1): un nivel y la lista. Sus types
// salen con `z.output` en types/loyaltyLevel.types.ts.
import { z } from 'zod';

/**
 * Un nivel como lo manda el servidor: número (su identidad), nombre, recompensa ("" = sin) e imagen (`null` = sin; no
 * hay respaldo a la de otro nivel, spec-55 E2).
 */
export const loyaltyLevelDtoSchema = z.object({
  number: z.number(),
  name: z.string(),
  reward: z.string(),
  imageUrl: z.string().nullable()
});

/** Respuesta de la lista: los niveles del más bajo al más alto. */
export const loyaltyLevelListSchema = z.object({ items: z.array(loyaltyLevelDtoSchema) });
