// Bandeja de salida de los eventos del Embudo a Meta (spec-17), con el patrón de `WebhookEvent`: se encola al cambiar
// de etapa y un worker la manda después. `dedupeKey` es único: cada persona del embudo manda cada evento una sola vez
// contado por Meta (Meta no quita duplicados en este canal); uno rechazado o vencido nunca contó y se reactiva al
// volver a entrar a la etapa (spec-29). Minimización (§18): ni nombre, ni teléfono cifrado, ni datos de la solicitud;
// de Meta solo se guarda el código, el subcódigo y el texto del último error (este último solo para la ficha).
import mongoose from "mongoose";
import { META_EVENT_PENDING_STATUS, META_EVENT_STATUSES } from "../shared/metaEvents.constants.js";

/** Schema de un evento por mandar a Meta (fuente de `MetaConversionEventLean`). */
export const MetaConversionEventSchema = new mongoose.Schema(
  {
    waId: { type: String, required: true, trim: true },
    // Persona del embudo (spec-17 C1b), para la ficha y los logs. Opcional a propósito: los eventos encolados antes de
    // C1b no lo traen y el worker los sigue mandando y logueando (con `dedupeKey`, que ya lo lleva).
    leadId: { type: mongoose.Schema.Types.ObjectId, index: true, default: null },
    eventName: { type: String, required: true },
    // `{leadId}:{eventName}`; también es el `event_id` que ve Meta.
    dedupeKey: { type: String, required: true, unique: true },
    eventTime: { type: Date, required: true },
    ctwaClid: { type: String, required: true },
    status: { type: String, enum: META_EVENT_STATUSES, required: true, default: META_EVENT_PENDING_STATUS },
    attempts: { type: Number, required: true, default: 0, min: 0 },
    nextAttemptAt: { type: Date, required: true },
    // El código de error de Meta (o `HTTP_<status>` / `NETWORK` / `INVALID_RESPONSE`).
    lastErrorCode: { type: String, default: null },
    // `error_subcode` de Meta (spec-29): qué dato rechazó. Es un número; puede ir a los logs.
    lastErrorSubcode: { type: Number, default: null },
    // Texto de Meta para el usuario (`error_user_title: error_user_msg`, o `message`), recortado a
    // `META_ERROR_DETAIL_MAX_LENGTH` (spec-29). Solo para la ficha (detrás de login), nunca a los logs (§22).
    lastErrorDetail: { type: String, default: null },
    // Id de rastreo de Meta de la última respuesta (no es PII); para buscar el caso con Meta. Va a logs, no al panel.
    lastFbtraceId: { type: String, default: null },
    // Cuándo Meta lo recibió (solo en `SENT`).
    sentAt: { type: Date, default: null }
  },
  { timestamps: true }
);

// El reclamo del worker busca los pendientes cuyo turno ya llegó.
MetaConversionEventSchema.index({ status: 1, nextAttemptAt: 1 });

/** Modelo Mongoose de la bandeja de salida de eventos a Meta. */
export const MetaConversionEvent = mongoose.model("MetaConversionEvent", MetaConversionEventSchema);
