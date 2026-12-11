// Mensajes del chat de WhatsApp (entrantes y salientes), con su adjunto, su estado de entrega (y, si Meta no lo
// entregó, su error, spec-40), los datos de plantilla (`metadata`), el crédito de un recordatorio de la Cartera y, si
// fue una ubicación, sus coordenadas (spec-28). Es el historial que ve el panel. Fuente de `MessageLean`
// (types/panelMessage.types.ts).
import mongoose from "mongoose";
import { GeoPointSchema } from "./geoPoint.schema.js";
import { INBOUND_MEDIA_REJECTIONS, MESSAGE_DELIVERY_STATUSES, MESSAGE_TYPES } from "../shared/message.constants.js";

/**
 * Error de entrega que dio Meta (spec-40): su código, su título y su detalle (`null` si no lo dio). Subdocumento sin
 * `_id`; su forma en el lean es la de `MessageDeliveryError` (types/panelMessage.types.ts).
 */
const DeliveryErrorSchema = new mongoose.Schema(
  {
    code: { type: Number, required: true },
    title: { type: String, required: true },
    details: { type: String, default: null }
  },
  { _id: false }
);

/**
 * Schema del mensaje. `messageId` es el id de Meta (o uno generado para los salientes sin id); `mediaUrl` el archivo
 * guardado; `location` las coordenadas de una ubicación que mandó el cliente (spec-28; los mensajes viejos no lo
 * tienen). `numeroCredito` solo lo llevan los recordatorios mandados desde la Cartera (spec-40), y `deliveryError` el
 * error de Meta cuando el estatus es "failed" (`null` en los demás).
 */
const MessageSchema = new mongoose.Schema(
  {
    waId: {
      type: String,
      required: true,
      index: true
    },
    direction: {
      type: String,
      enum: ["incoming", "outgoing"],
      required: true
    },
    messageId: {
      type: String,
      index: true
    },
    type: {
      type: String,
      enum: MESSAGE_TYPES,
      default: "text"
    },
    mediaUrl: {
      type: String // URL local o remota del archivo multimedia
    },
    mimeType: {
      type: String
    },
    // Peso en bytes del archivo entrante guardado (spec-48): se suman los de las últimas 24 h para el tope diario del
    // número. Los mensajes de antes no lo tienen (no cuentan).
    mediaBytes: {
      type: Number,
      min: 0
    },
    // Por qué no se guardó el archivo entrante (spec-48): el panel muestra la nota en el chat.
    mediaRejected: {
      type: String,
      enum: INBOUND_MEDIA_REJECTIONS
    },
    caption: {
      type: String
    },
    text: {
      type: String,
      default: ""
    },
    status: {
      type: String,
      enum: MESSAGE_DELIVERY_STATUSES
    },
    deliveryError: {
      type: DeliveryErrorSchema,
      default: null
    },
    numeroCredito: {
      type: String
    },
    metadata: {
      type: Object,
      default: null
    },
    location: {
      type: GeoPointSchema
    }
  },
  { timestamps: true }
);

// Unicidad solo cuando messageId existe y no es null
MessageSchema.index(
  { waId: 1, messageId: 1 },
  { unique: true, partialFilterExpression: { messageId: { $exists: true, $ne: null } } }
);

// Búsqueda por mediaUrl en cada GET /api/media/:filename (findRegisteredMedia, spec-00-F1 T6).
// Parcial: la mayoría de los mensajes son texto sin mediaUrl, así el índice solo guarda los que sí tienen.
// Sin unique: un mismo archivo puede estar en un mensaje y en su comprobante.
MessageSchema.index({ mediaUrl: 1 }, { partialFilterExpression: { mediaUrl: { $type: "string" } } });

// Mensajes sin responder de la pestaña de atención (spec-14 A6b, attentionPendingPipeline): los entrantes de un teléfono
// después de una fecha, sin recorrer todo su chat. También lo usa la suma del tope diario de archivos (spec-48).
MessageSchema.index({ waId: 1, direction: 1, createdAt: 1 });

// Historial del chat por páginas (spec-49, listChatPage): los más recientes de un teléfono, o los anteriores a un
// mensaje, en el orden (createdAt, _id) sin ordenar en memoria.
MessageSchema.index({ waId: 1, createdAt: -1, _id: -1 });

// Último recordatorio de cada crédito en la página de la Cartera (spec-40, `$lookup` de portfolioPipeline). Parcial:
// solo los recordatorios mandados desde la Cartera llevan `numeroCredito` (siempre texto; si no, no se guarda la
// llave). Con `$exists: true` la igualdad del `$lookup` cumple el filtro del índice y Mongo lo usa.
MessageSchema.index({ numeroCredito: 1, createdAt: -1 }, { partialFilterExpression: { numeroCredito: { $exists: true } } });

/** Modelo de los mensajes del chat (colección `messages`). */
export const Message = mongoose.model("Message", MessageSchema);
