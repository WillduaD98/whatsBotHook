// Modelo Mongoose de los eventos del webhook de Meta (`WebhookEvent`): se guardan al recibirlos y el worker los
// procesa después (cola). `createdAt` (timestamps) es la fecha de recepción. Desde spec-34 Mongo los borra solos a los
// `WEBHOOK_EVENT_TTL_SECONDS` (índice TTL): Meta reintenta durante horas, no días, así que no rompe el dedupe.
import mongoose from "mongoose";
import { WEBHOOK_EVENT_TTL_SECONDS } from "../shared/limits.constants.js";

/** Schema del evento: remitente, id del mensaje de Meta, el mensaje crudo y su estado en la cola. */
const WebhookEventSchema = new mongoose.Schema(
  {
    // Número de WhatsApp del remitente.
    waId: { type: String, required: true, index: true },
    // Id del mensaje de Meta; se indexa con el índice único parcial de abajo.
    messageId: { type: String },
    // Mixed: el mensaje crudo completo y el phoneNumberId.
    payload: { type: Object, required: true },
    // Estado del evento en la cola.
    status: { type: String, enum: ["pending", "processing", "done", "failed"], default: "pending", index: true },
    // Intentos de procesamiento hechos y el máximo antes de marcarlo `failed`.
    attempts: { type: Number, default: 0 },
    maxAttempts: { type: Number, default: 3 },
    // Texto del último error, si hubo.
    lastError: { type: String },
    // Cuándo terminó de procesarse.
    processedAt: { type: Date }
  },
  { timestamps: true }
);

// Query del worker: el siguiente evento pendiente más viejo de un waId.
WebhookEventSchema.index({ waId: 1, status: 1, _id: 1 });
// Dedupe contra reentregas de Meta: único solo cuando messageId existe y no es null.
WebhookEventSchema.index({ messageId: 1 }, { unique: true, partialFilterExpression: { messageId: { $exists: true, $ne: null } } });
// Caducidad (spec-34, WD): Mongo borra todos los eventos a los 30 días de recibidos.
WebhookEventSchema.index({ createdAt: 1 }, { expireAfterSeconds: WEBHOOK_EVENT_TTL_SECONDS });

/** Cola de eventos del webhook de Meta (colección `webhookevents`). */
export const WebhookEvent = mongoose.model("WebhookEvent", WebhookEventSchema);
