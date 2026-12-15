// Transformaciones puras del catálogo de niveles (spec-55 E1): lectura de la ruta y de los cuerpos (Zod, §17) y el
// nivel para el panel, con su propia imagen (sin respaldo a otro nivel, E2). Sin BD.
import { PilotoError } from "../errors/PilotoErrores.js";
import {
  loyaltyLevelCreateBodySchema,
  loyaltyLevelParamsSchema,
  loyaltyLevelUpdateBodySchema
} from "../schemas/loyaltyLevel.schema.js";
import type {
  LoyaltyLevelBodyInput,
  LoyaltyLevelCreateBody,
  LoyaltyLevelDto,
  LoyaltyLevelDtoInput,
  LoyaltyLevelParamsInput,
  LoyaltyLevelUpdateBody
} from "../types/loyaltyLevel.types.js";

/** El número de nivel de la ruta; si no es un nivel válido (entero de 1 a 24) → 400. */
export function toLoyaltyLevelNumber(input: LoyaltyLevelParamsInput): number {
  const parsed = loyaltyLevelParamsSchema.safeParse(input.params);
  if (!parsed.success) throw new PilotoError({ pilotoCode: "DATOS_INVALIDOS" });
  return parsed.data.number;
}

/** Cuerpo de "Agregar nivel"; si no cumple el schema → 400. */
export function toLoyaltyLevelCreateBody(input: LoyaltyLevelBodyInput): LoyaltyLevelCreateBody {
  const parsed = loyaltyLevelCreateBodySchema.safeParse(input.body);
  if (!parsed.success) throw new PilotoError({ pilotoCode: "DATOS_INVALIDOS" });
  return parsed.data;
}

/** Cuerpo de "Editar"; si no cumple el schema → 400. */
export function toLoyaltyLevelUpdateBody(input: LoyaltyLevelBodyInput): LoyaltyLevelUpdateBody {
  const parsed = loyaltyLevelUpdateBodySchema.safeParse(input.body);
  if (!parsed.success) throw new PilotoError({ pilotoCode: "DATOS_INVALIDOS" });
  return parsed.data;
}

/** Un nivel para el panel: su número es la identidad (sin `_id` ni `__v`); la imagen es solo la suya (`null` = sin). */
export function toLoyaltyLevelDto(input: LoyaltyLevelDtoInput): LoyaltyLevelDto {
  const { level, image } = input;
  return { number: level.number, name: level.name, reward: level.reward, imageUrl: image?.url ?? null };
}
