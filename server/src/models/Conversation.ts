// Modelo Mongoose de la conversación de WhatsApp (`Conversation`): una por teléfono, con en qué parte del bot va
// (stage, última intención y slots de los flujos), cuándo escribió por última vez, la marca de cliente verificado y,
// desde spec-14 A4a, la solicitud de atención personalizada y el contador de "no entendí" seguidos. Desde spec-34, el
// último mensaje del equipo y el reclamo de la limpieza de prospectos inactivos.
import mongoose from "mongoose";
import { ATTENTION_STATUSES } from "../shared/attention.constants.js";

/**
 * Solicitud de atención personalizada (spec-14 A4a). Sin `_id` propio; `null` si la conversación no tiene una.
 * `unansweredAt` se pone al liberarla sin respuesta del panel ("Sin contestar") y lo borra "Atendido".
 */
const AttentionSchema = new mongoose.Schema(
  {
    status: { type: String, enum: ATTENTION_STATUSES, default: null },
    name: { type: String, default: null },
    reason: { type: String, default: null },
    reasonMessages: { type: Number, required: true, default: 0, min: 0 },
    requestedAt: { type: Date, default: null },
    asesorSince: { type: Date, default: null },
    lastPanelReplyAt: { type: Date, default: null },
    unansweredAt: { type: Date, default: null }
  },
  { _id: false }
);

/** Schema de la conversación (fuente de `ConversationLean`). */
const ConversationSchema = new mongoose.Schema(
  {
    waId: { type: String, required: true, unique: true, index: true },
    stage: { type: String, default: "start" },
    lastIntent: { type: String, default: "" },
    // Cada flujo guarda lo suyo bajo su llave (`ConversationSlots`); lo lee con su mapper.
    slots: { type: Object, default: {} },
    // Valores viejos en BD se dejan tal cual (spec-12).
    verificationStatus: { type: String, default: "NONE" },
    lastUserInteractionAt: { type: Date, default: Date.now },
    lastMessageAt: { type: Date, default: Date.now },
    subscriptionStatus: { type: String, default: "" },
    subscriptionOfferPending: { type: Boolean, default: false },
    // true cuando el cliente confirmó su número de crédito y su nombre; se muestra como distintivo en el panel.
    clienteVerificado: { type: Boolean, default: false },
    attention: { type: AttentionSchema, default: null },
    consecutiveUnknown: { type: Number, required: true, default: 0, min: 0 },
    // Tope de consultas a la IA de "no te entendí" (spec-23): inicio de la ventana fija de 1 h y consultas en ella
    // (`AI_ROUTER_MAX_CALLS_PER_HOUR + 1` = tope alcanzado). Contadores técnicos, sin PII. Sin default: faltan hasta
    // la 1.ª consulta (el pipeline del tope los lee con `$ifNull`).
    aiRouterWindowStartedAt: { type: Date },
    aiRouterCalls: { type: Number, min: 0 },
    // Último mensaje que le mandó el equipo desde el panel (spec-34): cuenta como actividad para la limpieza de
    // prospectos. Solo desde el deploy de spec-34; los de antes no se pueden reconstruir.
    lastTeamMessageAt: { type: Date, default: null },
    // Reclamo de la limpieza de prospectos (spec-34): mientras no vence, otra instancia no toma esta conversación.
    purgeClaimedUntil: { type: Date, default: null },
    // Último aviso al cliente de que llegó al tope diario de archivos (spec-48): se manda como máximo uno cada 24 h,
    // aunque haya un deploy.
    mediaQuotaNoticeAt: { type: Date, default: null }
  },
  { timestamps: true }
);

// La limpieza de prospectos (spec-34) busca por última actividad del cliente.
ConversationSchema.index({ lastUserInteractionAt: 1 });

/** Modelo Mongoose de `Conversation` (un documento por `waId`). */
export const Conversation = mongoose.model("Conversation", ConversationSchema);
