// Login del panel: con el body ya validado y los topes ya contados (middleware/loginGuard.ts, spec-48), revisa usuario
// y password y firma el token con el usuario ya recortado. Usuario que no existe o password mal → el mismo 401. También
// "Cerrar todas las sesiones" (spec-49).
import { Request, Response } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { LoginInvalidError } from "../errors/AuthErrores.js";
import { verifyCredentials } from "../services/auth.service.js";
import { revokeAllSessions } from "../services/panelSession.service.js";
import { PANEL_SESSION_TTL_SECONDS } from "../shared/limits.constants.js";

/**
 * `POST /api/auth/login`: 200 con el token (1 h fija, `PANEL_SESSION_TTL_SECONDS`, spec-49), 401 si no coincide.
 * Lee el body que `loginGuard` ya validó (`req.loginBody`); si faltara (ruta montada sin el guard), 400 en vez de leer
 * el body crudo.
 */
export async function login(req: Request, res: Response) {
  if (!req.loginBody) throw new LoginInvalidError();
  const { username, password } = req.loginBody;
  // verifyCredentials busca al usuario en la lista (AUTH_USERS + AUTH_USERNAME) y compara el password.
  // Si el usuario no existe responde igual de "invalid credentials", sin decir cuál de los dos falló.
  let ok = false;
  try {
    ok = await verifyCredentials(username, password);
  } catch {
    // Solo pasa si un hash guardado está corrupto: se niega el acceso.
    ok = false;
  }
  if (!ok) return res.status(401).json({ message: "invalid credentials" });
  const token = jwt.sign({ sub: username }, env.JWT_SECRET, { expiresIn: PANEL_SESSION_TTL_SECONDS });
  return res.status(200).json({ token });
}

/**
 * `POST /api/auth/logout-all` (con `requireAuth`, spec-49): cierra las sesiones de todos los usuarios del panel, la
 * de quien lo pide incluida. 204; el panel regresa al login.
 */
export async function logoutAll(_req: Request, res: Response) {
  await revokeAllSessions();
  return res.sendStatus(204);
}
