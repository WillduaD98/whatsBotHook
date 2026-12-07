// Rutas raíz del server: la API del panel (`/api`) y el webhook de Meta (`/webhook`). Los handlers del webhook van
// envueltos en `asyncHandler` (spec-06 E1b): con Express 4, un error inesperado llega a `errorHandler` (500) en vez
// de dejar colgada la petición de Meta.
import { Router } from "express";
import { handleWebhookGet, handleWebhookPost } from "../controllers/webhookController.js";
import { verifyMetaSignature } from "../middleware/verifyMetaSignature.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { apiRouter } from "./api/index.js";

/** Router raíz: monta `/api` y las dos rutas del webhook. */
export const webhookRouter = Router();

webhookRouter.use("/api", apiRouter);

// GET /webhook → verificación de suscripción (challenge). Pública: Meta no firma el challenge; la protege el
// VERIFY_TOKEN.
webhookRouter.get("/webhook", asyncHandler({ handler: handleWebhookGet }));

// POST /webhook → recepción de mensajes entrantes.
// Ruta pública por necesidad (Meta no manda sesión), pero autenticada SIEMPRE por la firma HMAC
// X-Hub-Signature-256 con el App Secret, en cualquier NODE_ENV (spec-00 F3, CLAUDE.md §23/§24).
// En dev, probar con curl exige firmar la petición o usar el webhook real de Meta (ngrok).
// Sin rate limit: con la firma, solo Meta puede llegar al handler.
webhookRouter.post("/webhook", verifyMetaSignature, asyncHandler({ handler: handleWebhookPost }));
