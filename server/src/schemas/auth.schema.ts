// Schema de Zod del contenido del token del panel (spec-10): lo que devuelve `jwt.verify` llega sin forma garantizada
// (`string | JwtPayload`) y se valida antes de usarlo (§17).
import { z } from "zod";
import { MAX_AUTH_USERNAME_LENGTH } from "../shared/limits.constants.js";

/** Contenido del token: el usuario (`sub`, texto no vacío). Las demás claves (`iat`, `exp`) se descartan. */
export const authTokenPayloadSchema = z.object({
  sub: z.string().min(1).max(MAX_AUTH_USERNAME_LENGTH)
});
