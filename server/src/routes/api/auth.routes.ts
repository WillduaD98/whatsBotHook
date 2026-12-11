// Rutas de la sesión del panel. El login es la única ruta pública de la API (§23, sin `requireAuth`): primero el body
// con Zod, después los topes por IP y por usuario (spec-48) y al final el controlador. "Cerrar todas las sesiones"
// (spec-49) es privada: exige sesión y cuenta como clic del panel.
import { Router } from "express";
import { login, logoutAll } from "../../controllers/authController.js";
import { requireAuth } from "../../middleware/auth.js";
import { loginGuard } from "../../middleware/loginGuard.js";
import { panelClicksLimit } from "../../middleware/rateLimit.js";
import { asyncHandler } from "../../utils/asyncHandler.js";

export const authRouter = Router();

authRouter.post("/auth/login", ...loginGuard, asyncHandler({ handler: login }));
authRouter.post("/auth/logout-all", requireAuth, panelClicksLimit, asyncHandler({ handler: logoutAll }));
