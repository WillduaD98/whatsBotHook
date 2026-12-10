// Historial del bloqueo de contactos (spec-35): cada bloqueo, desbloqueo y marca de atención, con el motivo, de dónde
// vino, la nota interna opcional, quién lo hizo (del token del panel, o el bot) y cuándo (§18, §21). Inmutable: solo se
// crea; ningún campo se puede cambiar después. Sobrevive al desbloqueo y al borrado de chats (spec-34): es la evidencia.
import mongoose from "mongoose";
import { CONTACT_BLOCK_ACTIONS, CONTACT_BLOCK_REASONS, CONTACT_BLOCK_SOURCES } from "../shared/contactBlock.constants.js";
import { LIVE_ACTOR_KINDS } from "../shared/funnel.constants.js";
import { buildChangeActorSchema } from "./ChangeActorSchema.js";

/** Quién bloqueó o desbloqueó: el bot o un usuario del panel (el mismo sub-schema del historial del embudo). */
const ContactBlockActorSchema = buildChangeActorSchema({ kinds: LIVE_ACTOR_KINDS });

/**
 * Schema de un bloqueo, desbloqueo o marca de atención (fuente de `ContactBlockChangeLean`). `reason` es el motivo que
 * se puso (al bloquear), el que se quitó (al desbloquear) o "Cliente moroso" (en la atención); `source` existe al
 * bloquear y en la atención. La nota puede traer datos personales: nunca va a logs (§22).
 */
export const ContactBlockChangeSchema = new mongoose.Schema({
  waId: { type: String, required: true, trim: true, immutable: true },
  action: { type: String, enum: CONTACT_BLOCK_ACTIONS, required: true, immutable: true },
  reason: { type: String, enum: CONTACT_BLOCK_REASONS, required: true, immutable: true },
  source: { type: String, enum: CONTACT_BLOCK_SOURCES, immutable: true },
  note: { type: String, default: null, immutable: true },
  actor: { type: ContactBlockActorSchema, required: true, immutable: true },
  at: { type: Date, required: true, immutable: true }
});

// Ficha del contacto: su historial de bloqueos, lo más reciente primero.
ContactBlockChangeSchema.index({ waId: 1, at: -1 });

/** Modelo Mongoose de `ContactBlockChange` (un documento por bloqueo, desbloqueo o marca; nunca se actualiza ni se borra). */
export const ContactBlockChange = mongoose.model("ContactBlockChange", ContactBlockChangeSchema);
