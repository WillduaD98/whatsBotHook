// Sesión del panel en el servidor (§23): toda ruta privada pasa por `requireAuth`. Verifica el token del header
// `Authorization: Bearer <token>` (firma y vencimiento con JWT_SECRET) y deja en `req.authUser` quién hace la petición,
// leído del token con Zod (spec-10: el registro de cambios de la cobertura dice quién hizo cada cambio).
import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { authTokenPayloadSchema } from "../schemas/auth.schema.js";
import type { AuthorizationHeaderInput, AuthUser, BearerTokenInput } from "../types/auth.types.js";

/** El token del header `Authorization: Bearer <token>`, o `undefined` si el header no tiene esa forma. */
function readBearerToken(input: AuthorizationHeaderInput): string | undefined {
  const parts = String(input.header || "").split(" ");
  return parts.length === 2 && parts[0] === "Bearer" ? parts[1] : undefined;
}

/**
 * El usuario del token, o `undefined` si el token no es válido (firma, vencimiento) o no trae un `sub` de texto. El
 * error de la librería no se loguea ni se propaga: cualquier token malo es el mismo 401.
 */
function readAuthUser(input: BearerTokenInput): AuthUser | undefined {
  let payload: unknown;
  try {
    payload = jwt.verify(input.token, env.JWT_SECRET);
  } catch {
    return undefined;
  }
  const parsed = authTokenPayloadSchema.safeParse(payload);
  return parsed.success ? { username: parsed.data.sub } : undefined;
}

/** Sin token válido → 401; con token válido deja `req.authUser` y sigue. */
export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const token = readBearerToken({ header: req.headers.authorization });
  const authUser = token ? readAuthUser({ token }) : undefined;
  if (!authUser) return res.sendStatus(401);
  req.authUser = authUser;
  return next();
}
