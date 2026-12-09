// Mensajes del chat de WhatsApp (entrantes y salientes), con su adjunto, su estado de entrega, los datos de plantilla
// (`metadata`) y, si fue una ubicación, sus coordenadas (spec-28). Es el historial que ve el panel. Fuente de
// `MessageLean` (types/panelMessage.types.ts).
import mongoose from 'mongoose';
import { GeoPointSchema } from './geoPoint.schema.js';
import { MESSAGE_DELIVERY_STATUSES } from '../shared/message.constants.js';

/**
 * Schema del mensaje. `messageId` es el id de Meta (o uno generado para los salientes sin id); `mediaUrl` el archivo
 * guardado; `location` las coordenadas de una ubicación que mandó el cliente (spec-28; los mensajes viejos no lo
 * tienen).
 */
const MessageSchema = new mongoose.Schema({
    waId: {
        type: String,
        required: true,
        index: true
    },
    direction: {
        type: String,
        enum: ['incoming', 'outgoing'],
        required: true
    },
    messageId: {
        type: String,
        index: true
    },
    type: {
        type: String,
        enum: ['text', 'image', 'location', 'document', 'audio', 'video', 'sticker', 'template', 'interactive', 'unknown'],
        default: 'text'
    },
    mediaUrl: {
        type: String // URL local o remota del archivo multimedia
    },
    mimeType: {
        type: String
    },
    caption: {
        type: String
    },
    text: {
        type: String,
        default: ''
    },
    status: {
        type: String,
        enum: MESSAGE_DELIVERY_STATUSES
    },
    metadata: {
        type: Object,
        default: null
    },
    location: {
        type: GeoPointSchema
    }},
    {timestamps: true}
);

// Unicidad solo cuando messageId existe y no es null
MessageSchema.index(
  {waId: 1, messageId: 1},
  {unique: true, partialFilterExpression: { messageId: { $exists: true, $ne: null } }}
);

// Búsqueda por mediaUrl en cada GET /api/media/:filename (findRegisteredMedia, spec-00-F1 T6).
// Parcial: la mayoría de los mensajes son texto sin mediaUrl, así el índice solo guarda los que sí tienen.
// Sin unique: un mismo archivo puede estar en un mensaje y en su comprobante.
MessageSchema.index({ mediaUrl: 1 }, { partialFilterExpression: { mediaUrl: { $type: "string" } } });

// Mensajes sin responder de la pestaña de atención (spec-14 A6b, attentionPendingPipeline): los entrantes de un teléfono
// después de una fecha, sin recorrer todo su chat.
MessageSchema.index({ waId: 1, direction: 1, createdAt: 1 });

/** Modelo de los mensajes del chat (colección `messages`). */
export const Message = mongoose.model('Message', MessageSchema)
