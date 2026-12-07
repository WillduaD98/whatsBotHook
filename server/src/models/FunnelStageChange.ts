// Historial del embudo de crédito (spec-14 tarea A): cada cambio de etapa de una persona, de cuál a cuál, con qué
// motivo si se perdió, quién lo hizo y cuándo. Inmutable: solo se crea; ningún campo se puede cambiar después.
import mongoose from "mongoose";
import { FUNNEL_ACTOR_KINDS, FUNNEL_LOST_REASONS, FUNNEL_STAGES } from "../shared/funnel.constants.js";

/**
 * Quién hizo el cambio: el bot, el acomodo inicial o un usuario del panel. `username` sale del token verificado del
 * panel (§14/§23), nunca de lo que mande el cliente; solo existe cuando `kind` es `PANEL`.
 */
export const FunnelStageChangeActorSchema = new mongoose.Schema(
  {
    kind: { type: String, enum: FUNNEL_ACTOR_KINDS, required: true, immutable: true },
    username: { type: String, immutable: true }
  },
  { _id: false }
);

/**
 * Schema de un cambio de etapa (fuente de `FunnelStageChangeLean`). `from` falta en la entrada a la primera etapa
 * (NUEVO, o la del acomodo inicial).
 */
export const FunnelStageChangeSchema = new mongoose.Schema({
  waId: { type: String, required: true, trim: true, immutable: true },
  from: { type: String, enum: FUNNEL_STAGES, immutable: true },
  to: { type: String, enum: FUNNEL_STAGES, required: true, immutable: true },
  lostReason: { type: String, enum: FUNNEL_LOST_REASONS, immutable: true },
  actor: { type: FunnelStageChangeActorSchema, required: true, immutable: true },
  at: { type: Date, required: true, immutable: true }
});

// Ficha de la persona: su historial, lo más reciente primero.
FunnelStageChangeSchema.index({ waId: 1, at: -1 });

/** Modelo Mongoose de `FunnelStageChange` (un documento por cambio; nunca se actualiza ni se borra). */
export const FunnelStageChange = mongoose.model("FunnelStageChange", FunnelStageChangeSchema);
