// Schemas Zod de la frontera del catálogo de niveles (spec-55 E1, §17): el número de la ruta y los cuerpos de "Agregar
// nivel" y "Editar". Estrictos: solo pasan los campos listados (whitelist, §23). El número es un nivel que captura una
// persona (`isCapturedLoyaltyLevel`: entero de 1 a 24).
import { z } from "zod";
import { MAX_LOYALTY_LEVEL_NAME_LENGTH, MAX_LOYALTY_LEVEL_REWARD_LENGTH } from "../shared/limits.constants.js";
import { isCapturedLoyaltyLevel } from "../utils/loyaltyLevel.js";
import { isUnsignedInteger } from "../utils/textPatterns.js";

/** Número de nivel: entero de 1 a 24, la regla de lo que captura una persona (`isCapturedLoyaltyLevel`). */
const loyaltyLevelNumberSchema = z.number().refine((value) => isCapturedLoyaltyLevel({ value }));

/** Nombre del nivel: obligatorio, sin espacios de las orillas y con tope. */
const loyaltyLevelNameSchema = z.string().trim().min(1).max(MAX_LOYALTY_LEVEL_NAME_LENGTH);

/** Recompensa del nivel: nota para el equipo, puede ir vacía ("" = sin recompensa, nunca `null`), con tope. */
const loyaltyLevelRewardSchema = z.string().trim().max(MAX_LOYALTY_LEVEL_REWARD_LENGTH);

/** "Agregar nivel": número, nombre y recompensa. */
export const loyaltyLevelCreateBodySchema = z.strictObject({
  number: loyaltyLevelNumberSchema,
  name: loyaltyLevelNameSchema,
  reward: loyaltyLevelRewardSchema
});

/** "Editar": nombre y recompensa (el número es la identidad y no se cambia). */
export const loyaltyLevelUpdateBodySchema = z.strictObject({
  name: loyaltyLevelNameSchema,
  reward: loyaltyLevelRewardSchema
});

/** Parámetro de la ruta: el número del nivel como texto, convertido a número y revisado igual que en el alta. */
export const loyaltyLevelParamsSchema = z.strictObject({
  number: z
    .string()
    .refine((text) => isUnsignedInteger({ text }))
    .transform(Number)
    .pipe(loyaltyLevelNumberSchema)
});
