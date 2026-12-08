// Bandeja de salida de los eventos del Embudo a Meta (spec-17), con el patrón de `WebhookEvent`: se encola al cambiar
// de etapa y un worker la manda después. `dedupeKey` es único: cada persona del embudo manda cada evento una sola vez
// en la vida (Meta no quita duplicados en este canal). Minimización (§18): ni nombre, ni teléfono cifrado, ni datos
// de la solicitud; de Meta solo se guarda el código del último error.
import mongoose from "mongoose";
import { META_EVENT_PENDING_STATUS, META_EVENT_STATUSES } from "../shared/metaEvents.constants.js";

/** Schema de un evento por mandar a Meta (fuente de `MetaConversionEventLean`). */
export const MetaConversionEventSchema = new mongoose.Schema(
  {
    waId: { type: String, required: true, trim: true },
    eventName: { type: String, required: true },
    // `{leadId}:{eventName}`; también es el `event_id` que ve Meta.
    dedupeKey: { type: String, required: true, unique: true },
    eventTime: { type: Date, required: true },
    ctwaClid: { type: String, required: true },
    status: { type: String, enum: META_EVENT_STATUSES, required: true, default: META_EVENT_PENDING_STATUS },
    attempts: { type: Number, required: true, default: 0, min: 0 },
    nextAttemptAt: { type: Date, required: true },
    // Solo el código de error de Meta (o `HTTP_<status>` / `NETWORK` / `INVALID_RESPONSE`), nunca el mensaje crudo.
    lastErrorCode: { type: String, default: null }
  },
  { timestamps: true }
);

// El reclamo del worker busca los pendientes cuyo turno ya llegó.
MetaConversionEventSchema.index({ status: 1, nextAttemptAt: 1 });

/** Modelo Mongoose de la bandeja de salida de eventos a Meta. */
export const MetaConversionEvent = mongoose.model("MetaConversionEvent", MetaConversionEventSchema);
