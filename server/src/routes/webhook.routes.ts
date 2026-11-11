import { Router } from "express";
// import { rateLimitByKey } from "../middleware/rateLimit.js";
// import { waIdFromBody } from "../services/waid.service.js";
import { handleWebhookGet, handleWebhookPost } from "../controllers/webhookController.js";
import { apiRouter } from "./api/index.js";
import { verifyMetaSignature } from "../middleware/verifyMetaSignature.js";

// Instancia del enrutador de Express
export const webhookRouter = Router();

webhookRouter.use("/api", apiRouter);

// GET /webhook → verificación de suscripción (challenge)
// La lógica vive en el controlador; aquí solo se conecta la ruta
webhookRouter.get("/webhook", handleWebhookGet);

// POST /webhook → recepción de mensajes entrantes.
// Ruta pública por necesidad (Meta no manda sesión), pero autenticada SIEMPRE por la firma HMAC
// X-Hub-Signature-256 con el App Secret, en cualquier NODE_ENV (spec-00 F3, CLAUDE.md §23/§24).
// En dev, probar con curl exige firmar la petición o usar el webhook real de Meta (ngrok).
// Sin rate limit: con la firma, solo Meta puede llegar al handler.
webhookRouter.post("/webhook", verifyMetaSignature, handleWebhookPost);
