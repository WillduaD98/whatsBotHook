// Bloqueo de un contacto (spec-35): uno por teléfono (normalizado), esté o no en el embudo, porque un moroso casi
// nunca tiene `FunnelLead` y la `Conversation` se puede borrar (spec-34). Guarda si está activo, el motivo, de dónde
// vino (panel o detección automática), desde cuándo, la última vez que recibió el mensaje neutro (tope de 24 h) y la
// última marca de atención (moroso desbloqueado a mano que volvió a pedir crédito). Lo que pasó en cada bloqueo,
// desbloqueo y marca vive en `ContactBlockChange`.
import mongoose from "mongoose";
import { CONTACT_BLOCK_REASONS, CONTACT_BLOCK_SOURCES } from "../shared/contactBlock.constants.js";

/**
 * Schema del bloqueo (fuente de `ContactBlockLean`). Al desbloquear, `active` pasa a `false` y se borra la marca de
 * atención: el motivo, el origen y la fecha quedan como los del último bloqueo. `active: false` solo lo pone el
 * desbloqueo del panel, así que es el "desbloqueado a mano" de la detección de morosos.
 */
export const ContactBlockSchema = new mongoose.Schema(
  {
    waId: { type: String, required: true, unique: true, trim: true },
    active: { type: Boolean, required: true },
    reason: { type: String, enum: CONTACT_BLOCK_REASONS, required: true },
    source: { type: String, enum: CONTACT_BLOCK_SOURCES, required: true },
    blockedAt: { type: Date, required: true },
    // Última vez que se le mandó el mensaje neutro; con él se manda como máximo uno cada 24 h (WD 2026-12-09).
    lastNeutralReplyAt: { type: Date, default: null },
    // Última marca de atención (WD 2026-12-10): como máximo una cada 24 h; se borra al bloquear y al desbloquear, así
    // que el sello se ve mientras la marca sea lo más reciente de su historial.
    lastAttentionAt: { type: Date, default: null }
  },
  { timestamps: true }
);

// Aviso del tablero: los activos que puso la detección automática, los más recientes primero.
ContactBlockSchema.index({ active: 1, source: 1, blockedAt: -1 });

// Aviso del tablero: los desbloqueados a mano con marca de atención reciente.
ContactBlockSchema.index({ active: 1, lastAttentionAt: -1 });

/** Modelo Mongoose de `ContactBlock` (un documento por `waId`). */
export const ContactBlock = mongoose.model("ContactBlock", ContactBlockSchema);
