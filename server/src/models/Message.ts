import mongoose from 'mongoose';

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
        enum: ['sent', 'delivered', 'read', 'failed']
    },
    metadata: {
        type: Object,
        default: null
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

export const Message = mongoose.model('Message', MessageSchema)
