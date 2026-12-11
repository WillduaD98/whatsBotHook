// Sesión del panel en el servidor (§23): toda ruta privada pasa por `requireAuth`. Verifica el token del header
// `Authorization: Bearer <token>` (firma y vencimiento con JWT_SECRET) y deja en `req.authUser` quién hace la petición,
// leído del token con Zod (spec-10: el registro de cambios de la cobertura dice quién hizo cada cambio). Rechaza los
// tokens emitidos antes del último "Cerrar todas las sesiones" (spec-49).
import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { authTokenPayloadSchema } from "../schemas/auth.schema.js";
import { isSessionStillValid } from "../services/panelSession.service.js";
import type { AuthorizationHeaderInput, AuthUser, BearerTokenInput, TokenSession } from "../types/auth.types.js";

/** El token del header `Authorization: Bearer <token>`, o `undefined` si el header no tiene esa forma. */
function readBearerToken(input: AuthorizationHeaderInput): string | undefined {
  const parts = String(input.header || "").split(" ");
  return parts.length === 2 && parts[0] === "Bearer" ? parts[1] : undefined;
}

/**
 * El usuario del token y cuándo se emitió, o `undefined` si el token no es válido (firma, vencimiento) o no trae `sub`
 * e `iat`. El error de la librería no se loguea ni se propaga: cualquier token malo es el mismo 401.
 */
function readTokenSession(input: BearerTokenInput): TokenSession | undefined {
  let payload: unknown;
  try {
    payload = jwt.verify(input.token, env.JWT_SECRET);
  } catch {
    return undefined;
  }
  const parsed = authTokenPayloadSchema.safeParse(payload);
  return parsed.success ? { authUser: { username: parsed.data.sub }, issuedAtMs: parsed.data.iat * 1000 } : undefined;
}

/**
 * El usuario de la petición si su token es válido y es de después del último "Cerrar todas las sesiones" (spec-49);
 * si no, `undefined`. Lee la fecha de la base (o de la memoria): si Mongo falla, se lanza (500, no 401).
 */
async function readValidAuthUser(input: AuthorizationHeaderInput): Promise<AuthUser | undefined> {
  const token = readBearerToken(input);
  const session = token ? readTokenSession({ token }) : undefined;
  if (!session) return undefined;
  return (await isSessionStillValid({ issuedAtMs: session.issuedAtMs })) ? session.authUser : undefined;
}

/**
 * Sin token válido, o emitido antes de cerrar todas las sesiones → 401; si no, deja `req.authUser` y sigue. Es
 * asíncrono: Express 4 no atrapa promesas, así que un error de la base va a `next` (errorHandler, 500).
 */
export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  readValidAuthUser({ header: req.headers.authorization })
    .then((authUser) => {
      if (!authUser) {
        res.sendStatus(401);
        return;
      }
      req.authUser = authUser;
      next();
    })
    .catch(next);
}
