// Lo que el webhook de Meta hace con BD al recibir un POST (spec-06 E1b, spec-07): actualizar los estatus de entrega
// de los mensajes salientes y encolar todos los mensajes entrantes del envío para que los procese el worker. Responder
// rápido es del controller; aquí no se procesa ningún mensaje (eso es webhookWorker → incomingMessage.service, §7).
import { WebhookEvent } from "../models/WebhookEvent.js";
import { MESSAGE_FAILED_STATUS } from "../shared/message.constants.js";
import type { InboundMessageEnvelope, InboundMessagesInput, WebhookStatusUpdatesInput } from "../types/webhook.types.js";
import type { WaId } from "../types/whatsapp.types.js";
import { createLogger } from "../utils/logger.js";
import { isDuplicateKeyError } from "../utils/mongoErrors.js";
import { toSafeErrorFields } from "../utils/safeError.js";
import { updateMessageStatusByWamid } from "./context.service.js";
import { scheduleProcessing } from "./webhookWorker.service.js";

const log = createLogger("webhook");

/**
 * Actualiza cada estatus de entrega, uno por uno y en orden. Si uno falla, se registra (sin teléfono ni wamid) y se
 * sigue con los demás: un estatus perdido no debe hacer que Meta reintente todo el POST. Un "failed" sin un error
 * legible (spec-40: Meta cambió su forma o no lo mandó) se guarda sin error y se avisa en el log, nunca en silencio.
 */
export async function applyStatusUpdates(input: WebhookStatusUpdatesInput): Promise<void> {
  for (const update of input.updates) {
    if (update.status === MESSAGE_FAILED_STATUS && !update.error) {
      log.warn("Meta mandó un estatus failed sin un error legible", { status: update.status });
    }
    try {
      await updateMessageStatusByWamid(update);
    } catch (error) {
      log.error("No se pudo actualizar el estatus de un mensaje saliente", { status: update.status, error: toSafeErrorFields(error) });
    }
  }
}

/**
 * Guarda un mensaje en la cola (`WebhookEvent`). `true` si quedó encolado; `false` si ese `messageId` ya estaba
 * (llave duplicada 11000: Meta reintentó). Cualquier otro error sube (§9).
 */
async function insertInboundEvent(input: InboundMessageEnvelope): Promise<boolean> {
  const { waId, messageId, msg, phoneNumberId } = input;
  try {
    await WebhookEvent.create({ waId, messageId, payload: { msg, phoneNumberId } });
    return true;
  } catch (error) {
    if (isDuplicateKeyError({ error })) return false;
    throw error;
  }
}

/**
 * Encola los mensajes de un envío uno por uno, en el orden recibido (el worker atiende por `_id`, spec-07), y avisa
 * al worker UNA vez por cada teléfono con algo nuevo, sin esperar a que lo procese. Un duplicado se salta y se sigue.
 * Otra falla detiene el envío (no se encolan los siguientes, decisión WD): se avisa al worker de lo ya encolado y el
 * error sube para que el controller responda 500 y Meta reintente; en el reintento lo ya encolado es duplicado.
 */
export async function enqueueInboundMessages(input: InboundMessagesInput): Promise<void> {
  const enqueuedWaIds = new Set<WaId>();
  try {
    for (const envelope of input.envelopes) {
      const inserted = await insertInboundEvent(envelope);
      if (inserted) enqueuedWaIds.add(envelope.waId);
    }
  } finally {
    for (const waId of enqueuedWaIds) scheduleProcessing(waId);
  }
}
