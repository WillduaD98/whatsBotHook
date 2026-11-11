// Ruta de media de clientes para el panel (spec-00-F1 T1). Nace privada: requireAuth (CLAUDE.md §23).
import { Router } from "express";
import { requireAuth } from "../../middleware/auth.js";
import { getMedia } from "../../controllers/media.controller.js";

/** Router de `/api/media/:filename`: solo con sesión válida del panel. */
export const mediaRouter = Router();

mediaRouter.get("/media/:filename", requireAuth, getMedia);
