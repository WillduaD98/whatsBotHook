// Origen de campaña de un prospecto (spec-03 tarea 0): con qué palabra de la publicidad llegó por primera y por
// última vez, y cuántas veces. Un documento por teléfono; vive aparte de Conversation para sobrevivir al borrado de
// chats inactivos y ser la base del reporte de campañas.
import mongoose from "mongoose";

/**
 * Esquema del registro de origen. Las palabras son `String` **sin `enum`**: la tarea 0b permite agregar palabras
 * desde el panel sin cambiar el modelo.
 */
export const CampaignTouchSchema = new mongoose.Schema(
  {
    waId: { type: String, required: true, unique: true, trim: true },
    firstKeyword: { type: String, required: true },
    firstAt: { type: Date, required: true },
    lastKeyword: { type: String, required: true },
    lastAt: { type: Date, required: true },
    // Sin `default`: el `$inc` del upsert lo crea en 1 (un default chocaría con `$inc` en la misma operación).
    touchCount: { type: Number, required: true, min: 1 }
  },
  { timestamps: true }
);

/** Modelo Mongoose de `CampaignTouch` (un documento por `waId`). */
export const CampaignTouch = mongoose.model("CampaignTouch", CampaignTouchSchema);
