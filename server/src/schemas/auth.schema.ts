// Schemas de Zod de la sesión del panel (§17): el contenido del token (spec-10; lo que devuelve `jwt.verify` llega sin
// forma garantizada, `string | JwtPayload`) y el body del login (spec-48), que se valida antes de contar el intento.
import { z } from "zod";
import { MAX_AUTH_PASSWORD_LENGTH, MAX_AUTH_USERNAME_LENGTH } from "../shared/limits.constants.js";
import { isValidUsername } from "../utils/authFormat.js";

/**
 * Forma del body de `POST /api/auth/login`: un objeto con `username` y `password` como texto. Las llaves de más se
 * ignoran (como antes de spec-48). Si no cumple, el login responde "username and password are required" (spec-09).
 */
export const loginShapeSchema = z.object({
  username: z.string(),
  password: z.string()
});

/**
 * Valores del body del login, sobre la forma ya revisada: el usuario recortado (con la misma regla que AUTH_USERS) y
 * el password de 1 a `MAX_AUTH_PASSWORD_LENGTH`. Si no cumple, "invalid credentials" (spec-09). Un texto enorme se
 * rechaza aquí, antes del contador (spec-48).
 */
export const loginBodySchema = loginShapeSchema.extend({
  username: z
    .string()
    .trim()
    .min(1)
    .max(MAX_AUTH_USERNAME_LENGTH)
    .refine((username) => isValidUsername({ text: username })),
  password: z.string().min(1).max(MAX_AUTH_PASSWORD_LENGTH)
});

/**
 * Contenido del token: el usuario (`sub`, texto no vacío) y cuándo se emitió (`iat`, segundos; lo pone `jwt.sign`).
 * Sin `iat` no se puede comparar con "sesiones válidas desde" (spec-49): ese token no vale. `exp` ya lo revisa
 * `jwt.verify`; se descarta.
 */
export const authTokenPayloadSchema = z.object({
  sub: z.string().min(1).max(MAX_AUTH_USERNAME_LENGTH),
  iat: z.number().int().nonnegative()
});
