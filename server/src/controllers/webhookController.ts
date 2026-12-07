// Handlers del webhook de Meta (spec-06 E1b, spec-07), delgados (§7): el GET verifica la suscripción y el POST
// actualiza los estatus de entrega y encola todos los mensajes entrantes, respondiendo en cuanto quedan guardados. El
// body se lee en webhookPayload.mapper; la BD, en webhookIntake.service; el procesamiento de los mensajes, en el worker.
// La firma HMAC del POST la verifica `verifyMetaSignature` en la ruta, antes de llegar aquí.
import type { Request, Response } from "express";
import { env } from "../config/env.js";
import { isSubscriptionRequestValid, readInboundEnvelopes, readStatusUpdates } from "../mappers/webhookPayload.mapper.js";
import { applyStatusUpdates, enqueueInboundMessages } from "../services/webhookIntake.service.js";
import { createLogger } from "../utils/logger.js";
import { toSafeErrorFields } from "../utils/safeError.js";

const log = createLogger("webhook");

/**
 * GET /webhook: verificación de la suscripción. Si el modo y el token son los esperados, 200 con el `hub.challenge`
 * tal como llegó (si viene repetido, la lista sale como JSON: rareza fijada en E1b); si no, 403.
 */
export function handleWebhookGet(req: Request, res: Response) {
  const valid = isSubscriptionRequestValid({
    mode: req.query["hub.mode"],
    token: req.query["hub.verify_token"],
    verifyToken: env.VERIFY_TOKEN
  });
  if (!valid) return res.sendStatus(403);
  return res.status(200).send(req.query["hub.challenge"] || undefined);
}

/**
 * POST /webhook: primero los estatus de entrega (todos), después se encolan todos los mensajes entrantes del envío
 * (spec-07). 200 en cuanto quedan guardados (o si ya estaban encolados, o si no hay ninguno); 500 si uno no se pudo
 * encolar, para que Meta reintente el envío completo con su backoff.
 */
export async function handleWebhookPost(req: Request, res: Response) {
  await applyStatusUpdates({ updates: readStatusUpdates({ body: req.body }) });

  try {
    await enqueueInboundMessages({ envelopes: readInboundEnvelopes({ body: req.body }) });
    return res.sendStatus(200);
  } catch (error) {
    log.error("No se pudo encolar el mensaje entrante; Meta reintentará", { error: toSafeErrorFields(error) });
    return res.sendStatus(500);
  }
}
