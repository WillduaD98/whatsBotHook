// Rutas del panel 🔥 Piloto: imagen del encabezado del gancho y citas de renovación agendadas por el bot. Subir la
// imagen, 60 por minuto por usuario (spec-48), antes de recibir el archivo.
import { Router } from "express";
import { requireAuth } from "../../middleware/auth.js";
import { panelClicksLimit } from "../../middleware/rateLimit.js";
import { getHookImage, listRenewalAppointments, uploadHookImage } from "../../controllers/piloto.controller.js";
import { hookImageUploadMiddleware } from "./uploads.js";

/** Router del panel del piloto (todas sus rutas exigen sesión, §23). */
export const pilotoRouter = Router();

pilotoRouter.get("/piloto/gancho-imagen", requireAuth, getHookImage);
pilotoRouter.post("/piloto/gancho-imagen", requireAuth, panelClicksLimit, hookImageUploadMiddleware, uploadHookImage);
pilotoRouter.get("/piloto/citas", requireAuth, listRenewalAppointments);
